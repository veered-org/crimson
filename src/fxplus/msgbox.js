// Crimson message box: the game's in-game messages, shortened, in a small box under the panel (right side).
import * as C from "./core.js";
import { prefs } from "./prefs.js";

const css = `
#pc-msgs { position: fixed; right: 10px; width: 220px; z-index: 19; display: none; flex-direction: column; gap: 3px;
  font: 11.5px/1.3 Lexend, "Trebuchet MS", sans-serif; pointer-events: none; }
#pc-msgs .m { padding: 4px 8px; border-radius: 8px; background: rgba(18,6,11,.82); border: 1px solid rgba(179,18,46,.3); color: #f3e6e8;
  overflow-wrap: anywhere; animation: pcMsgIn .25s ease-out; }
#pc-msgs .m.hover { background: rgba(36,10,18,.92); border-color: rgba(224,71,95,.55); }
@keyframes pcMsgIn { from { opacity: 0; transform: translateX(8px); } to { opacity: 1; transform: none; } }
`;
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));
const box = Object.assign(document.createElement("div"), { id: "pc-msgs" });

const big = s => s.replace(/\b\d{1,3}(?:[ ,\u202f\u00a0]\d{3})+\b/g, m => C.fmt(+m.replace(/\D/g, "")));
function shorten(t) {
    t = String(t || "").replace(/\s+/g, " ").trim();
    t = t.replace(/\s*Index: \d+/i, "").replace(/\s*Coordinates: \([^)]*\)/i, "");
    t = t.replace(/^Player: (.+?) Strength: (\S+(?: \S+)*?) Territory: (\S+(?: \S+)*?)( Bot Difficulty: (.+))?$/i,
        (m, n, st, te, b, d) => `${n} · ${st} troops · ${te} px${d ? " · bot (" + d.toLowerCase() + ")" : ""}`);
    t = t.replace(/^Dimension: /i, "Map size ").replace(/^Overall Pixels: /i, "Pixels ").replace(/^Neutral Land: /i, "Empty land ")
        .replace(/^Land: /i, "Land ").replace(/^Water: /i, "Water ").replace(/^Map: /i, "")
        .replace(/^Choose your start position!?/i, "Pick a start spot")
        .replace(/^You conquered (.+?)\.?\s*(🔥)?$/i, "Conquered $1 🔥").replace(/^You were conquered by (.+?)\.?$/i, "Conquered by $1");
    return big(t);
}

let last = "";
setInterval(() => {
    try {
        if (!box.isConnected) document.body.appendChild(box);
        const list = window.__fxMsgList;
        const on = prefs.enabled && prefs.uiMsgs && C.state() !== 0 && !!window.__fxHooks?.includes("messages") && Array.isArray(list);
        window.__fxHideMsgs = on;
        if (!on) { box.style.display = "none"; return; }
        const hud = document.getElementById("fxp-hud");
        const top = hud && hud.style.display !== "none" ? hud.getBoundingClientRect().bottom + 8 : 10;
        const z = window.__crimsonZoom?.() || 1;
        box.style.top = top / z + "px";
        box.style.maxHeight = (innerHeight - top - 10) / z + "px";
        box.style.display = list.length ? "flex" : "none";
        const items = list.slice(0, 12).map(m => ({ t: shorten(m.pb), c: m.aAg, hover: m.id === 50 || /^Player: /.test(m.pb || "") }));
        const key = items.map(i => i.t + i.c).join("|");
        if (key === last) return;
        last = key;
        box.innerHTML = "";
        for (const i of items) {
            const d = Object.assign(document.createElement("div"), { className: "m" + (i.hover ? " hover" : ""), textContent: i.t });
            if (i.c && !/^#?0{3,6}$|rgb\(0, ?0, ?0\)/.test(i.c)) d.style.color = i.c;
            box.appendChild(d);
        }
    } catch (e) { console.error("[crimson msgs]", e); }
}, 120);
