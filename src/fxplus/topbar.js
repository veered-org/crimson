// Crimson top bar: your troops, last payout, a 10-tick payout ring and your fill toward the interest cap.
import * as C from "./core.js";
import { prefs } from "./prefs.js";

const css = `
#pc-top { position: fixed; top: 10px; left: 50%; transform: translateX(-50%); z-index: 4; display: none; align-items: center; gap: 12px;
  padding: 7px 16px 9px 10px; border-radius: 16px; font-family: Lexend, "Trebuchet MS", sans-serif; color: #fff; pointer-events: none;
  background: linear-gradient(180deg, rgba(40,12,20,.9), rgba(18,6,11,.92)); border: 1px solid rgba(224,71,95,.45);
  box-shadow: 0 8px 26px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.07); }
#pc-top svg { width: 40px; height: 40px; flex: 0 0 40px; }
#pc-top .seg { fill: none; stroke: rgba(255,255,255,.12); stroke-width: 5; }
#pc-top .seg.on { stroke: #E0475F; }
#pc-top .seg.pay { stroke: #ffd35c; }
#pc-top .tn { font: 700 13px Lexend, sans-serif; fill: #fff; }
#pc-top .main { display: flex; flex-direction: column; align-items: center; min-width: 120px; }
#pc-top .troops { font-size: 26px; font-weight: 700; letter-spacing: .02em; line-height: 1.05; font-variant-numeric: tabular-nums; }
#pc-top .troops.cap { color: #ffd35c; }
#pc-top .bar { width: 100%; height: 4px; border-radius: 3px; background: rgba(255,255,255,.12); margin-top: 4px; overflow: hidden; }
#pc-top .bar > div { height: 100%; background: linear-gradient(90deg, #8E0E24, #E0475F 70%, #ffd35c); transition: width .25s; }
#pc-top .gain { font-size: 14px; font-weight: 600; color: #8dffb6; padding: 3px 9px; border-radius: 999px; background: rgba(40,160,90,.18);
  border: 1px solid rgba(80,220,130,.35); font-variant-numeric: tabular-nums; }
#pc-top .gain.flash { animation: pcGain .5s ease-out; }
@keyframes pcGain { from { transform: scale(1.18); background: rgba(80,220,130,.45); } to { transform: none; } }
`;
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));
const el = document.createElement("div");
el.id = "pc-top";
const segs = Array.from({ length: 10 }, (_, i) => {
    const a0 = (i / 10) * 2 * Math.PI - Math.PI / 2 + 0.06, a1 = ((i + 1) / 10) * 2 * Math.PI - Math.PI / 2 - 0.06, r = 16;
    const p = (a) => `${20 + r * Math.cos(a)} ${20 + r * Math.sin(a)}`;
    return `<path class="seg" d="M ${p(a0)} A ${r} ${r} 0 0 1 ${p(a1)}"/>`;
}).join("");
el.innerHTML = `<svg viewBox="0 0 40 40">${segs}<text class="tn" x="20" y="24.5" text-anchor="middle"></text></svg>
<div class="main"><div class="troops"></div><div class="bar"><div></div></div></div><div class="gain"></div>`;
const segEls = () => el.querySelectorAll(".seg");
let lastGain = null;

// troops + tick counter now live in the top-right panel (hud.js); this loop just keeps them live every frame
let lastKey = "";
function frame() {
    requestAnimationFrame(frame);
    const on = prefs.enabled && C.inGame() && !C.isSpawnPhase() && C.alive(C.me()) && window.__fxHooks?.includes("hideBalance");
    window.__fxHideBalance = !!window.__fxHideStats && !!window.__fxHooks?.includes("hideBalance");
    el.style.display = "none";
    if (!on) return;
    const tr = document.getElementById("fxp-troops");
    if (!tr) return;
    const me = C.me(), bal = C.balances()[me], soft = C.softCap(me);
    // land income is paid every 100 ticks (~5.6 s); count it down in 10 steps like the old FX bars
    const phase = Math.floor((C.tick() % 100) / 10);
    const key = Math.round(bal) + ":" + phase + ":" + (bal >= soft) + ":" + Math.round(1000 * bal / Math.max(1, soft));
    if (key === lastKey) return;
    lastKey = key;
    tr.textContent = Math.round(bal).toLocaleString();
    tr.classList.toggle("cap", bal >= soft);
    document.getElementById("fxp-tfill").style.width = Math.min(100, 100 * bal / Math.max(1, soft)).toFixed(1) + "%";
    document.getElementById("fxp-tick").textContent = phase === 9 ? "now" : String(9 - phase);
    const ticks = document.getElementById("fxp-ticks");
    ticks.classList.toggle("pay", phase === 9);
    [...ticks.children].forEach((t, i) => t.classList.toggle("on", i <= phase));
}
requestAnimationFrame(frame);
