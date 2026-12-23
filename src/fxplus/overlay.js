// FX Plus map overlay: border pressure, empty land, spawn rating, scouting badges.
import * as C from "./core.js";
import tracker from "./tracker.js";
import scouting from "./scouting.js";
import rating from "./rating.js";
import { prefs } from "./prefs.js";
import { colorOf } from "./leaderboard.js";

const base = document.getElementById("canvasA");
const cv = document.createElement("canvas");
cv.id = "fxp-overlay";
cv.style.cssText = "position:fixed;left:0;top:0;pointer-events:none;z-index:1;";
base.insertAdjacentElement("afterend", cv);
const ctx = cv.getContext("2d");

let borderLayer = null;   // { pts: { red: Int32Array, ... } } in map coords
let emptyLayer = null;    // offscreen canvas of grid tint
let spawnLayer = null;    // { img, k, top: [{x,y,score}] }
let auras = [];           // spawn phase: { x, y, str, rgb } per player who has picked a start
let badges = [];
let target = null;
const pings = [];   // { p, at }

// team ping: T (or Alt+click) on an enemy sends 💥 onto them for everyone to see
let mouse = { x: -1, y: -1 };
document.addEventListener("pointermove", e => { mouse = { x: e.clientX, y: e.clientY }; }, true);
function ownerAt(cx, cy) {
    const v = C.view(), d = C.pixels(), base = document.getElementById("canvasA");
    if (!v || !d || !base) return -1;
    const r = base.getBoundingClientRect(), k = base.width / Math.max(1, r.width);
    const mx = Math.floor(((cx - r.left) * k + v.ox) / v.s), my = Math.floor(((cy - r.top) * k + v.oy) / v.s);
    if (mx < 0 || my < 0 || mx >= v.w || my >= v.h) return -1;
    const fP = (my * v.w + mx) * 4;
    return C.isOwned(d, fP) ? C.ownerOf(d, fP) : -1;
}
// humans (not you, not the target) whose land touches player t
function neighborsOf(t) {
    const v = C.view(), d = C.pixels(), b = C.borders(t);
    if (!v || !d || !b.length) return [];
    const W = v.w, off = [-4 * W, 4, 4 * W, -4], step = Math.max(1, Math.floor(b.length / 8000)), seen = new Map();
    for (let i = 0; i < b.length; i += step)
        for (let k = 0; k < 4; k++) { const q = b[i] + off[k]; if (C.isOwned(d, q)) { const o = C.ownerOf(d, q); if (o !== t) seen.set(o, (seen.get(o) || 0) + 1); } }
    const me = C.me();
    return [...seen].filter(([o]) => o !== me && !C.isBot(o) && C.alive(o)).sort((x, y) => y[1] - x[1]).map(([o]) => o);
}
// T / Alt+click on an enemy: the game's own target signal (🎯 "attack X") goes to every human around them. The target gets nothing.
function pingAt(cx, cy) {
    if (!C.inGame() || C.isReplay() || C.isSpawnPhase() || !C.alive(C.me()) || !window.__fxSendTarget) return false;
    const p = ownerAt(cx, cy), me = C.me();
    if (p < 0 || p === me || C.allied(p, me)) return false;
    const to = neighborsOf(p).slice(0, 16);
    if (!to.length) return false;
    const ok = window.__fxSendTarget(to, p);
    if (ok) { pings.push({ p, at: performance.now() }); if (pings.length > 8) pings.shift(); window.__crimsonSfx?.("ping", 0, `Target sent: ${C.nameOf(p)}`); }
    return true;
}
document.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey || window.__crimsonKeyListening || (e.key !== "t" && e.key !== "T")) return;
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (pingAt(mouse.x, mouse.y)) { e.preventDefault(); e.stopPropagation(); }
}, true);
document.addEventListener("mousedown", e => {
    if (!e.altKey || e.button !== 0) return;
    if (pingAt(e.clientX, e.clientY)) { e.preventDefault(); e.stopPropagation(); }
}, true);
let strengthLayer = null, strengthAt = 0, strengthHeld = false;
document.addEventListener("keydown", e => {
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (window.__crimsonKeyListening) return;
    if (e.key === "v" || e.key === "V") { if (!strengthHeld) strengthAt = 0; strengthHeld = true; }
}, true);
document.addEventListener("keyup", e => { if (e.key === "v" || e.key === "V") { strengthHeld = false; strengthLayer = null; } }, true);
window.addEventListener("blur", () => { strengthHeld = false; strengthLayer = null; });
// each territory tinted by its troop density (troops per px, 0 -> 150)
function buildStrengthLayer() {
    const d = C.pixels(), v = C.view();
    if (!d || !v) return null;
    const W = v.w, H = v.h, k = Math.max(1, Math.ceil(Math.sqrt(W * H / 250000)));
    const gw = Math.ceil(W / k), gh = Math.ceil(H / k);
    const off = document.createElement("canvas"); off.width = gw; off.height = gh;
    const o = off.getContext("2d"), img = o.createImageData(gw, gh), px = img.data;
    const bal = C.balances(), land = C.lands(), cache = new Map();
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const fP = (Math.min(H - 1, y * k) * W + Math.min(W - 1, x * k)) * 4;
        if (!C.isOwned(d, fP)) continue;
        const p = C.ownerOf(d, fP);
        let c = cache.get(p);
        if (!c) {
            const t = Math.max(0, Math.min(1, (land[p] ? bal[p] / land[p] : 0) / 150));
            c = [Math.round(230 * (1 - t) + 30 * t), Math.round(60 + 170 * t), 60];
            cache.set(p, c);
        }
        const i = (y * gw + x) * 4;
        px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 170;
    }
    o.putImageData(img, 0, 0);
    return { img: off, k };
}     // { p, pts: Int32Array, cx, cy, w, name }          // [{x, y, text, danger}]

const COLORS = {
    safe: "rgba(60,220,90,0.85)", even: "rgba(255,210,40,0.9)", danger: "rgba(255,60,50,0.95)",
    ally: "rgba(80,160,255,0.6)", empty: "rgba(180,255,255,0.7)", threat: "rgb(255,40,40)"
};

function buildBorderLayer() {
    const G = tracker.current(), me = C.me(), d = C.pixels(), v = C.view();
    if (!G || !d || !v || !C.alive(me)) return null;
    const b = C.borders(me), W = v.w, off = [-4 * W, 4, 4 * W, -4];
    const myDen = C.density(me) || 0.1;
    const buckets = { safe: [], even: [], danger: [], ally: [], empty: [], threat: [] };
    const bals = C.balances(), myBal = bals?.[me] || 0;
    const denCache = new Map();
    const step = Math.max(1, Math.floor(b.length / 30000));
    for (let i = 0; i < b.length; i += step) {
        const fP = b[i];
        let kind = null;
        for (let k = 0; k < 4 && !kind; k++) {
            const q = fP + off[k];
            if (C.isNeutral(d, q)) kind = "empty";
            else if (C.isOwned(d, q)) {
                const o = C.ownerOf(d, q);
                if (o === me) continue;
                if (C.allied(o, me)) { kind = "ally"; break; }
                let r = denCache.get(o);
                if (r === undefined) { r = (bals?.[o] || 0) > myBal ? -1 : C.density(o) / myDen; denCache.set(o, r); }
                kind = r < 0 ? "threat" : r < 0.7 ? "safe" : r < 1.3 ? "even" : "danger";   // threat: more troops than you in total
            }
        }
        if (kind) buckets[kind].push(fP >> 2);
    }
    for (const k in buckets) buckets[k] = Int32Array.from(buckets[k]);
    return { pts: buckets, w: W };
}

function buildEmptyLayer() {
    const el = tracker.current()?.emptyLand;
    if (!el) return null;
    const { gw, gh, cell, comps, k, mine } = el;
    // distance (in grid cells) from my land through empty land: highlight the band you can take next
    const dist = new Int16Array(gw * gh).fill(-1), q = new Int32Array(gw * gh);
    let qh = 0, qt = 0;
    for (let i = 0; i < mine.length; i++) if (mine[i]) { dist[i] = 0; q[qt++] = i; }
    const R = Math.max(6, Math.round(Math.min(gw, gh) / 12));
    while (qh < qt) {
        const c = q[qh++], cx = c % gw, d = dist[c];
        if (d >= R) continue;
        for (const n of [cx > 0 ? c - 1 : -1, cx < gw - 1 ? c + 1 : -1, c - gw, c + gw]) {
            if (n < 0 || n >= cell.length || dist[n] !== -1 || cell[n] <= 0) continue;
            dist[n] = d + 1; q[qt++] = n;
        }
    }
    const off = document.createElement("canvas");
    off.width = gw; off.height = gh;
    const o = off.getContext("2d"), img = o.createImageData(gw, gh), px = img.data;
    const big = new Set(comps.filter(c => c.px > 0.12 * gw * gh * k * k).map(c => c.id));
    for (let i = 0; i < cell.length; i++) {
        const id = cell[i];
        if (id <= 0 || big.has(id)) continue;
        px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 255; px[i * 4 + 3] = dist[i] > 0 ? Math.round(255 * (1 - 0.6 * dist[i] / R)) : 40;
    }
    o.putImageData(img, 0, 0);
    return { img: off, k, comps };
}

// spawn rating: lots of empty land nearby, few players nearby
// -1 (bad) .. +1 (great): your result from a past start
function spawnGrade(m) {
    const placeScore = m.players > 1 ? 1 - 2 * (m.place - 1) / (m.players - 1) : 0;
    return Math.max(-1, Math.min(1, m.won ? 1 : 0.6 * placeScore + 2 * Math.min(0.2, m.share || 0)));
}
function buildSpawnLayer() {
    const d = C.pixels(), v = C.view();
    if (!d || !v) return null;
    const W = v.w, H = v.h, k = Math.max(1, Math.ceil(Math.sqrt(W * H / 60000)));
    const gw = Math.ceil(W / k), gh = Math.ceil(H / k);
    const neu = new Float64Array((gw + 1) * (gh + 1)), own = new Float64Array((gw + 1) * (gh + 1)), ally = new Float64Array((gw + 1) * (gh + 1));
    const me = C.me(), team = C.isTeamGame(), zombie = C.isZombie();
    const isNeu = new Uint8Array(gw * gh);
    // zombie mode: land / water, other humans and zombies (bots, or the other team once teams are set)
    const isLand = zombie ? new Uint8Array(gw * gh) : null;
    const wat = zombie ? new Float64Array((gw + 1) * (gh + 1)) : null, hum = zombie ? new Float64Array((gw + 1) * (gh + 1)) : null;
    const zomb = w => C.isBot(w) || (team && C.teamOf(me) != null && C.teamOf(w) != null && !C.allied(w, me));
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const fP = (Math.min(H - 1, y * k) * W + Math.min(W - 1, x * k)) * 4;
        const n = C.isNeutral(d, fP) ? 1 : 0;
        let o = 0, a = 0;
        let h = 0;
        const owned = C.isOwned(d, fP);
        if (owned) {
            const w = C.ownerOf(d, fP);
            if (zombie) { if (w !== me) { if (zomb(w)) o = 1; else h = 1; } }
            else if (w !== me) { if (team && C.allied(w, me)) a = 1; else o = 1; }
        }
        isNeu[y * gw + x] = n;
        const i = (y + 1) * (gw + 1) + x + 1;
        if (zombie) {
            isLand[y * gw + x] = n || owned ? 1 : 0;
            wat[i] = (n || owned ? 0 : 1) + wat[i - 1] + wat[i - gw - 1] - wat[i - gw - 2];
            hum[i] = h + hum[i - 1] + hum[i - gw - 1] - hum[i - gw - 2];
        }
        neu[i] = n + neu[i - 1] + neu[i - gw - 1] - neu[i - gw - 2];
        own[i] = o + own[i - 1] + own[i - gw - 1] - own[i - gw - 2];
        ally[i] = a + ally[i - 1] + ally[i - gw - 1] - ally[i - gw - 2];
    }
    const box = (S, x0, y0, x1, y1) => {
        x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(gw, x1); y1 = Math.min(gh, y1);
        return S[y1 * (gw + 1) + x1] - S[y0 * (gw + 1) + x1] - S[y1 * (gw + 1) + x0] + S[y0 * (gw + 1) + x0];
    };
    const R = Math.max(3, Math.round(Math.min(gw, gh) / 14)), R2 = 2 * R;
    const score = new Float32Array(gw * gh);
    let max = 0;
    // zombie mode: size of each landmass (island) and how many zombies are already on it
    let compOf = null, compSize = null, compZomb = null, bigComp = 1;
    if (zombie) {
        compOf = new Int32Array(gw * gh).fill(-1); compSize = []; compZomb = [];
        const q = new Int32Array(gw * gh);
        for (let s0 = 0; s0 < isLand.length; s0++) {
            if (!isLand[s0] || compOf[s0] !== -1) continue;
            const id = compSize.length; let h = 0, t = 0, z = 0;
            compOf[s0] = id; q[t++] = s0;
            while (h < t) {
                const c = q[h++], cx = c % gw;
                const cy = (c - cx) / gw, yi = (cy + 1) * (gw + 1) + cx + 1;
                if (own[yi] - own[yi - 1] - own[yi - gw - 1] + own[yi - gw - 2] > 0) z++;
                for (const nb of [cx > 0 ? c - 1 : -1, cx < gw - 1 ? c + 1 : -1, c - gw, c + gw])
                    if (nb >= 0 && nb < isLand.length && isLand[nb] && compOf[nb] === -1) { compOf[nb] = id; q[t++] = nb; }
            }
            compSize.push(t); compZomb.push(z);
        }
        bigComp = Math.max(1, ...compSize);
    }
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        if (!isNeu[y * gw + x]) continue;
        if (zombie) {
            // a big landmass without zombies, a coast to guard instead of open land, other humans nearby (not on top of you)
            const ci = compOf[y * gw + x], size = compSize[ci];
            const island = Math.sqrt(size / bigComp) * Math.max(0, 1 - 6 * compZomb[ci] / size);
            const room = box(neu, x - R, y - R, x + R + 1, y + R + 1) / ((2 * R + 1) ** 2);
            const coast = box(wat, x - R, y - R, x + R + 1, y + R + 1) / ((2 * R + 1) ** 2);
            const zNear = box(own, x - R2, y - R2, x + R2 + 1, y + R2 + 1) / ((2 * R2 + 1) ** 2);
            const hNear = box(hum, x - R2, y - R2, x + R2 + 1, y + R2 + 1) / ((2 * R2 + 1) ** 2);
            const r2 = Math.max(1, R >> 1);
            const hClose = box(hum, x - r2, y - r2, x + r2 + 1, y + r2 + 1) / ((2 * r2 + 1) ** 2);
            let s = 1.2 * island + 0.4 * room + 0.6 * Math.min(coast, 0.5) + 3 * Math.min(hNear, 0.12) - 2.5 * hClose - 10 * zNear;
            s = Math.max(0, s);
            score[y * gw + x] = s;
            if (s > max) max = s;
            continue;
        }
        const room = box(neu, x - R, y - R, x + R + 1, y + R + 1) / ((2 * R + 1) ** 2);
        const crowd = box(own, x - R2, y - R2, x + R2 + 1, y + R2 + 1) / ((2 * R2 + 1) ** 2);
        // enemies nearby cost a lot; teammates within reach help (safe border, donations),
        // but one sitting right on top of you splits the same empty land
        let s = room - 6 * crowd;
        if (team) {
            const near = box(ally, x - R2, y - R2, x + R2 + 1, y + R2 + 1) / ((2 * R2 + 1) ** 2);
            const r2 = Math.max(1, R >> 1);
            const close = box(ally, x - r2, y - r2, x + r2 + 1, y + r2 + 1) / ((2 * r2 + 1) ** 2);
            s += 1.5 * Math.min(near, 0.15) - 3 * close;
        }
        s = Math.max(0, s);
        score[y * gw + x] = s;
        if (s > max) max = s;
    }
    const off = document.createElement("canvas");
    off.width = gw; off.height = gh;
    const o = off.getContext("2d"), img = o.createImageData(gw, gh), px = img.data;
    for (let i = 0; i < score.length; i++) {
        if (!isNeu[i]) continue;
        const s = max ? score[i] / max : 0;
        px[i * 4] = 40; px[i * 4 + 1] = 230; px[i * 4 + 2] = 120; px[i * 4 + 3] = Math.round(150 * s * s * s);
    }
    o.putImageData(img, 0, 0);
    // re-rank the best candidates by empty land you can actually walk to (water and enemies block the flood)
    const cand = [...score.keys()].filter(i => score[i] > 0).sort((a, b) => score[b] - score[a]).slice(0, 60);
    const seen = new Int32Array(gw * gh), q = new Int32Array(gw * gh);
    let stamp = 0;
    const reach = start => {
        stamp++;
        let h = 0, t = 0, n = 0;
        q[t++] = start; seen[start] = stamp;
        const sx = start % gw, sy = (start - sx) / gw, lim = R * R * 1.6;
        while (h < t) {
            const c = q[h++]; n++;
            const cx = c % gw, cy = (c - cx) / gw;
            for (const nb of [cx > 0 ? c - 1 : -1, cx < gw - 1 ? c + 1 : -1, c - gw, c + gw]) {
                if (nb < 0 || nb >= isNeu.length || seen[nb] === stamp || !isNeu[nb]) continue;
                const nx = nb % gw, ny = (nb - nx) / gw;
                if ((nx - sx) ** 2 + (ny - sy) ** 2 > lim) continue;
                seen[nb] = stamp; q[t++] = nb;
            }
        }
        return n / (Math.PI * lim);
    };
    const wr = zombie ? 0.25 : 0.6;     // zombie mode: the island matters more than the empty land right around you
    for (const i of cand) score[i] = score[i] * (1 - wr) + reach(i) * wr * (score[i] > 0 ? 1 : 0) * (zombie && max ? max : 1);
    // your own record on this map: good past starts pull the picks toward them, bad ones push away
    const mem = tracker.spawnMemory(C.mapKey()).map(m => ({ gx: m.x * gw, gy: m.y * gh, g: spawnGrade(m) }));
    if (mem.length) {
        const top0 = Math.max(...cand.map(i => score[i]), 1e-9), rr = (R2 * 1.5) ** 2;
        for (const i of cand) {
            const x = i % gw, y = (i - x) / gw;
            let adj = 0;
            for (const m of mem) { const d2 = (m.gx - x) ** 2 + (m.gy - y) ** 2; if (d2 < rr) adj += m.g * (1 - d2 / rr); }
            score[i] = Math.max(0, score[i] + 0.25 * top0 * Math.max(-1.5, Math.min(1.5, adj)));
        }
    }
    // strong known players who already picked a start: keep away from them (a strong neighbour is what ends good openings)
    const strong = auras.filter(a => !a.bot && !a.me && a.str >= 0.4);
    if (strong.length && !zombie) {
        const top0 = Math.max(...cand.map(i => score[i]), 1e-9), rr = (R2 * 2) ** 2;
        for (const i of cand) {
            const x = i % gw, y = (i - x) / gw;
            let pen = 0;
            for (const a of strong) { const d2 = (a.x / k - x) ** 2 + (a.y / k - y) ** 2; if (d2 < rr) pen += (0.3 + a.str) * (1 - d2 / rr); }
            score[i] = Math.max(0, score[i] - 0.4 * top0 * Math.min(1.5, pen));
        }
    }
    // top 3 separated spots
    const top = [];
    const idx = cand.slice().sort((a, b) => score[b] - score[a]);
    max = Math.max(max, ...idx.map(i => score[i]));
    for (const i of idx) {
        const x = i % gw, y = (i - x) / gw;
        if (top.every(t => (t.gx - x) ** 2 + (t.gy - y) ** 2 > (R2 * R2))) top.push({ gx: x, gy: y, x: x * k + k / 2, y: y * k + k / 2, score: max ? score[i] / max : 0 });
        if (top.length === 3) break;
    }
    return { img: off, k, top, mem: tracker.spawnMemory(C.mapKey()).slice(0, 12).map(m => ({ x: m.x * W, y: m.y * H, g: spawnGrade(m), place: m.place, won: m.won })) };
}

// spawn phase: an aura around everyone who has picked a start, in their team colour.
// Heat radius = their start size × 10 (unknown) up to × 30 (strongest known); bots get only a tiny dot.
function strengthOf(p) {
    const rt = rating.ratingOf(p, { live: false });   // spawn phase: your records + clan
    return rt ? rt.skill / 100 : 0;                    // 0 .. 1
}
// one soft region per human: each map cell belongs to whoever reaches it most strongly (distance ÷ their radius),
// so neighbouring hazes meet at a border instead of overlapping; a stronger (known) player's radius is bigger, so their border sits further out
function heatImage(list, W, H) {
    const k = Math.max(1, Math.ceil(Math.sqrt(W * H / 50000))), gw = Math.ceil(W / k), gh = Math.ceil(H / k);
    const off = document.createElement("canvas"); off.width = gw; off.height = gh;
    const o = off.getContext("2d"), img = o.createImageData(gw, gh), px = img.data;
    const n = list.length, xs = new Float64Array(n), ys = new Float64Array(n), inv = new Float64Array(n), a0 = new Float64Array(n), rgb = [];
    list.forEach((a, i) => { xs[i] = a.x / k; ys[i] = a.y / k; inv[i] = 1 / Math.max(1e-6, (a.R / k) ** 2); a0[i] = (a.me ? 0.5 : 1) * (0.45 + 0.3 * a.str); rgb.push(a.rgb.split(",").map(Number)); });
    const e3 = Math.exp(-3);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        let best = -1, bt = 1, bt2 = 1e9;
        for (let i = 0; i < n; i++) {
            const dx = x + 0.5 - xs[i], dy = y + 0.5 - ys[i], t = (dx * dx + dy * dy) * inv[i];
            if (t < bt) { bt2 = Math.min(bt2, bt); bt = t; best = i; } else if (t < bt2) bt2 = t;
        }
        if (best < 0) continue;
        // fade out toward the border with the next player's region (ratio → 1 at the border)
        const edge = Math.min(1, (1 - Math.sqrt(bt / Math.max(bt, bt2))) / 0.18), soft = edge * edge * (3 - 2 * edge);
        const f = soft * (Math.exp(-3 * bt) - e3) / (1 - e3), q = (y * gw + x) * 4, c = rgb[best];
        px[q] = c[0]; px[q + 1] = c[1]; px[q + 2] = c[2]; px[q + 3] = Math.round(255 * a0[best] * f);
    }
    o.putImageData(img, 0, 0);
    return { img: off, k };
}
window.__fxHeatImage = heatImage;   // for offline tests
let heat = null;
function buildAuras() {
    const me = C.me(), out = [];
    const v0 = C.view(), minR = v0 ? Math.min(v0.w, v0.h) / 10 : 100;
    for (const p of C.alivePlayers()) {
        const c = centroid(p);
        if (!c) continue;
        const m = /(\d+)\D+(\d+)\D+(\d+)/.exec(colorOf(p) || "");
        const r0 = Math.max(1.5, Math.sqrt((C.lands()?.[p] || 4) / Math.PI));   // start blob radius (map px)
        const str = strengthOf(p);
        out.push({ x: c.x, y: c.y, r0, bot: C.isBot(p), me: p === me, str, rgb: m ? `${m[1]},${m[2]},${m[3]}` : "200,200,200",
            R: 4 * Math.max(r0 * (10 + 20 * str), minR * (1 + 1.2 * str)) });   // ×40 unknown … ×120 strongest
    }
    heat = v0 ? heatImage(out.filter(a => !a.bot), v0.w, v0.h) : null;
    return out;
}

// rough centre of a player's land from their border pixels (cached 1 s)
const cents = new Map();
function centroid(p) {
    const c = cents.get(p), now = performance.now();
    if (c && now - c.t < 1000) return c.v;
    const v = C.view(), b = C.borders(p);
    let r = null;
    if (v && b && b.length) {
        const step = Math.max(1, Math.floor(b.length / 1500));
        let sx = 0, sy = 0, n = 0;
        for (let i = 0; i < b.length; i += step) { const q = b[i] >> 2; sx += q % v.w; sy += (q / v.w) | 0; n++; }
        r = { x: sx / n, y: sy / n };
    }
    cents.set(p, { v: r, t: now });
    return r;
}

function buildBadges() {
    const d = C.pixels(), v = C.view(), G = tracker.current();
    if (!d || !v || !G) return [];
    const out = [];
    const players = C.alivePlayers().filter(p => p !== C.me() && !C.isBot(p));
    if (!players.length) return out;
    const want = new Set(players);
    const W = v.w, H = v.h, k = Math.max(1, Math.ceil(Math.sqrt(W * H / 120000)));
    const sx = new Map(), sy = new Map(), sn = new Map();
    for (let y = 0; y < H; y += k) for (let x = 0; x < W; x += k) {
        const fP = (y * W + x) * 4;
        if (!C.isOwned(d, fP)) continue;
        const o = C.ownerOf(d, fP);
        if (!want.has(o)) continue;
        sx.set(o, (sx.get(o) || 0) + x); sy.set(o, (sy.get(o) || 0) + y); sn.set(o, (sn.get(o) || 0) + 1);
    }
    for (const p of players) {
        const n = sn.get(p);
        if (!n) continue;
        const b = rating.badgeFor(p);
        if (b && b.text) out.push({ x: sx.get(p) / n, y: sy.get(p) / n, text: b.text, danger: b.danger, tag: b.tag, level: b.level });
    }
    return out;
}

/* ---------- drawing helpers ---------- */
const tmp = document.createElement("canvas"), tctx = tmp.getContext("2d");
let stripe = null;
function stripePattern() {
    if (stripe) return stripe;
    const c = document.createElement("canvas"), n = Math.round(10 * (window.devicePixelRatio || 1));
    c.width = c.height = n;
    const x = c.getContext("2d");
    x.strokeStyle = "rgba(150,255,210,1)"; x.lineWidth = n * 0.28;
    x.beginPath(); x.moveTo(-n, n); x.lineTo(n, -n); x.moveTo(0, 2 * n); x.lineTo(2 * n, 0); x.moveTo(-n, 2 * n); x.lineTo(2 * n, -n); x.stroke();
    return stripe = tctx.createPattern(c, "repeat");
}
function drawStriped(img, dx, dy, dw, dh, alpha) {
    if (tmp.width !== cv.width || tmp.height !== cv.height) { tmp.width = cv.width; tmp.height = cv.height; stripe = null; }
    tctx.globalCompositeOperation = "source-over";
    tctx.clearRect(0, 0, tmp.width, tmp.height);
    tctx.imageSmoothingEnabled = true;
    tctx.drawImage(img, dx, dy, dw, dh);
    tctx.globalCompositeOperation = "source-in";
    tctx.fillStyle = stripePattern();
    tctx.fillRect(0, 0, tmp.width, tmp.height);
    ctx.globalAlpha = alpha;
    ctx.drawImage(tmp, 0, 0);
    ctx.globalAlpha = 1;
}
let vignette = null;
function drawVignette() {
    if (!vignette || vignette.w !== cv.width || vignette.h !== cv.height) {
        const g = ctx.createRadialGradient(cv.width / 2, cv.height / 2, Math.min(cv.width, cv.height) * 0.45, cv.width / 2, cv.height / 2, Math.hypot(cv.width, cv.height) / 2);
        g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.32)");
        vignette = { g, w: cv.width, h: cv.height };
    }
    ctx.fillStyle = vignette.g;
    ctx.fillRect(0, 0, cv.width, cv.height);
}
function pill(x, y, w, h, fill) {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, w, h, h / 2) : ctx.rect(x, y, w, h);
    ctx.fillStyle = fill; ctx.fill();
}

/* ---------- refresh + render ---------- */

let lastBorder = 0, lastEmptyStamp = 0, lastSpawn = 0, lastBadges = 0;
function refresh() {
    const now = performance.now();
    if (!C.inGame()) { borderLayer = emptyLayer = spawnLayer = heat = null; badges = []; auras = []; return; }
    if (C.isSpawnPhase()) {
        if (prefs.spawnRating && now - lastSpawn > 1500) { lastSpawn = now; spawnLayer = buildSpawnLayer(); auras = buildAuras(); }
        borderLayer = emptyLayer = null;
    } else {
        spawnLayer = heat = null; auras = [];
        if (prefs.borderPressure && now - lastBorder > 500) { lastBorder = now; borderLayer = buildBorderLayer(); }
        const el = tracker.current()?.emptyLand;
        if (prefs.emptyLand && el && el.at !== lastEmptyStamp) { lastEmptyStamp = el.at; emptyLayer = buildEmptyLayer(); }
    }
    const bt = tracker.current()?.bestTarget;
    if (bt != null && C.alive(bt) && !C.isSpawnPhase()) {
        if (!target || target.p !== bt || now - target.at > 600) {
            const b = C.borders(bt), v = C.view();
            if (v && b.length) {
                const step = Math.max(1, Math.floor(b.length / 6000));
                const pts = [];
                let sx = 0, sy = 0;
                for (let i = 0; i < b.length; i += step) { const q = b[i] >> 2; pts.push(q); sx += q % v.w; sy += (q / v.w) | 0; }
                target = { p: bt, pts: Int32Array.from(pts), cx: sx / pts.length, cy: sy / pts.length, w: v.w, name: C.nameOf(bt), at: now };
            }
        }
    } else target = null;
    if (prefs.badges && now - lastBadges > 2000) { lastBadges = now; badges = buildBadges(); }
    if (!prefs.borderPressure) borderLayer = null;
    if (!prefs.emptyLand) emptyLayer = null;
    if (!prefs.badges) badges = [];
}
setInterval(() => { try { refresh(); } catch (e) { console.error("[fxplus overlay]", e); } }, 250);

const tag = document.createElement("button");
tag.id = "pc-bt-tag";
tag.title = "Attack";
tag.onclick = e => { e.stopPropagation(); window.__crimsonAttackBest?.(); };
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: `
#pc-bt-tag { position: fixed; z-index: 3; display: none; transform: translate(-50%, -50%); cursor: pointer; white-space: nowrap;
  font: 600 10px Lexend, "Trebuchet MS", sans-serif; color: #fff; padding: 1px 6px; border-radius: 999px; line-height: 1.3;
  background: rgba(150,12,36,.9); border: 1px solid #ffd640; box-shadow: 0 2px 6px rgba(0,0,0,.45); }
#pc-bt-tag:hover { background: #c4122e; transform: translate(-50%, -50%) scale(1.06); }` }));
let tagShown = false, lastPos = 0, posKey = "";

// where attacker a meets defender b: a point on a's border touching b (or the closest point when only water lies between), and the push direction
const fronts = new Map();
function front(a, b) {
    const key = a + ":" + b, c = fronts.get(key), now = performance.now();
    if (c && now - c.t < 600) return c.v;
    const v = C.view(), d = C.pixels(), bd = C.borders(a), cb = centroid(b), ca = centroid(a);
    let r = null;
    if (v && d && bd.length && cb) {
        const W = v.w, off = [-4 * W, 4, 4 * W, -4], step = Math.max(1, Math.floor(bd.length / 6000));
        const pts = [];
        for (let i = 0; i < bd.length; i += step) {
            const fP = bd[i];
            for (let k = 0; k < 4; k++) { const q = fP + off[k]; if (C.isOwned(d, q) && C.ownerOf(d, q) === b) { pts.push(fP >> 2); break; } }
        }
        let sx, sy;
        if (pts.length) {
            let mx = 0, my = 0;
            for (const q of pts) { mx += q % W; my += (q / W) | 0; }
            mx /= pts.length; my /= pts.length;
            let best = pts[0], bd2 = Infinity;
            for (const q of pts) { const dd = (q % W - mx) ** 2 + (((q / W) | 0) - my) ** 2; if (dd < bd2) { bd2 = dd; best = q; } }
            sx = best % W; sy = (best / W) | 0;
        } else {                                   // not touching (boat / across water): a's border point closest to b
            let bd2 = Infinity;
            for (let i = 0; i < bd.length; i += step) { const q = bd[i] >> 2, dd = (q % W - cb.x) ** 2 + (((q / W) | 0) - cb.y) ** 2; if (dd < bd2) { bd2 = dd; sx = q % W; sy = (q / W) | 0; } }
        }
        let dx = cb.x - sx, dy = cb.y - sy;
        if (Math.hypot(dx, dy) < 2 && ca) { dx = sx - ca.x; dy = sy - ca.y; }
        const L = Math.hypot(dx, dy) || 1;
        r = { x: sx, y: sy, dx: dx / L, dy: dy / L };
    }
    fronts.set(key, { v: r, t: now });
    if (fronts.size > 200) fronts.clear();
    return r;
}
function drawArrow(f, w, rgb, alpha, lbl, bg, now) {
    const v = C.view();
    if (!v) return;
    const sx = f.x * v.s - v.ox + v.s / 2, sy = f.y * v.s - v.oy + v.s / 2;
    const back = 24 + 2 * w, fwd = 50 + 4 * w;
    const x1 = sx - f.dx * back, y1 = sy - f.dy * back, x2 = sx + f.dx * fwd, y2 = sy + f.dy * fwd;
    const h = 10 + 1.6 * w, ex = x2 - f.dx * h * 0.6, ey = y2 - f.dy * h * 0.6;
    ctx.lineCap = "round";
    ctx.strokeStyle = `rgba(0,0,0,${0.45 * alpha})`; ctx.lineWidth = w + 3;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = `rgba(${rgb},${0.9 * alpha})`; ctx.lineWidth = w; ctx.setLineDash([Math.max(10, 2.5 * w), Math.max(6, 1.2 * w)]); ctx.lineDashOffset = -now / 40;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]); ctx.lineCap = "butt";
    const ang = Math.atan2(f.dy, f.dx), spread = 0.55;
    ctx.fillStyle = `rgba(${rgb},${alpha})`;
    ctx.beginPath(); ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - Math.cos(ang - spread) * h * 1.6, y2 - Math.sin(ang - spread) * h * 1.6);
    ctx.lineTo(x2 - Math.cos(ang + spread) * h * 1.6, y2 - Math.sin(ang + spread) * h * 1.6); ctx.fill();
    const fs = Math.round(11 * (window.devicePixelRatio || 1));
    ctx.font = `bold ${fs}px Lexend, Trebuchet MS`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const tw = ctx.measureText(lbl).width + 12, lx = x1 - f.dx * (tw / 2 + 4), ly = y1 - f.dy * (fs + 4);
    pill(lx - tw / 2, ly - fs * .8, tw, fs * 1.6, `rgba(${bg},${0.9 * alpha})`);
    ctx.fillStyle = `rgba(255,255,255,${alpha})`; ctx.fillText(lbl, lx, ly + 1);
}

function render() {
    requestAnimationFrame(render);
    if (!tag.isConnected) document.body.appendChild(tag);
    if (!tagShown) tag.style.display = "none";
    tagShown = false;
    if (cv.width !== base.width || cv.height !== base.height) { cv.width = base.width; cv.height = base.height; lastPos = 0; }
    if (performance.now() - lastPos > 250) {
        lastPos = performance.now();
        const r = base.getBoundingClientRect();
        const k = r.left + "," + r.top + "," + r.width + "," + r.height;
        if (k !== posKey) { posKey = k; cv.style.left = r.left + "px"; cv.style.top = r.top + "px"; cv.style.width = r.width + "px"; cv.style.height = r.height + "px"; }
    }
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!C.inGame() || !prefs.enabled) { window.__fxTargetMark = -1; return; }
    const v = C.view();
    if (!v) return;
    if (prefs.vignette) drawVignette();
    const s = v.s, ox = v.ox, oy = v.oy;
    const X = mx => mx * s - ox, Y = my => my * s - oy;

    if (strengthHeld && C.inGame()) {
        if (!strengthLayer || performance.now() - strengthAt > 700) { strengthLayer = buildStrengthLayer(); strengthAt = performance.now(); }
        if (strengthLayer) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(strengthLayer.img, X(0), Y(0), strengthLayer.img.width * strengthLayer.k * s, strengthLayer.img.height * strengthLayer.k * s);
        }
    }

    if (emptyLayer) {
        drawStriped(emptyLayer.img, X(0), Y(0), emptyLayer.img.width * emptyLayer.k * s, emptyLayer.img.height * emptyLayer.k * s, 0.45);
        ctx.font = `bold ${Math.max(11, Math.round(13 * (window.devicePixelRatio || 1)))}px Lexend, Trebuchet MS`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        for (const c of emptyLayer.comps.slice(0, 12)) {
            if (!c.touchesMe || c.px > 0.12 * emptyLayer.img.width * emptyLayer.img.height * emptyLayer.k * emptyLayer.k) continue;
            const x = X(c.x), y = Y(c.y);
            if (x < 0 || y < 0 || x > cv.width || y > cv.height) continue;
            const label = C.fmt(c.px) + " px empty";
            const w = ctx.measureText(label).width + 16, h = parseInt(ctx.font.match(/(\d+)px/)[1]) + 8;
            pill(x - w / 2, y - h / 2, w, h, c.touchesMe ? "rgba(10,70,45,0.85)" : "rgba(20,30,50,0.7)");
            ctx.fillStyle = c.touchesMe ? "#9dffc4" : "#d8e4ff";
            ctx.fillText(label, x, y + 1);
        }
    }

    if (borderLayer) {
        const W = borderLayer.w;
        const core = Math.max(1.5, s), glow = core + Math.max(3, s * 0.8);
        for (const pass of [0, 1]) {
            const size = pass ? core : glow;
            ctx.globalAlpha = pass ? (s > 4 ? 0.55 : 0.95) : 0.22;
            const blink = 0.5 + 0.5 * Math.sin(performance.now() * 2 * Math.PI / 700);
            for (const [kind, pts] of Object.entries(borderLayer.pts)) {
                if (!pts.length || kind === "empty") continue;
                ctx.fillStyle = kind === "threat" ? `rgba(255,${Math.round(40 + 180 * blink)},${Math.round(40 + 60 * blink)},${0.55 + 0.45 * blink})` : COLORS[kind];
                ctx.beginPath();
                for (let i = 0; i < pts.length; i++) {
                    const p = pts[i], x = X(p % W) + s / 2 - size / 2, y = Y((p / W) | 0) + s / 2 - size / 2;
                    if (x < -size || y < -size || x > cv.width || y > cv.height) continue;
                    ctx.rect(x, y, size, size);
                }
                ctx.fill();
            }
        }
        ctx.globalAlpha = 1;
    }

    if (target && prefs.bestTarget !== false) {
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 2 * Math.PI / 1800);   // slow blink
        const size = Math.max(3, s * 1.15);
        ctx.fillStyle = `rgba(255, 214, 64, ${0.08 + 0.85 * pulse})`;
        ctx.beginPath();
        for (let i = 0; i < target.pts.length; i++) {
            const q = target.pts[i], x = X(q % target.w) + s / 2 - size / 2, y = Y((q / target.w) | 0) + s / 2 - size / 2;
            if (x < -size || y < -size || x > cv.width || y > cv.height) continue;
            ctx.rect(x, y, size, size);
        }
        ctx.fill();
        window.__fxTargetMark = target.p;   // 🎯 drawn next to their % on the map label (nameRendering patch)
    } else window.__fxTargetMark = -1;

    // "where is this player?" — flash their border for 3.5 s after a leaderboard click
    const loc = window.__crimsonLocate;
    if (loc && performance.now() - loc.at < 3500 && C.alive(loc.p)) {
        const b = C.borders(loc.p), W = v.w;
        const step = Math.max(1, Math.floor(b.length / 8000)), size = Math.max(3, s * 1.2);
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 120);
        ctx.fillStyle = `rgba(90,220,255,${0.35 + 0.6 * pulse})`;
        ctx.beginPath();
        for (let i = 0; i < b.length; i += step) {
            const q = b[i] >> 2, x = X(q % W) + s / 2 - size / 2, y = Y((q / W) | 0) + s / 2 - size / 2;
            if (x < -size || y < -size || x > cv.width || y > cv.height) continue;
            ctx.rect(x, y, size, size);
        }
        ctx.fill();
        const c = centroid(loc.p);
        if (c) {
            const fs = Math.round(13 * (window.devicePixelRatio || 1));
            ctx.font = `bold ${fs}px Lexend, Trebuchet MS`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            const lbl = C.nameOf(loc.p), w = ctx.measureText(lbl).width + 18;
            pill(X(c.x) - w / 2, Y(c.y) - fs * 2.6, w, fs * 1.7, "rgba(10,60,80,.9)");
            ctx.fillStyle = "#fff"; ctx.fillText(lbl, X(c.x), Y(c.y) - fs * 1.75);
        }
    }

    // team pings you sent: expanding ring on the target for 3 s
    for (const pg of pings) {
        const age = (performance.now() - pg.at) / 3000;
        if (age > 1) continue;
        const c = centroid(pg.p);
        if (!c) continue;
        const x = X(c.x), y = Y(c.y), r = 18 + 50 * age;
        ctx.lineWidth = 4; ctx.strokeStyle = `rgba(255,214,64,${1 - age})`;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, 7); ctx.stroke();
    }

    // attack arrows: start on the attacker's side of the shared front and point into the defender;
    // thickness grows with the size of the attack (vs your troops)
    if (prefs.arrows !== false && C.alive(C.me())) {
        const me = C.me(), now = performance.now(), dpr = window.devicePixelRatio || 1;
        const myBal = Math.max(1, C.balances()?.[me] || 1);
        const width = tr => Math.max(2, Math.min(18, 2 + 14 * Math.sqrt(tr / Math.max(myBal, tr)))) * Math.min(1.5, dpr);
        const AD = window.__fxAtkData, n = AD?.count(me) || 0;
        for (let i = 0; i < n; i++) {
            const t = AD.target(me, i), tr = AD.troops(me, i);
            if (t == null || t === me || !C.alive(t)) continue;           // empty land: no arrow
            const f = front(me, t);
            if (f) drawArrow(f, width(tr), "255,211,92", 1, "➜ " + C.fmt(tr), "110,80,10", now);
        }
        for (const a of tracker.current()?.incoming || []) {
            const age = (now - a.at) / 4000;
            if (age > 1 || !C.alive(a.a)) continue;
            const f = front(a.a, me);
            if (f) drawArrow(f, width(a.troops), "255,60,50", 1 - age, "⚔ " + C.fmt(a.troops), "120,10,20", now);
        }
    }

    if (auras.length) {
        if (heat) {
            ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
            ctx.drawImage(heat.img, X(0), Y(0), heat.img.width * heat.k * s, heat.img.height * heat.k * s);
        }
        for (const a of auras) {
            const x = X(a.x), y = Y(a.y);
            if (a.bot) {                                   // bots: tiny dot, no heat
                const r = Math.max(1.5, a.r0 * s * 0.9);
                if (x < -r || y < -r || x > cv.width + r || y > cv.height + r) continue;
                ctx.fillStyle = `rgba(${a.rgb},.75)`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
            } else if (a.str >= 0.6) {                     // strong known player: small ring at their start
                const r = Math.max(6, a.r0 * s * 3);
                ctx.lineWidth = 2; ctx.strokeStyle = `rgba(${a.rgb},.9)`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
            }
        }
    }
    if (spawnLayer?.mem?.length) {
        const r = Math.max(5, 6 * (window.devicePixelRatio || 1));
        ctx.font = `bold ${Math.round(r * 1.5)}px Lexend, Trebuchet MS`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        for (const m of spawnLayer.mem) {
            const x = X(m.x), y = Y(m.y);
            ctx.lineWidth = Math.max(2, r * 0.35);
            ctx.strokeStyle = m.g > 0.2 ? "rgba(120,255,170,.95)" : m.g < -0.2 ? "rgba(255,90,90,.95)" : "rgba(255,230,140,.9)";
            ctx.fillStyle = "rgba(10,10,14,.7)";
            ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
            ctx.fillStyle = ctx.strokeStyle; ctx.fillText(m.won ? "★" : String(m.place), x, y - r * 1.9);
        }
    }
    if (spawnLayer) {
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
        const r = Math.max(10, 14 * (window.devicePixelRatio || 1));
        ctx.font = `bold ${Math.round(r)}px Lexend, Trebuchet MS`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        spawnLayer.top.forEach((t, i) => {
            const x = X(t.x), y = Y(t.y);
            ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, 7);
            ctx.fillStyle = "rgba(60,255,150,0.18)"; ctx.fill();
            ctx.beginPath(); ctx.arc(x, y, r * 1.25, 0, 7);
            ctx.fillStyle = "rgba(8,20,16,0.85)"; ctx.fill();
            ctx.lineWidth = Math.max(2, r * 0.18); ctx.strokeStyle = i === 0 ? "#5dffa0" : "rgba(150,255,200,0.8)"; ctx.stroke();
            ctx.fillStyle = "#fff"; ctx.fillText(String(i + 1), x, y + 1);
            if (i === 0) {
                ctx.font = `bold ${Math.round(r * 0.9)}px Lexend, Trebuchet MS`;
                ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.75)"; ctx.strokeText("Best start", x, y + r * 2.6);
                ctx.fillStyle = "#5dffa0"; ctx.fillText("Best start", x, y + r * 2.6);
                ctx.font = `bold ${Math.round(r)}px Lexend, Trebuchet MS`;
            }
        });
    }

    if (badges.length) {
        const fs = Math.max(11, Math.round(12 * (window.devicePixelRatio || 1)));
        ctx.font = `bold ${fs}px Lexend, Trebuchet MS`;
        ctx.textAlign = "center"; ctx.textBaseline = "top";
        for (const b of badges) {
            const x = X(b.x), y = Y(b.y) + fs * 1.6;
            if (x < 0 || y < 0 || x > cv.width || y > cv.height) continue;
            const w = ctx.measureText(b.text).width + 16;
            pill(x - w / 2, y - 3, w, fs + 7, b.tag === "bad" ? "rgba(70,70,70,0.85)" : b.tag === "good" ? "rgba(140,22,22,0.88)"
                : b.level === "strong" ? "rgba(160,20,32,0.9)" : b.level === "weak" ? "rgba(20,110,60,0.88)" : b.level === "avg" ? "rgba(140,100,10,0.88)"
                : b.danger ? "rgba(140,22,22,0.88)" : "rgba(18,36,80,0.85)");
            ctx.fillStyle = "#fff";
            ctx.fillText(b.text, x, y);
        }
    }
}
requestAnimationFrame(render);

export default { refresh };

// hover tag: troops of the player under the mouse, and how strong they are next to you (0.1× … 2×)
const strTag = document.createElement("div");
strTag.id = "pc-strength";
strTag.style.cssText = "position:fixed;pointer-events:none;z-index:40;display:none;padding:2px 7px;border-radius:6px;white-space:nowrap;"
    + "background:rgba(18,6,11,.9);border:1px solid rgba(179,18,46,.55);color:#eef;font-family:Lexend,'Trebuchet MS',sans-serif;line-height:1.25;box-shadow:0 4px 14px rgba(0,0,0,.45)";
document.body.appendChild(strTag);
let tagQueued = false, tagEv = null;
function strengthTag() {
    tagQueued = false;
    const e = tagEv;
    try {
        if (!prefs.enabled || prefs.hoverStrength === false || !e || !e.target || e.target.tagName !== "CANVAS" || !C.inGame() || C.isSpawnPhase()) { strTag.style.display = "none"; return; }
        const p = ownerAt(e.clientX, e.clientY), me = C.me();
        if (p < 0 || p === me) { strTag.style.display = "none"; return; }
        const bal = C.balances(), land = C.lands(), t = bal[p] || 0, mine = C.alive(me) ? bal[me] || 0 : 0;
        const name = C.nameOf(p).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
        let rel = "";
        if (!(mine > 0)) { strTag.style.display = "none"; return; }
        {
            const r = t / mine, s = r >= 10 ? Math.round(r) : r >= 0.995 ? r.toFixed(1) : r >= 0.1 ? r.toFixed(1) : r.toFixed(2);
            const col = C.allied(p, me) ? "#8fc8ff" : r < 0.5 ? "#7be08a" : r <= 1.5 ? "#f2d15c" : "#ff6b6b";
            const ps = C.pactState(p);
            rel = `<b style="color:${col}">${s}× ${r < 1 ? "weaker" : r > 1 ? "stronger" : "even"}</b>${ps === "pact" ? " 🤝 pact" : ps === "offer" ? " 🤝 offers pact" : ""}`;
        }
        const z = window.__crimsonZoom?.() || 1;
        strTag.innerHTML = rel;
        strTag.style.fontSize = (11 * z).toFixed(1) + "px";
        strTag.style.display = "block";
        const w = strTag.offsetWidth, h = strTag.offsetHeight;
        let x = e.clientX + 18, y = e.clientY + 18;
        if (x + w > innerWidth - 6) x = e.clientX - w - 14;
        if (y + h > innerHeight - 6) y = e.clientY - h - 14;
        strTag.style.left = x + "px"; strTag.style.top = y + "px";
    } catch (err) { strTag.style.display = "none"; }
}
document.addEventListener("pointermove", e => { tagEv = e; if (!tagQueued) { tagQueued = true; requestAnimationFrame(strengthTag); } }, true);
document.addEventListener("pointerleave", () => { strTag.style.display = "none"; });
setInterval(() => { if (!strTag.isConnected) document.body.appendChild(strTag); if (strTag.style.display !== "none" && tagEv) strengthTag(); }, 500);   // troop counts change while the mouse rests
