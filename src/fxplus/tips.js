// Crimson: one-time tips on your first game.
import * as C from "./core.js";
import { prefs } from "./prefs.js";
const KEY = "crimson_tips_v1";
const css = `
#pc-tips { position: fixed; left: 50%; bottom: 70px; transform: translateX(-50%); z-index: 30; display: none; max-width: min(520px, 90vw);
  padding: 12px 16px 12px 18px; border-radius: 14px; font: 13px/1.5 Lexend, "Trebuchet MS", sans-serif; color: #f3e6e8;
  background: linear-gradient(180deg, rgba(40,12,20,.95), rgba(18,6,11,.96)); border: 1px solid rgba(224,71,95,.55); box-shadow: 0 10px 30px rgba(0,0,0,.55); }
#pc-tips b { color: #E0475F; }
#pc-tips kbd { font: 700 11px Lexend, sans-serif; padding: 1px 6px; border-radius: 5px; background: #2a0c15; border: 1px solid rgba(224,71,95,.6); color: #fff; }
#pc-tips button { all: unset; float: right; margin: -4px -6px 0 10px; cursor: pointer; color: #c9b3b8; font-size: 18px; }
`;
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));
const box = Object.assign(document.createElement("div"), { id: "pc-tips" });
let shown = false;
setInterval(() => {
    if (shown || localStorage.getItem(KEY) || !prefs.enabled || !C.inGame() || C.isSpawnPhase() || !C.alive(C.me())) return;
    shown = true;
    const k = x => `<kbd>${(x || "").toUpperCase()}</kbd>`;
    box.innerHTML = `<button title="Close">×</button><b>Crimson tips</b><br>`
        + `${k(prefs.expandKey)} expand into empty land, or attack the gold-outlined best target (or boat to a weak bot) when there is none · hold ${k("v")} strength view<br>`
        + `Click a leaderboard name to find that player · ${k("?")} all your keys`;
    if (!box.isConnected) document.body.appendChild(box);
    box.style.display = "block";
    const close = () => { box.style.display = "none"; localStorage.setItem(KEY, "1"); };
    box.querySelector("button").onclick = close;
    setTimeout(close, 20000);
}, 1000);
