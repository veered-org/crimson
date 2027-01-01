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

// ---------- circle charts: land, troops, growth ----------
// Three circles in one column at the left. Team games: every team's share, yours edged in gold. Other games: the top 4
// players by land, you, and everyone else in grey. Your share is inside. Drawn twice a second into its own canvas (the
// slices glide to their new size), then copied every frame.
const REST = "#57484d";
let pieCv = null, pieAt = 0, pieKey = "", pieGame = null, shown = new Map();

// Growth = interest + land income per second at this moment (nothing at the 150% cap).
function growthOf(p, bal, land, inc, tps) {
    const b = bal[p] || 0;                                             // rate: 1/10000 every 10 ticks; land: every 100
    return inc && b < inc.hard(p) ? (b * inc.rate(p) / 1e5 + land[p] / 100) * tps : 0;
}

/** slices: [{ id, color, land, troops, growth }]; mine = the id edged in gold (null = none) */
function drawRings(slices, mine, H) {
    const cv = pieCv ||= document.createElement("canvas");
    const rows = [["Land", "land"], ["Troops", "troops"], ["Growth", "growth"]];
    let x = cv.getContext("2d");
    const fs = Math.max(9, Math.round(H * 0.17)), F = (w, s = fs) => x.font = `${w} ${s}px ${FONT}`;
    F(500);
    const W = Math.ceil(H * 1.02 + Math.max(...rows.map(r => x.measureText(r[0]).width)) + H * 0.14);
    if (cv.width !== W || cv.height !== H * 3) { cv.width = W; cv.height = H * 3; } else x.clearRect(0, 0, W, H * 3);
    x = cv.getContext("2d");
    card(x, 0.5, 0.5, W - 1, H * 3 - 1, H * 0.16);
    x.textBaseline = "middle";
    const TAU = 2 * Math.PI, next = new Map();
    let moving = false;
    rows.forEach(([title, k], i) => {
        const total = slices.reduce((s, e) => s + Math.max(0, e[k] || 0), 0);
        const cx = H * 0.51, cy = (i + 0.5) * H, R = H * 0.42, r0 = R * 0.64;
        x.textAlign = "left"; F(500); x.fillStyle = "#c9b3b8"; x.fillText(title, H * 1.02, cy);
        x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.arc(cx, cy, r0, TAU, 0, true); x.fillStyle = "rgba(255,255,255,.07)"; x.fill();
        if (!total) return;
        // glide: each slice moves part of the way to its new share
        const sh = slices.map(e => {
            const to = Math.max(0, e[k] || 0) / total, was = shown.get(k + e.id), v = was == null ? to : was + (to - was) * 0.35;
            if (Math.abs(v - to) > 0.002) moving = true;
            next.set(k + e.id, Math.abs(v - to) > 0.002 ? v : to);
            return v;
        }), sum = sh.reduce((a, b) => a + b, 0) || 1;
        const ring = (a, b, color, gold) => {
            x.beginPath(); x.arc(cx, cy, R, a, b); x.arc(cx, cy, r0, b, a, true); x.closePath();
            x.fillStyle = color; x.fill();
            x.lineWidth = Math.max(1, H * (gold ? 0.03 : 0.02)); x.strokeStyle = gold ? GOLD : "rgba(18,6,11,.95)"; x.stroke();
        };
        let a0 = -Math.PI / 2, own = null;
        slices.forEach((e, j) => {
            if (!sh[j]) return;
            const a1 = a0 + TAU * sh[j] / sum;
            if (e.id === mine) own = [a0, a1, e.color, true]; else ring(a0, a1, e.color, false);
            a0 = a1;
        });
        // soft light from above
        const g = x.createLinearGradient(0, cy - R, 0, cy + R);
        g.addColorStop(0, "rgba(255,255,255,.18)"); g.addColorStop(0.5, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(0,0,0,.2)");
        x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.arc(cx, cy, r0, TAU, 0, true); x.fillStyle = g; x.fill();
        if (own) ring(...own);                                         // last, so its gold edge is whole
        // inside: your share (the leader's once you are out)
        const real = own ? slices.find(e => e.id === mine)[k] / total : Math.max(...slices.filter(e => e.id !== "rest").map(e => e[k] || 0)) / total;
        const pc = 100 * real, txt = (pc > 0 && pc < 0.95 ? pc.toFixed(1) : Math.round(pc)) + "%";
        x.textAlign = "center"; F(700, txt.length > 3 ? Math.round(fs * 0.9) : fs); x.fillStyle = own ? GOLD : INK;
        x.fillText(txt, cx, cy + fs * 0.05);
    });
    shown = next;
    return moving;
}

// where the card goes: between the emoji bar and the exit button, above the attack bar when that reaches this far left
function placeRings(ctx, d) {
    const base = Math.max(60, d.size), gap = Math.round(base * 0.06), k = ctx.canvas.width / Math.max(1, innerWidth);
    const rect = id => { const e = document.getElementById(id); return e?.offsetWidth ? e.getBoundingClientRect() : null; };
    const ab = rect("pc-abar"), em = rect("pc-emojibar");
    const top = em ? Math.max(d.top, Math.ceil(em.bottom * k) + gap) : d.top;
    const fit = bottom => Math.max(40, Math.min(Math.round(base * 0.7), Math.floor((bottom - top) / 3)));
    let bottom = d.bottom, H = fit(bottom);
    const left = em ? Math.round(em.left * k) : d.x;                    // same left edge as the leaderboard and emoji bar
    if (ab && left + H * 1.8 > ab.left * k) { bottom = Math.min(bottom, Math.floor(ab.top * k) - gap); H = fit(bottom); }
    return { left, bottom, H };
}

function rings(ctx, d, mine, slices) {
    const { left, bottom, H } = placeRings(ctx, d), now = performance.now(), game = tracker.current(), key = H + "," + mine;
    if (game !== pieGame) { pieGame = game; pieAt = 0; shown = new Map(); }
    if (now >= pieAt || key !== pieKey) {
        pieKey = key;
        pieAt = now + (drawRings(slices(), mine, H) ? 60 : 500);        // quick steps while the slices glide
    }
    ctx.drawImage(pieCv, left, bottom - pieCv.height);
    return true;
}

// team games (the game's own team totals for land)
window.__fxPie = (ctx, d) => {
    if (!prefs.enabled || !prefs.uiPie || !window.__fxHideLb) return false;
    try {
        const me = C.me();
        return rings(ctx, d, C.alive(me) ? d.team(me) : null, () => {
            const bal = C.balances(), land = C.lands(), inc = window.__fxInc?.(), tps = tracker.tps();
            const out = Array.from({ length: d.n + 1 }, (_, t) => ({ id: t, color: (d.cidx && teamCss(d.cidx(t))) || d.color(t), land: d.land[t] || 0, troops: 0, growth: 0 }));
            for (const p of C.alivePlayers()) {
                const e = out[d.team(p)];
                if (e) { e.troops += bal[p] || 0; e.growth += growthOf(p, bal, land, inc, tps); }
            }
            return out;
        });
    } catch (e) { console.error("[crimson pie]", e); return false; }
};

// every other game: the top 4 by land + you + the rest
window.__fxPieFfa = (ctx, d) => {
    if (!prefs.enabled || !prefs.uiPie || !window.__fxHideLb || !C.inGame() || C.isSpawnPhase()) return;
    try {
        const me = C.me();
        // the game's own chart size in team games: 13% of the average of width and height
        rings(ctx, { ...d, size: Math.floor(0.95 * 0.13 * (ctx.canvas.width + ctx.canvas.height) / 2) }, C.alive(me) ? me : null, () => {
            const bal = C.balances(), land = C.lands(), inc = window.__fxInc?.(), tps = tracker.tps();
            const ids = C.alivePlayers().sort((a, b) => land[b] - land[a]), top = ids.filter(p => p !== me).slice(0, 4);
            const show = new Set(C.alive(me) ? [...top, me] : top), rest = { id: "rest", color: REST, land: 0, troops: 0, growth: 0 }, out = [];
            for (const p of ids) {                                     // biggest first
                const e = show.has(p) ? { id: p, color: colorOf(p), land: 0, troops: 0, growth: 0 } : rest;
                e.land += land[p]; e.troops += bal[p] || 0; e.growth += growthOf(p, bal, land, inc, tps);
                if (e !== rest) out.push(e);
            }
            return [...out, rest];
        });
    } catch (e) { console.error("[crimson circles]", e); }
};
