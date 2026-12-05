// Crimson message box: the game's in-game messages, shortened, in a small box under the panel (right side).
import * as C from "./core.js";
import { prefs } from "./prefs.js";

const css = `
#pc-msgs { position: fixed; right: 10px; width: 220px; z-index: 19; display: none; flex-direction: column; gap: 3px;
  font: 11.5px/1.3 Lexend, "Trebuchet MS", sans-serif; pointer-events: none; }
#pc-msgs .m { padding: 4px 8px; border-radius: 8px; background: rgba(18,6,11,.82); border: 1px solid rgba(179,18,46,.3); color: #f3e6e8;
  overflow-wrap: anywhere; }
#pc-msgs .m.new { animation: pcMsgIn .25s ease-out; }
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

let last = "", emptySince = 0;
const nodes = new Map();          // key -> element now in the box
const seen = new Map();           // text -> last time shown (re-posted messages don't animate again)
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
        const now = Date.now();
        // brief gaps while the game re-posts a message must not blink the box
        if (!list.length) { if (!emptySince) emptySince = now; if (now - emptySince > 700) box.style.display = "none"; return; }
        emptySince = 0;
        box.style.display = "flex";
        const items = [], keys = new Set();
        for (const m of list.slice(0, 12)) {
            const hover = m.id === 50 || /^(Player: |Outside$|Water$|Mountains$|Neutral Land$|Contest$)/.test(String(m.pb || "").trim());
            const t = shorten(m.pb);
            // hover info and counters ("3 players left the game") update in place instead of popping in again
            const k = hover ? "\u0000hover" : t.replace(/\d[\d.,kKmMbB\u202f\u00a0 ]*/g, "#");
            if (!t || keys.has(k)) continue;              // skip duplicates
            keys.add(k);
            items.push({ k, t, c: m.aAg, hover });
        }
        const key = items.map(i => i.k + i.t + i.c).join("|");
        if (key === last) return;
        last = key;
        for (const [k, el] of nodes) if (!keys.has(k)) { el.remove(); nodes.delete(k); }
        items.forEach((i, idx) => {
            let d = nodes.get(i.k);
            if (!d) {
                d = document.createElement("div");
                const fresh = i.hover ? false : now - (seen.get(i.k) || 0) > 10000;
                d.className = "m" + (i.hover ? " hover" : "") + (fresh ? " new" : "");
                nodes.set(i.k, d);
            }
            if (d.textContent !== i.t) d.textContent = i.t;
            d.style.color = i.c && !/^#?0{3,6}$|rgb\(0, ?0, ?0\)/.test(i.c) ? i.c : "";
            if (box.children[idx] !== d) box.insertBefore(d, box.children[idx] || null);
            if (!i.hover) seen.set(i.k, now);
        });
        if (seen.size > 200) for (const [t, at] of seen) if (now - at > 60000) seen.delete(t);
    } catch (e) { console.error("[crimson msgs]", e); }
}, 120);
