// Crimson attack-% bar: drag, click − / +, or scroll. Same % the game and your keys use.
import * as C from "./core.js";
import { prefs } from "./prefs.js";

const css = `
#pc-abar { position: fixed; left: 50%; top: 0; transform: translateX(-50%); z-index: 6; display: none; align-items: center; gap: 6px;
  width: min(368px, 56vw); padding: 5px 7px; border-radius: 0 0 11px 11px; border-top: none !important; font-family: Lexend, "Trebuchet MS", sans-serif; user-select: none;
  background: linear-gradient(180deg, rgba(40,12,20,.9), rgba(18,6,11,.93)); border: 1px solid rgba(224,71,95,.45); box-shadow: 0 8px 26px rgba(0,0,0,.5); }
#pc-abar button { all: unset; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; border-radius: 7px; cursor: pointer;
  font: 700 15px Lexend, sans-serif; color: #fff; background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.12); }
#pc-abar button:hover { background: rgba(179,18,46,.5); }
#pc-abar .track { position: relative; flex: 1; height: 24px; border-radius: 7px; background: rgba(255,255,255,.07); overflow: hidden; cursor: ew-resize; }
#pc-abar .fill { position: absolute; inset: 0 auto 0 0; background: linear-gradient(90deg, #8E0E24, #E0475F 70%, #ffd35c); }
#pc-abar .lbl { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 6px; font-size: 11.5px; font-weight: 600; color: #fff;
  text-shadow: 0 1px 3px rgba(0,0,0,.8); font-variant-numeric: tabular-nums; }
#pc-abar .lbl small { font-weight: 500; opacity: .85; }
`;
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));
const bar = Object.assign(document.createElement("div"), { id: "pc-abar" });
bar.innerHTML = `<button class="dn" title="Less">−</button><div class="track"><div class="fill"></div><div class="lbl"><span class="tr"></span><small class="pc"></small></div></div><button class="up" title="More">+</button>`;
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

// stack at the top: attack bar, then the troops panel, then the game's attack boxes
let lastLay = "";
function layout(on) {
    const z = window.__crimsonZoom?.() || 1, top = document.getElementById("pc-top");
    let y = on ? bar.getBoundingClientRect().bottom + 6 : 10;
    if (top) { const want = (y / z).toFixed(1) + "px"; if (top.style.top !== want) top.style.top = want; }
    if (top && top.style.display !== "none" && top.offsetHeight) y = top.getBoundingClientRect().bottom + 6;
    const s = window.__fx?.hoveringTooltip?.canvasPixelScale || window.devicePixelRatio || 1;
    const atk = C.inGame() && (on || (top && top.style.display !== "none")) ? Math.round(y * s) : null;
    const k = String(atk);
    if (k !== lastLay) { lastLay = k; window.__fxAtkY = atk; }
}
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
    const pct = kf().getAbsolute(), bal = C.balances()[C.me()] || 0;
    const key = pct + ":" + Math.floor(bal * pct);
    if (key === lastKey) return;
    lastKey = key;
    fill.style.width = (100 * pct).toFixed(1) + "%";
    trEl.textContent = Math.floor(bal * pct).toLocaleString();
    pcEl.textContent = (pct < 0.1 ? (100 * pct).toFixed(1) : Math.round(100 * pct)) + "%";
}
requestAnimationFrame(frame);
