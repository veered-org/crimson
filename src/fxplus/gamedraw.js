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
// Three circles in one column at the left: every team's share, your team edged in gold with its share inside.
// Drawn twice a second into its own canvas, then copied every frame.
let pieCv = null, pieAt = 0, pieKey = "", pieGame = null;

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

function drawTeams(d, rows, H, mine) {
    const cv = pieCv ||= document.createElement("canvas");
    let x = cv.getContext("2d");
    const fs = Math.max(9, Math.round(H * 0.17)), F = w => x.font = `${w} ${fs}px ${FONT}`;
    F(500);
    const W = Math.ceil(H * 1.02 + Math.max(...rows.map(r => x.measureText(r[0]).width)) + H * 0.12);
    cv.width = W; cv.height = H * 3;
    x = cv.getContext("2d");
    card(x, 0.5, 0.5, W - 1, H * 3 - 1, H * 0.14);
    x.textBaseline = "middle";
    rows.forEach(([title, vals], i) => {
        const v = Array.from({ length: d.n + 1 }, (_, t) => Math.max(0, vals[t] || 0)), total = v.reduce((a, b) => a + b, 0);
        const cx = H * 0.51, cy = (i + 0.5) * H, R = H * 0.43, r0 = R * 0.6;
        x.textAlign = "left"; F(500); x.fillStyle = "#c9b3b8"; x.fillText(title, H * 1.02, cy);
        if (!total) return;
        const slice = (t, a, b) => {
            x.beginPath(); x.arc(cx, cy, R, a, b); x.arc(cx, cy, r0, b, a, true); x.closePath();
            x.fillStyle = (d.cidx && teamCss(d.cidx(t))) || d.color(t); x.fill();
            x.lineWidth = Math.max(1, H * 0.02); x.strokeStyle = t === mine ? GOLD : "rgba(18,6,11,.95)"; x.stroke();
        };
        let a0 = -Math.PI / 2, own = null;
        v.forEach((n, t) => {
            if (!n) return;
            const a1 = a0 + 2 * Math.PI * n / total;
            if (t === mine) own = [t, a0, a1]; else slice(t, a0, a1);
            a0 = a1;
        });
        if (own) slice(...own);                                        // last, so its gold edge is whole
        // inside: your team's share (the leading team's once you are out)
        x.textAlign = "center"; F(700); x.fillStyle = own ? GOLD : INK;
        x.fillText(Math.round(100 * (own ? v[mine] : Math.max(...v)) / total) + "%", cx, cy + fs * 0.05);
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
        const fit = bottom => Math.max(40, Math.min(Math.round(base * 0.7), Math.floor((bottom - top) / 3)));
        let bottom = d.bottom, H = fit(bottom);
        const left = em ? Math.round(em.left * k) : d.x;                // same left edge as the leaderboard and emoji bar
        if (ab && left + H * 1.8 > ab.left * k) { bottom = Math.min(bottom, Math.floor(ab.top * k) - gap); H = fit(bottom); }
        const now = performance.now(), game = tracker.current(), me = C.me(), mine = C.alive(me) ? d.team(me) : -1, key = H + "," + mine;
        if (game !== pieGame) { pieGame = game; pieAt = 0; }
        if (now - pieAt > 500 || key !== pieKey) {
            pieAt = now; pieKey = key;
            const t = teamTotals(d);
            drawTeams(d, [["Land", d.land], ["Troops", t.troops], ["Growth", t.growth]], H, mine);
        }
        ctx.drawImage(pieCv, left, bottom - pieCv.height);
        return true;
    } catch (e) { console.error("[crimson pie]", e); return false; }
};
