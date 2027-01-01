// Crimson leaderboard: land bar per player (length = land vs leader, colour = troop strength), bots tagged, you pinned.
import * as C from "./core.js";
import { prefs } from "./prefs.js";
import scouting from "./scouting.js";
import rating from "./rating.js";
import { teamColorOf } from "./teamcolors.js";

const css = `
#pc-lb { position: fixed; left: 8px; top: 8px; width: 215px; z-index: 18; display: none; font: 11.5px/1.2 Lexend, "Trebuchet MS", sans-serif; color: #f3e6e8;
  background: linear-gradient(180deg, rgba(36,10,18,.88), rgba(18,6,11,.9)); border: 1px solid rgba(179,18,46,.5); border-radius: 9px; padding: 5px 6px 4px;
  box-shadow: 0 4px 12px rgba(0,0,0,.4); }
#pc-lb .hd { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px; }
#pc-lb .hd b { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: #E0475F; }
#pc-lb .tabs { display: flex; gap: 3px; }
#pc-lb .tabs button { all: unset; cursor: pointer; font-size: 9.5px; padding: 1px 5px; border-radius: 5px; color: #c9b3b8; }
#pc-lb .tabs button.on { background: rgba(179,18,46,.5); color: #fff; }
#pc-lb .r[data-p] { cursor: pointer; }
#pc-lb .r[data-p]:hover { background: rgba(255,255,255,.06); }
#pc-lb .r { display: grid; grid-template-columns: 16px 9px 1fr auto; gap: 0 5px; align-items: center; padding: 2px 3px; border-radius: 5px; border-left: 2px solid transparent; }
#pc-lb .r.me { background: linear-gradient(90deg, rgba(255,211,92,.32), rgba(224,71,95,.28)); border-left: 3px solid #ffd35c; box-shadow: inset 0 0 0 1px rgba(255,211,92,.55); }
#pc-lb .r.me .nm { color: #ffe9a8; font-weight: 700; }
#pc-lb .r.me .v, #pc-lb .r.me .n { color: #ffd35c; font-weight: 700; }
#pc-lb .r.ally { border-left-color: #5aa0ff; }
#pc-lb .r.gap { margin-top: 2px; border-top: 1px dashed rgba(255,255,255,.12); padding-top: 2px; }
#pc-lb .n { color: #8d7d82; font-size: 10px; text-align: right; font-variant-numeric: tabular-nums; }
#pc-lb .dot { width: 9px; height: 9px; border-radius: 3px; box-shadow: 0 0 0 1px rgba(255,255,255,.3); }
#pc-lb .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
#pc-lb .bot .nm { color: #9b8a8f; font-weight: 400; }
#pc-lb .tag { font-size: 8.5px; font-weight: 600; letter-spacing: .06em; color: #9b8a8f; border: 1px solid rgba(155,138,143,.45); border-radius: 4px; padding: 0 3px; margin-left: 4px; vertical-align: 1px; }
#pc-lb .tag.good { color: #8dffb6; border-color: rgba(80,220,130,.5); }
#pc-lb .tag.bad { color: #ff8a80; border-color: rgba(255,110,100,.5); }
#pc-lb .tag.strong { color: #ff7a85; border-color: rgba(255,110,120,.6); }
#pc-lb .tag.avg { color: #ffd35c; border-color: rgba(255,211,92,.5); }
#pc-lb .tag.guess { border-style: dashed; opacity: .85; }
#pc-lb .tag.weak { color: #8dffb6; border-color: rgba(80,220,130,.5); }
#pc-lb .v { font-size: 11px; font-variant-numeric: tabular-nums; color: #d9c3c7; }
#pc-lb .bar { grid-column: 3 / 5; height: 3px; border-radius: 2px; background: rgba(255,255,255,.08); margin-top: 1px; overflow: hidden; }
#pc-lb .bar i { display: block; height: 100%; border-radius: 3px; }
#pc-lb .rows { overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: rgba(224,71,95,.6) transparent; }
#pc-lb .rows::-webkit-scrollbar { width: 6px; }
#pc-lb .rows::-webkit-scrollbar-thumb { background: rgba(224,71,95,.6); border-radius: 3px; }
#pc-lb .rows::-webkit-scrollbar-track { background: transparent; }
`;
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));
const box = Object.assign(document.createElement("div"), { id: "pc-lb" });
box.innerHTML = `<div class="hd"><b>Leaders</b><div class="tabs"><button data-f="all" class="on">All</button><button data-f="humans">Humans</button></div></div><div class="rows"></div><div class="pin"></div>`;
let filter = "all";
// click a row: flash that player's land on the map
box.addEventListener("click", e => {
    const row = e.target.closest("[data-p]");
    if (!row) return;
    e.stopPropagation();
    window.__crimsonLocate = { p: +row.dataset.p, at: performance.now() };
});
// scrolling the list must not zoom the map
box.addEventListener("wheel", e => e.stopPropagation(), { passive: true });
box.querySelectorAll(".tabs button").forEach(b => b.onclick = () => {
    filter = b.dataset.f;
    box.querySelectorAll(".tabs button").forEach(x => x.classList.toggle("on", x === b));
    last = "";
});

const colorCache = new Map();
export function colorOf(p) {
    const tc = teamColorOf(p);
    if (tc) return tc;
    const c = colorCache.get(p);
    if (c && performance.now() - c.t < 5000) return c.v;
    let v = "#888", rgb = null;
    try { rgb = window.__fxFill?.(p); } catch { }
    const d = C.pixels(), b = C.borders(p);
    if (rgb && rgb.every(x => x >= 0)) {
        // the player's own colour on the map, lifted when it is too dark to read on a dark panel
        const top = Math.max(...rgb, 1), k = top < 150 ? 150 / top : 1;
        v = `rgb(${rgb.map(x => Math.min(255, Math.round(Math.max(x, 24) * k))).join(",")})`;
    } else if (d && b && b.length) {
        const f = b[0];   // border pixels carry the player's (darker) colour
        v = `rgb(${Math.min(255, d[f] + 40)},${Math.min(255, d[f + 1] + 40)},${Math.min(255, d[f + 2] + 40)})`;
    }
    colorCache.set(p, { v, t: performance.now() });
    return v;
}
// troop strength 0..150 per px -> red .. amber .. green
const health = den => `hsl(${Math.round(Math.max(0, Math.min(1, den / 150)) * 120)}, 75%, 52%)`;

function renderTeams(me, land, bal) {
    const teams = new Map();
    for (const p of C.alivePlayers()) {
        const t = C.teamOf(p);
        const o = teams.get(t) || { t, land: 0, troops: 0, n: 0, mine: false, sample: p };
        o.land += land[p]; o.troops += bal[p]; o.n++; if (p === me) o.mine = true;
        teams.set(t, o);
    }
    const list = [...teams.values()].sort((a, b) => b.land - a.land);
    const max = Math.max(1, list[0]?.land || 1);
    const key = "T" + list.map(t => t.t + ":" + t.land + ":" + Math.round(t.troops / 100)).join("|");
    if (key === last) return;
    last = key;
    box.querySelector(".rows").innerHTML = list.map((t, i) => {
        const den = t.land ? t.troops / t.land : 0;
        return `<div class="r${t.mine ? " me" : ""}"><span class="n">${i + 1}</span><span class="dot" style="background:${colorOf(t.sample)}"></span>`
            + `<span class="nm">Team ${i + 1}${t.mine ? " (you)" : ""} · ${t.n}</span><span class="v">${C.fmt(t.land)}</span>`
            + `<span></span><span></span><div class="bar"><i style="width:${(100 * t.land / max).toFixed(1)}%;background:${health(den)}"></i></div></div>`;
    }).join("");
}

// your notes on this player: ★ good / ✗ bad / strong (from past games)
function mark(p) {
    const b = rating.badgeFor(p);
    if (!b) return "";
    if (b.tag === "good") return '<span class="tag good">★</span>';
    if (b.tag === "bad") return '<span class="tag bad">✗</span>';
    if (b.level) return `<span class="tag ${b.level}${b.sure ? "" : " guess"}">${b.level} ${b.skill}${b.sure ? "" : "?"}</span>`;
    return "";
}

let last = "";
setInterval(() => {
    try {
        if (!box.isConnected) document.body.appendChild(box);
        const on = prefs.enabled && prefs.uiLeaderboard && C.state() === 1 && !C.isSpawnPhase() && !!window.__fxHooks?.includes("hideLeaderboard");
        window.__fxHideLb = on;
        box.style.display = on ? "block" : "none";
        if (!on) return;
        const me = C.me(), land = C.lands(), bal = C.balances();

        let ids = C.alivePlayers();
        if (filter === "humans") ids = ids.filter(p => !C.isBot(p) || p === me);
        ids.sort((a, b) => land[b] - land[a]);
        // everyone (up to 150) in a list that shows 10 and scrolls; you stay pinned under it when you're below the 10th
        const N = 10, list = ids.slice(0, N), myRank = ids.indexOf(me);   // top 10 only
        const rows = list.map((p, i) => [p, i + 1]);
        const pin = [];
        const max = Math.max(1, land[ids[0]] || 1);
        const key = rows.concat(pin).map(([p, r]) => p + ":" + r + ":" + land[p] + ":" + Math.round(bal[p] / 50)).join("|") + filter;
        if (key === last) return;
        last = key;
        const row = ([p, r, gap]) => {
            const den = land[p] ? bal[p] / land[p] : 0, bot = C.isBot(p);
            const cls = ["r", p === me ? "me" : "", bot ? "bot" : "", p !== me && C.isTeamGame() && C.allied(p, me) ? "ally" : "", gap ? "gap" : ""].join(" ");
            const name = C.nameOf(p).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
            return `<div class="${cls}" data-p="${p}" title="Show on map"><span class="n">${r}</span><span class="dot" style="background:${colorOf(p)}"></span>`
                + `<span class="nm">${name}${bot ? '<span class="tag">BOT</span>' : mark(p)}</span><span class="v">${C.fmt(land[p])}</span>`
                + `<span></span><span></span><div class="bar"><i style="width:${(100 * land[p] / max).toFixed(1)}%;background:${health(den)}"></i></div></div>`;
        };
        const rowsEl = box.querySelector(".rows");
        rowsEl.innerHTML = rows.map(row).join("");
        box.querySelector(".pin").innerHTML = pin.map(row).join("");
        const first = rowsEl.firstElementChild;
        if (first) {
            // as many rows as fit above the emoji bar (the panel can be shown at twice the size)
            const rh = first.getBoundingClientRect().height || 1, room = innerHeight - rowsEl.getBoundingClientRect().top - box.querySelector(".pin").getBoundingClientRect().height
                - Math.max(130, (document.getElementById("pc-emojibar")?.getBoundingClientRect().height || 0) + 105 + (prefs.uiPie ? 3 * Math.max(42, 0.075 * innerHeight) : 0));   // emoji bar, exit button, circle charts
            const fit = Math.max(3, Math.min(N, Math.floor(room / rh)));
            const h = Math.ceil(first.offsetHeight * fit + 1) + "px"; if (rowsEl.style.maxHeight !== h) rowsEl.style.maxHeight = h;
        }
    } catch (e) { console.error("[crimson lb]", e); }
}, 250);
