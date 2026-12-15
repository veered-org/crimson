// Crimson drawing for two game canvas pieces: the attack boxes (top middle) and the team pie chart.
// The game calls these from its own draw loop (hooks "attackBoxes" and "pie"); returning false = game draws its own.
import * as C from "./core.js";
import tracker from "./tracker.js";
import { prefs } from "./prefs.js";
import { colorOf } from "./leaderboard.js";
import { teamCss } from "./teamcolors.js";

const FONT = 'Lexend, "Trebuchet MS", sans-serif';
const CRIMSON = "#E0475F", GOLD = "#ffd640", INK = "#f3e6e8";

function rounded(x, y, w, h, r, ctx) {
    r = Math.min(r, h / 2, w / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function card(ctx, x, y, w, h, r, edge) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, "rgba(44,11,21,.93)"); g.addColorStop(1, "rgba(18,6,11,.93)");
    rounded(x, y, w, h, r, ctx);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = Math.max(1, Math.min(2, Math.round(h / 40))); ctx.strokeStyle = edge || "rgba(224,71,95,.55)"; ctx.stroke();
}

// ---------- attack boxes ----------
const atkCache = new Map();
function atkCanvas(a) {
    const key = [a.t, a.troops, a.max, a.pct, a.boat, a.sel, a.cancel, a.name, a.w, a.h, a.right, a.boat ? "" : colorOf(a.t)].join("|");
    let c = atkCache.get(key);
    if (c) return c;
    if (atkCache.size > 60) atkCache.clear();
    const { w, h } = a, right = a.right;
    c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d");
    card(x, 0.5, 0.5, w - 1, h - 1, h * 0.32, a.cancel || a.sel ? GOLD : null);
    // dividers for the two buttons
    x.fillStyle = "rgba(255,255,255,.12)";
    x.fillRect(h, h * 0.2, 1, h * 0.6); x.fillRect(w - h, h * 0.2, 1, h * 0.6);
    // left: cancel (✕), gold once requested
    const lw = Math.max(2, h / 11);
    x.lineCap = "round"; x.lineWidth = lw; x.strokeStyle = a.cancel ? GOLD : "rgba(243,230,232,.75)";
    const p = h * 0.36;
    x.beginPath(); x.moveTo(p, p); x.lineTo(h - p, h - p); x.moveTo(h - p, p); x.lineTo(p, h - p); x.stroke();
    // right: + (send more) or = (boat)
    x.strokeStyle = CRIMSON; x.lineWidth = lw * 1.1;
    const cx = w - h / 2, cy = h / 2, q = h * 0.17;
    x.beginPath();
    if (a.boat) { x.moveTo(cx - q, cy - q * 0.55); x.lineTo(cx + q, cy - q * 0.55); x.moveTo(cx - q, cy + q * 0.55); x.lineTo(cx + q, cy + q * 0.55); }
    else { x.moveTo(cx - q, cy); x.lineTo(cx + q, cy); x.moveTo(cx, cy - q); x.lineTo(cx, cy + q); }
    x.stroke();
    // troops (and boat share), with a progress bar underneath
    const fs = Math.round(h * 0.42);
    x.textBaseline = "middle";
    const tx0 = w - h - right, tw = right;
    let troops = C.fmt(a.troops);
    if (a.boat) { const pc = 100 * a.pct / 1024; troops += " · " + (pc < 10 ? pc.toFixed(1) : Math.round(pc)) + "%"; }
    x.font = `600 ${fs}px ${FONT}`; x.fillStyle = INK; x.textAlign = "center";
    x.fillText(troops, tx0 + tw / 2, h * 0.47);
    const bh = Math.max(2, Math.round(h * 0.1)), bw = tw - h * 0.5, bx = tx0 + h * 0.25, by = h - bh - h * 0.12;
    x.fillStyle = "rgba(255,255,255,.1)"; rounded(bx, by, bw, bh, bh / 2, x); x.fill();
    const frac = a.max > 0 ? Math.min(1, a.troops / a.max) : 1;
    if (frac > 0) {
        const g = x.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, "#b3122e"); g.addColorStop(1, GOLD);
        x.fillStyle = g; rounded(bx, by, Math.max(bh, bw * frac), bh, bh / 2, x); x.fill();
    }
    // target name with a dot in their colour
    if (a.name && tx0 - h > fs * 2) {
        const nx = h + h * 0.28, dr = h * 0.12;
        x.fillStyle = colorOf(a.t); x.beginPath(); x.arc(nx + dr, h / 2, dr, 0, 2 * Math.PI); x.fill();
        x.font = `500 ${fs}px ${FONT}`; x.fillStyle = INK; x.textAlign = "left";
        let n = String(a.name); const room = tx0 - (nx + dr * 3) - h * 0.15;
        while (n.length > 1 && x.measureText(n).width > room) n = n.slice(0, -1);
        if (n !== String(a.name)) n = n.slice(0, -1) + "…";
        x.fillText(n, nx + dr * 3, h * 0.5);
    }
    atkCache.set(key, c);
    return c;
}
window.__fxAtk = (ctx, a, x, y) => {
    if (!prefs.enabled || !prefs.uiAttacks) return false;
    try { ctx.drawImage(atkCanvas(a), x, y); return true; }
    catch (e) { console.error("[crimson attacks]", e); return false; }
};

// ---------- team charts: land, troops, growth ----------
// One card at the left, three rows. Each row: circle (every team's share), your team's share and how it moved in the
// last 30 s, then the amount and how many times the strongest other team's it is (dot = that team's colour).
// Drawn twice a second into its own canvas, then copied every frame.
const TREND_SECS = 30, UP = "#6fe08a", DOWN = "#ff7a7a", DIM = "#c9b3b8";
let pieCv = null, pieAt = 0, pieKey = "", pieGame = null, shares = [];

// troops and growth per team. Growth = interest + land income per second at this moment (nothing at the 150% cap).
function teamTotals(d) {
    const troops = new Float64Array(d.n + 1), growth = new Float64Array(d.n + 1), bal = C.balances(), land = C.lands(), inc = window.__fxInc?.();
    const tps = tracker.tps();
    for (const p of C.alivePlayers()) {
        const t = d.team(p), b = bal[p] || 0;
        if (!(t >= 0 && t <= d.n)) continue;
        troops[t] += b;
        if (inc && b < inc.hard(p)) growth[t] += (b * inc.rate(p) / 1e5 + land[p] / 100) * tps;   // rate: 1/10000 every 10 ticks; land: every 100
    }
    return { troops, growth };
}

const sum = v => { let n = 0; for (let i = 0; i < v.length; i++) n += v[i] || 0; return n; };
const pctText = f => { const p = 100 * f; return (p < 10 ? p.toFixed(1) : Math.round(p)) + "%"; };

// what one row says. shown = your team, or the leading team once you are out
function rowData(i, title, vals, n, mine, unit) {
    const v = Array.from({ length: n + 1 }, (_, t) => vals[t] || 0), total = sum(v);
    const lead = v.indexOf(Math.max(...v)), shown = mine >= 0 && v[mine] > 0 ? mine : lead;
    let rival = -1;
    v.forEach((x, t) => { if (t !== shown && x > 0 && (rival < 0 || x > v[rival])) rival = t; });
    const share = total ? v[shown] / total : 0, old = shares[0];
    // needs at least 10 s of history; small wobbles show as no change
    const diff = old && performance.now() - old.at > 10000 ? 100 * (share - (old.s[i][shown] || 0)) : null;
    return { title, v, total, shown, rival, share, diff, ratio: rival >= 0 ? v[shown] / v[rival] : null, amount: C.fmt(v[shown]) + unit };
}

function drawTeams(d, rows, H, mine) {
    const cv = pieCv ||= document.createElement("canvas");
    let x = cv.getContext("2d");
    const f1 = Math.round(H * 0.35), f2 = Math.round(H * 0.28), tx = H * 1.02, pad = H * 0.16;
    const F = (w, px) => x.font = `${w} ${px}px ${FONT}`;
    // fixed columns, so nothing shifts as the numbers change
    F(500, f2); const titleW = Math.max(...rows.map(r => x.measureText(r.title).width), x.measureText("000.0k/s").width) + H * 0.14;
    F(700, f1); const shareW = x.measureText("00.0%").width + H * 0.1;
    F(600, f2); const trendW = x.measureText("▲00.0").width;
    const W = Math.ceil(tx + titleW + shareW + trendW + pad), T = H * 3;
    cv.width = W; cv.height = T;
    x = cv.getContext("2d");
    card(x, 0.5, 0.5, W - 1, T - 1, H * 0.14);
    const css = t => (d.cidx && teamCss(d.cidx(t))) || d.color(t);
    rows.forEach((r, i) => {
        const top = i * H, cx = H * 0.52, cy = top + H / 2, R = H * 0.4, r0 = R * 0.5;
        if (i) { x.fillStyle = "rgba(255,255,255,.09)"; x.fillRect(H * 0.12, top, W - H * 0.24, 1); }
        let a0 = -Math.PI / 2;
        const slice = (t, a, b) => {
            x.beginPath(); x.arc(cx, cy, R, a, b); x.arc(cx, cy, r0, b, a, true); x.closePath();
            x.fillStyle = css(t); x.fill();
            x.lineWidth = Math.max(1, H * 0.02); x.strokeStyle = t === mine ? GOLD : "rgba(18,6,11,.95)"; x.stroke();
        };
        let own = null;
        r.v.forEach((v, t) => {
            if (!(v > 0)) return;
            const a1 = a0 + 2 * Math.PI * v / r.total;
            if (t === mine) own = [t, a0, a1]; else slice(t, a0, a1);
            a0 = a1;
        });
        if (own) slice(...own);                                        // last, so its gold edge is whole
        if (!r.total) return;
        x.textBaseline = "middle"; x.textAlign = "left";
        const y1 = top + H * 0.31, y2 = top + H * 0.71;
        F(500, f2); x.fillStyle = DIM; x.fillText(r.title, tx, y1);
        F(700, f1); x.fillStyle = r.shown === mine ? GOLD : INK; x.fillText(pctText(r.share), tx + titleW, y1);
        if (r.diff !== null) {
            const flat = Math.abs(r.diff) < 0.5;
            F(600, f2); x.fillStyle = flat ? DIM : r.diff > 0 ? UP : DOWN;
            x.fillText(flat ? "=" : (r.diff > 0 ? "▲" : "▼") + (Math.abs(r.diff) < 10 ? Math.abs(r.diff).toFixed(1) : Math.round(Math.abs(r.diff))), tx + titleW + shareW, y1);
        }
        F(500, f2); x.fillStyle = INK; x.fillText(r.amount, tx, y2);
        if (r.ratio !== null) {
            const txt = (r.ratio >= 10 ? Math.round(r.ratio) : r.ratio.toFixed(r.ratio < 1 ? 2 : 1)) + "×";
            F(600, f2); x.fillStyle = r.ratio >= 1 ? UP : DOWN; x.fillText(txt, tx + titleW, y2);
            const dx = tx + titleW + x.measureText(txt).width + H * 0.15, dr = H * 0.075;
            x.beginPath(); x.arc(dx, y2, dr, 0, 2 * Math.PI); x.fillStyle = css(r.rival); x.fill();
            x.lineWidth = 1; x.strokeStyle = "rgba(255,255,255,.5)"; x.stroke();
        }
    });
}

window.__fxPie = (ctx, d) => {
    if (!prefs.enabled || !prefs.uiPie || !window.__fxHideLb) return false;
    try {
        // between the emoji bar and the exit button; above the attack bar when that reaches this far left
        const base = Math.max(60, d.size), gap = Math.round(base * 0.06), k = ctx.canvas.width / Math.max(1, innerWidth);
        const rect = id => { const e = document.getElementById(id); return e?.offsetWidth ? e.getBoundingClientRect() : null; };
        const ab = rect("pc-abar"), em = rect("pc-emojibar");
        const top = em ? Math.max(d.top, Math.ceil(em.bottom * k) + gap) : d.top;
        const fit = bottom => Math.max(40, Math.min(Math.round(base * 0.62), Math.floor((bottom - top) / 3)));
        let bottom = d.bottom, H = fit(bottom);
        const left = em ? Math.round(em.left * k) : d.x;                // same left edge as the leaderboard and emoji bar
        if (ab && left + H * 4.6 > ab.left * k) { bottom = Math.min(bottom, Math.floor(ab.top * k) - gap); H = fit(bottom); }
        const now = performance.now(), game = tracker.current(), me = C.me(), mine = C.alive(me) ? d.team(me) : -1, key = H + "," + mine;
        if (game !== pieGame) { pieGame = game; shares = []; pieAt = 0; }
        if (now - pieAt > 500 || key !== pieKey) {
            pieAt = now; pieKey = key;
            const t = teamTotals(d), all = [d.land, t.troops, t.growth];
            const s = all.map(v => { const list = Array.from({ length: d.n + 1 }, (_, q) => v[q] || 0), n = sum(list) || 1; return list.map(q => q / n); });
            shares.push({ at: now, s });
            while (shares.length > 1 && now - shares[0].at > TREND_SECS * 1000) shares.shift();
            drawTeams(d, [rowData(0, "Land", d.land, d.n, mine, ""), rowData(1, "Troops", t.troops, d.n, mine, ""), rowData(2, "Growth", t.growth, d.n, mine, "/s")], H, mine);
        }
        ctx.drawImage(pieCv, left, bottom - pieCv.height);
        return true;
    } catch (e) { console.error("[crimson pie]", e); return false; }
};
