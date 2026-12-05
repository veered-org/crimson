// Crimson drawing for two game canvas pieces: the attack boxes (top middle) and the team pie chart.
// The game calls these from its own draw loop (hooks "attackBoxes" and "pie"); returning false = game draws its own.
import * as C from "./core.js";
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

// ---------- team pie chart ----------
let pieKey = "", pieCv = null;
window.__fxPie = (ctx, d) => {
    if (!prefs.enabled || !prefs.uiPie || !window.__fxHideLb) return false;
    try {
        const n = d.n, land = d.land;
        let total = 0;
        for (let t = 0; t <= n; t++) total += land[t] || 0;
        const me = C.me(), mine = C.alive(me) ? d.team(me) : -1;
        const size = Math.max(60, d.size), pad = Math.round(size * 0.07), W = size + 2 * pad, H = size + 2 * pad;
        const key = [W, mine, total, ...Array.from({ length: n + 1 }, (_, t) => land[t])].join(",");
        if (key !== pieKey) {
            pieKey = key;
            pieCv = pieCv || document.createElement("canvas");
            pieCv.width = W; pieCv.height = H;
            const x = pieCv.getContext("2d");
            x.clearRect(0, 0, W, H);
            card(x, 0.5, 0.5, W - 1, H - 1, size * 0.09);
            const cx = W / 2, cy = H / 2, R = size / 2 - size * 0.04, r = R * 0.56;
            let a0 = -Math.PI / 2, lead = -1;
            const slices = [];
            for (let t = 0; t <= n; t++) {
                const v = land[t] || 0;
                if (v <= 0 || !total) continue;
                const a1 = a0 + 2 * Math.PI * v / total;
                slices.push({ t, a0, a1, f: v / total });
                if (lead < 0 || v > land[lead]) lead = t;
                a0 = a1;
            }
            for (const s of slices) {
                const out = s.t === mine ? size * 0.035 : 0, mid = (s.a0 + s.a1) / 2;
                const ox = Math.cos(mid) * out, oy = Math.sin(mid) * out;
                x.beginPath(); x.arc(cx + ox, cy + oy, R - (out ? 0 : size * 0.02), s.a0, s.a1); x.arc(cx + ox, cy + oy, r, s.a1, s.a0, true); x.closePath();
                x.fillStyle = (d.cidx && teamCss(d.cidx(s.t))) || d.color(s.t); x.fill();
                x.lineWidth = Math.max(1.5, size * 0.014); x.strokeStyle = s.t === mine ? GOLD : "rgba(18,6,11,.95)"; x.stroke();
                if (s.f >= 0.08) {
                    const lr = (R + r) / 2, fs = Math.round(size * 0.085);
                    x.font = `600 ${fs}px ${FONT}`; x.textAlign = "center"; x.textBaseline = "middle";
                    x.lineWidth = fs * 0.28; x.strokeStyle = "rgba(0,0,0,.55)"; x.lineJoin = "round";
                    const lx = cx + ox + Math.cos(mid) * lr, ly = cy + oy + Math.sin(mid) * lr, lbl = Math.round(100 * s.f) + "%";
                    x.strokeText(lbl, lx, ly); x.fillStyle = "#fff"; x.fillText(lbl, lx, ly);
                }
            }
            // centre: your team's share (or the leader's when you're out)
            const show = mine >= 0 && land[mine] > 0 ? mine : lead;
            if (show >= 0 && total) {
                const pc = 100 * land[show] / total, fs = Math.round(size * 0.16);
                x.textAlign = "center"; x.textBaseline = "middle";
                x.font = `700 ${fs}px ${FONT}`; x.fillStyle = show === mine ? GOLD : INK;
                x.fillText((pc < 10 ? pc.toFixed(1) : Math.round(pc)) + "%", cx, cy - fs * 0.18);
                x.font = `500 ${Math.round(size * 0.065)}px ${FONT}`; x.fillStyle = "#c9b3b8";
                x.fillText(show === mine ? "your team" : "leader", cx, cy + fs * 0.62);
            }
        }
        const y = Math.max(d.top, d.bottom - H);
        ctx.drawImage(pieCv, d.x, y);
        return true;
    } catch (e) { console.error("[crimson pie]", e); return false; }
};
