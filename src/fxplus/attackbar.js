// Crimson attack-% bar: drag, click − / +, or scroll. Same % the game and your keys use.
import * as C from "./core.js";
import { prefs } from "./prefs.js";
import { colorOf } from "./leaderboard.js";

const css = `
#pc-abar { position: fixed; transition: border-color .2s, box-shadow .2s; left: 50%; bottom: 0; transform: translateX(-50%); z-index: 6; display: none; align-items: center; gap: 6px;
  width: min(368px, 56vw); padding: 5px 7px; border-radius: 11px 11px 0 0; border-bottom: none !important; font-family: Lexend, "Trebuchet MS", sans-serif; user-select: none;
  background: linear-gradient(180deg, rgba(40,12,20,.9), rgba(18,6,11,.93)); border: 1px solid rgba(224,71,95,.45); box-shadow: 0 8px 26px rgba(0,0,0,.5); }
#pc-abar button { all: unset; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; border-radius: 7px; cursor: pointer;
  font: 700 15px Lexend, sans-serif; color: #fff; background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.12); }
#pc-abar button:hover { background: rgba(179,18,46,.5); }
#pc-abar .track { position: relative; flex: 1; height: 24px; border-radius: 7px; background: rgba(255,255,255,.07); overflow: hidden; cursor: ew-resize; }
#pc-abar .fill { position: absolute; inset: 0 auto 0 0; background: linear-gradient(90deg, #8E0E24, #E0475F 70%, #ffd35c); }
#pc-abar .lbl { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 11.5px; font-weight: 600; color: #fff;
  text-shadow: 0 1px 3px rgba(0,0,0,.8); font-variant-numeric: tabular-nums; }
#pc-abar .lbl small { font-weight: 500; opacity: .85; }
#pc-abar .pay { position: absolute; left: 10px; right: 10px; top: 1px; height: 2px; border-radius: 2px; background: rgba(255,255,255,.08); overflow: hidden; pointer-events: none; }
#pc-abar .pay i { display: block; height: 100%; width: 0; background: rgba(255,211,92,.55); }
#pc-abar.payday { border-color: #ffd35c; box-shadow: 0 0 14px rgba(255,211,92,.55), 0 8px 26px rgba(0,0,0,.5); }
#pc-abar.payday .pay i { background: #ffd35c; }
#pc-inc { position: fixed; left: 50%; transform: translateX(-50%); z-index: 6; display: none; flex-direction: column; gap: 3px; width: 210px; pointer-events: none;
  font: 600 11px Lexend, "Trebuchet MS", sans-serif; color: #f3e6e8; }
#pc-inc .r { display: grid; grid-template-columns: 14px 8px 1fr auto; gap: 0 6px; align-items: center; padding: 3px 9px; border-radius: 8px;
  background: linear-gradient(180deg, rgba(70,8,18,.93), rgba(34,5,10,.93)); border: 1px solid rgba(255,80,90,.65); box-shadow: 0 3px 10px rgba(0,0,0,.45); }
#pc-inc .ic { color: #ff6f7d; font-size: 11px; }
#pc-inc .dot { width: 8px; height: 8px; border-radius: 3px; box-shadow: 0 0 0 1px rgba(255,255,255,.3); }
#pc-inc .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
#pc-inc .v { font-variant-numeric: tabular-nums; }
#pc-inc .v.hi { color: #ff7a6e; } #pc-inc .v.mid { color: #ffd35c; }
`;
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));
const bar = Object.assign(document.createElement("div"), { id: "pc-abar" });
bar.innerHTML = `<button class="dn" title="Less">−</button><div class="track"><div class="fill"></div><div class="lbl"><span class="tr"></span><small class="pc"></small></div></div><button class="up" title="More">+</button><div class="pay" title="Land payout: attack right after it"><i></i></div>`;
const kf = () => window.__fx?.keybindFunctions;
const repaint = () => kf()?.repaintAttackPercentageBar?.();
const setPct = v => { kf()?.setAbsolute?.(Math.min(1, Math.max(1 / 1024, v))); repaint(); };
const STEP = 11 / 12;                                    // same step as the game's − / + buttons
bar.querySelector(".dn").onclick = e => { e.stopPropagation(); kf()?.setRelative?.(STEP); repaint(); };
bar.querySelector(".up").onclick = e => { e.stopPropagation(); kf()?.setRelative?.(1 / STEP); repaint(); };
const track = bar.querySelector(".track");
const fromX = x => { const r = track.getBoundingClientRect(); return (x - r.left) / r.width; };
track.addEventListener("pointerdown", e => { e.stopPropagation(); track.setPointerCapture(e.pointerId); setPct(fromX(e.clientX)); });
track.addEventListener("pointermove", e => { if (track.hasPointerCapture(e.pointerId)) setPct(fromX(e.clientX)); });
bar.addEventListener("wheel", e => { e.preventDefault(); e.stopPropagation(); kf()?.setRelative?.(e.deltaY > 0 ? STEP : 1 / STEP); repaint(); }, { passive: false });
for (const t of ["mousedown", "mouseup", "click", "touchstart"]) bar.addEventListener(t, e => e.stopPropagation());

// stacked up from the bottom edge: attack bar, troops panel, your attacks (game boxes), then who is attacking you
const inc = Object.assign(document.createElement("div"), { id: "pc-inc" });
let colBottom = null, colN = 0, colStep = 0, colTopCss = 0, colAt = 0;
window.__fxAtkPos = (i, step, n) => {
    if (colBottom == null) return null;
    colN = n; colStep = step; colAt = performance.now();
    return colBottom - (n - i) * step;
};
function layout(on) {
    const z = window.__crimsonZoom?.() || 1, top = document.getElementById("pc-top");
    if (!on || !C.inGame()) { if (top && top.style.top) top.style.top = ""; colBottom = null; inc.style.display = "none"; return; }
    let y = bar.getBoundingClientRect().top - 6;
    if (top && top.style.display !== "none" && top.offsetHeight) {
        const h = top.getBoundingClientRect().height, want = ((y - h) / z).toFixed(1) + "px";
        if (top.style.top !== want) top.style.top = want;
        y -= h + 6;
    }
    const s = window.__fx?.hoveringTooltip?.canvasPixelScale || window.devicePixelRatio || 1;
    colBottom = Math.round(y * s);
    // boxes in the column: what the game drew lately, or at least your own land attacks
    const n = Math.max(performance.now() - colAt < 500 ? colN : 0, window.__fxAtkData?.count(C.me()) || 0);
    colTopCss = n && colStep ? (colBottom - n * colStep) / s : y;
}
// who is attacking you right now (land attacks, summed per attacker)
setInterval(() => {
    try {
        if (!inc.isConnected) document.body.appendChild(inc);
        const d = window.__fxAtkData, me = C.me();
        if (colBottom == null || !d || !C.alive(me)) { inc.style.display = "none"; return; }
        const sum = new Map(), myBal = C.balances()[me] || 1;
        for (const p of C.alivePlayers()) {
            if (p === me) continue;
            const n = d.count(p);
            for (let i = 0; i < n; i++) if (d.target(p, i) === me) sum.set(p, (sum.get(p) || 0) + d.troops(p, i));
        }
        if (!sum.size) { inc.style.display = "none"; return; }
        const rows = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 5);
        inc.innerHTML = rows.map(([p, t]) => {
            const r = t / myBal, cls = r >= 0.5 ? "hi" : r >= 0.2 ? "mid" : "";
            const name = C.nameOf(p).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
            return `<div class="r"><span class="ic">⚔</span><span class="dot" style="background:${colorOf(p)}"></span><span class="nm">${name}</span><span class="v ${cls}">${C.fmt(t)}</span></div>`;
        }).join("");
        const z = window.__crimsonZoom?.() || 1;
        inc.style.bottom = ((innerHeight - colTopCss + 4) / z).toFixed(1) + "px";
        inc.style.display = "flex";
    } catch (e) { console.error("[crimson incoming]", e); }
}, 250);
const payI = bar.querySelector(".pay i");
const fill = bar.querySelector(".fill"), trEl = bar.querySelector(".tr"), pcEl = bar.querySelector(".pc");
let lastKey = "";
function frame() {
    requestAnimationFrame(frame);
    if (!bar.isConnected) document.body.appendChild(bar);
    const on = prefs.enabled && prefs.uiBar && C.inGame() && !C.isReplay() && !C.isSpawnPhase() && C.alive(C.me()) && !!window.__fxHooks?.includes("hideBar") && !!kf()?.getAbsolute;
    window.__fxHideBar = on;
    bar.style.display = on ? "flex" : "none";
    layout(on);
    if (!on) return;
    // payout cue: line fills toward the next land payout (every 100 ticks); bar glows gold just after it = best moment to launch
    const ph = C.tick() % 100, payday = ph < 14;
    payI.style.width = (payday ? 100 : ph) + "%";
    if (bar.classList.contains("payday") !== payday) bar.classList.toggle("payday", payday);
    const pct = kf().getAbsolute(), bal = C.balances()[C.me()] || 0;
    const key = pct + ":" + Math.floor(bal * pct);
    if (key === lastKey) return;
    lastKey = key;
    fill.style.width = (100 * pct).toFixed(1) + "%";
    trEl.textContent = Math.floor(bal * pct).toLocaleString();
    pcEl.textContent = (pct < 0.1 ? (100 * pct).toFixed(1) : Math.round(100 * pct)) + "%";
}
requestAnimationFrame(frame);
