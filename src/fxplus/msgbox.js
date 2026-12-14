// Crimson message box: the game's in-game messages, shortened, in a small box under the panel (right side).
import * as C from "./core.js";
import { prefs } from "./prefs.js";

const css = `
#pc-msgs { position: fixed; right: 10px; width: 154px; z-index: 19; display: none; flex-direction: column; gap: 3px;
  font: 10.5px/1.3 Lexend, "Trebuchet MS", sans-serif; pointer-events: none; }
#pc-msgs .m { padding: 3px 6px; border-radius: 8px; background: rgba(18,6,11,.82); border: 1px solid rgba(179,18,46,.3); color: #f3e6e8;
  overflow-wrap: anywhere; transition: opacity .35s; }
#pc-msgs .m.in { animation: pcMsgIn .3s ease-out; }
#pc-msgs .m.out { opacity: 0; }
#pc-msgs .m.hover { background: rgba(36,10,18,.92); border-color: rgba(224,71,95,.55); }
@keyframes pcMsgIn { from { opacity: 0; } to { opacity: 1; } }
`;
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));
const box = Object.assign(document.createElement("div"), { id: "pc-msgs" });

const big = s => s.replace(/\b\d{1,3}(?:[ ,\u202f\u00a0]\d{3})+\b/g, m => C.fmt(+m.replace(/\D/g, "")));
function shorten(t) {
    t = String(t || "").replace(/\s+/g, " ").trim();
    t = t.replace(/\s*Index: \d+/i, "").replace(/\s*Coordinates: \([^)]*\)/i, "");
    t = t.replace(/^Player: (.+?) Strength: (.+?) Territory: (.+?)(?: Team:? ?(.*?))?(?: Bot Difficulty:? ?(.+))?$/i,
        (m, n, st, te, tm, d) => [n, st + " troops", te + " px", tm && tm.trim() ? "team " + tm.trim() : "", d ? "bot (" + d.toLowerCase() + ")" : ""].filter(Boolean).join(" · "));
    t = t.replace(/^Dimension: /i, "Map size ").replace(/^Overall Pixels: /i, "Pixels ").replace(/^Neutral Land: /i, "Empty land ")
        .replace(/^Land: /i, "Land ").replace(/^Water: /i, "Water ").replace(/^Map: /i, "")
        .replace(/^Choose your start position!?/i, "Pick a start spot")
        .replace(/^You conquered (.+?)\.?\s*(🔥)?$/i, "Conquered $1 🔥").replace(/^You were conquered by (.+?)\.?$/i, "Conquered by $1");
    return big(t);
}

// Crimson keeps its own feed: the game expires messages faster the more there are (they flash by),
// so each line stays at least HOLD ms, at most MAX lines, newest at the bottom; changes update in place.
const HOLD = 4500, MAX = 7;
const feed = new Map();           // key -> { k, t, c, first, last, el }
let hoverEl = null, lastTop = -1, emptySince = 0;
const keyOf = t => t.replace(/\d[\d.,kKmMbB   ]*/g, "#");
// the game's own field names for a message's text and colour (found at build time; they change with every update)
const F = () => window.__fxMsgF || {};
const isHover = m => m.id === 50 || /^(Player: |Outside$|Water$|Mountains?(: |$)|Neutral Land(: |$)|Contest$)/.test(String(m[F().text] || "").trim());
const colorOk = c => c && !/^#?0{3,6}$|rgb\(0, ?0, ?0\)/.test(c) ? c : "";

setInterval(() => {
    try {
        if (!box.isConnected) document.body.appendChild(box);
        const list = window.__fxMsgList;
        const on = prefs.enabled && prefs.uiMsgs && C.state() !== 0 && !!window.__fxHooks?.includes("messages") && Array.isArray(list);
        window.__fxHideMsgs = on;
        if (!on) { box.style.display = "none"; feed.clear(); box.replaceChildren(); hoverEl = null; return; }
        const hud = document.getElementById("fxp-hud");
        const top = hud && hud.style.display !== "none" ? hud.getBoundingClientRect().bottom + 8 : 10;
        const z = window.__crimsonZoom?.() || 1;
        if (Math.abs(top - lastTop) > 6) {          // don't jiggle with every 1-px change of the panel
            lastTop = top;
            box.style.top = top / z + "px";
            box.style.maxHeight = (innerHeight - top - 10) / z + "px";
        }
        const now = Date.now();
        let hoverText = "", hoverColor = "";
        for (const m of list) {
            const t = shorten(m[F().text]);
            if (!t) continue;
            if (isHover(m)) { if (!hoverText) { hoverText = t; hoverColor = colorOk(m[F().color]); } continue; }
            const k = keyOf(t);
            const e = feed.get(k);
            if (e) { e.t = t; e.c = colorOk(m[F().color]); e.last = now; }
            else feed.set(k, { k, t, c: colorOk(m[F().color]), first: now, last: now, el: null });
        }
        // drop lines that are gone from the game and have had their time; keep at most MAX (oldest go first)
        const live = [...feed.values()].sort((a, b) => a.first - b.first);
        for (const e of live) if (now - e.last > 300 && now - e.first > HOLD) { e.gone = true; }
        let shown = live.filter(e => !e.gone);
        while (shown.length > MAX) shown.shift().gone = true;
        for (const e of live) if (e.gone) {
            feed.delete(e.k);
            if (e.el) { const el = e.el; el.classList.add("out"); setTimeout(() => el.remove(), 350); }
        }
        // hover / inspect line: one fixed box on top, text swaps in place
        if (hoverText) {
            if (!hoverEl) { hoverEl = Object.assign(document.createElement("div"), { className: "m hover" }); box.prepend(hoverEl); }
            if (hoverEl.textContent !== hoverText) hoverEl.textContent = hoverText;
            hoverEl.style.color = hoverColor;
        } else if (hoverEl) { hoverEl.remove(); hoverEl = null; }
        for (const e of shown) {
            if (!e.el) { e.el = Object.assign(document.createElement("div"), { className: "m in" }); box.appendChild(e.el); }
            if (e.el.textContent !== e.t) e.el.textContent = e.t;
            if (e.el.style.color !== e.c) e.el.style.color = e.c;
        }
        const any = shown.length || hoverText;
        if (any) { emptySince = 0; box.style.display = "flex"; }
        else { if (!emptySince) emptySince = now; if (now - emptySince > 700) box.style.display = "none"; }
    } catch (e) { console.error("[crimson msgs]", e); }
}, 120);
