// Crimson emoji bar: your 9 quick emojis in two rows directly under the leaderboard (one click = send).
import * as C from "./core.js";
import { getUIGap } from "../gameInterface.js";

window.__fxLbScale = 0.78;   // smaller leaderboard

const bar = document.createElement("div");
bar.id = "pc-emojibar";
const style = document.createElement("style");
style.textContent = `
#pc-emojibar { position: fixed; z-index: 3; display: none; box-sizing: border-box; padding: 5px; gap: 4px;
  grid-template-columns: repeat(5, 1fr); background: rgba(20,8,14,.82); border: 1px solid rgba(179,18,46,.5); border-radius: 10px;
  box-shadow: 0 4px 14px rgba(0,0,0,.45); }
#pc-emojibar button { all: unset; cursor: pointer; display: flex; align-items: center; justify-content: center; aspect-ratio: 1;
  border-radius: 8px; font-size: 20px; line-height: 1; transition: background .12s, transform .12s; }
#pc-emojibar button:hover { background: rgba(179,18,46,.35); transform: scale(1.08); }
#pc-emojibar img { width: 80%; height: 80%; object-fit: contain; }
#pc-emojibar button.edit { font: 600 10.5px Lexend, sans-serif; color: #f28a9a; border: 1px dashed rgba(224,71,95,.55); }
#pc-emojibar button.edit:hover { color: #fff; }
`;
const ICON_BASE = 1011;
const tiles = {};
function glyph(code) {
    const q = window.__fx?.quickEmojis || {};
    const base = q.emojiBaseCode ?? 676;
    if (code < base) return { text: String.fromCodePoint(0x1f1e6 + Math.floor(code / 26), 0x1f1e6 + (code % 26)) };
    if (code < ICON_BASE) return { text: (q.emojiList || [])[code - base] || "?" };
    if (!tiles[code]) {
        const cv = window[dictionary.emojiHolder]?.[dictionary.emojiPicker]?.[dictionary.emojiTiles]?.[code - ICON_BASE];
        if (cv) tiles[code] = cv.toDataURL();
    }
    return { img: tiles[code] };
}

let lastKey = "";
function render(codes) {
    const key = codes.join(",");
    if (key === lastKey) return;
    lastKey = key;
    bar.innerHTML = "";
    for (const code of codes) {
        const b = document.createElement("button");
        const g = glyph(code);
        if (g.img) b.append(Object.assign(document.createElement("img"), { src: g.img, alt: "" }));
        else b.textContent = g.text;
        b.onclick = e => { e.stopPropagation(); window.__fxSendEmoji?.(code); };
        bar.appendChild(b);
    }
    const edit = Object.assign(document.createElement("button"), { className: "edit", title: "Edit quick emojis", textContent: "Edit" });
    edit.onclick = e => { e.stopPropagation(); openEmojiSettings(); };
    bar.appendChild(edit);
}

// Settings → Controls, scrolled to the quick emoji picker
function openEmojiSettings() {
    window.__fx?.WindowManager?.openWindow("settings");
    setTimeout(() => {
        [...document.querySelectorAll(".pc-tabs button")].find(b => b.textContent === "Controls")?.click();
        const lbl = [...document.querySelectorAll(".pc-settings label")].find(l => /quick emojis/i.test(l.textContent));
        if (lbl) {
            const cb = lbl.querySelector("input[type=checkbox]");
            if (cb && !cb.checked) cb.click();
            setTimeout(() => lbl.scrollIntoView({ block: "center", behavior: "smooth" }), 50);
        }
    }, 120);
}

setInterval(() => {
    try {
        if (!style.isConnected) document.head.appendChild(style);
        if (!bar.isConnected) document.body.appendChild(bar);
        const show = window.__fx?.plus?.prefs?.uiEmojiBar !== false && C.inGame() && !C.isReplay() && window.__fxSendEmoji && window.__fxQuickEmojis && window.__fxLbW && C.alive(C.me());
        if (!show) { bar.style.display = "none"; return; }
        const s = window.__fx?.hoveringTooltip?.canvasPixelScale || window.devicePixelRatio || 1;
        const gap = getUIGap();
        let codes = (window.__fx.settings?.customQuickEmojisEnabled && window.__fx.settings.customQuickEmojis?.length)
            ? window.__fx.settings.customQuickEmojis.map(e => Number(e?.code ?? e?.sL ?? e)).filter(n => Number.isFinite(n)) : [];
        if (codes.length < 3) codes = (window.__fxQuickEmojis() || []).map(Number).filter(n => Number.isFinite(n));
        codes = codes.slice(0, 9);
        render(codes);
        const lb = document.getElementById("pc-lb");
        if (lb && lb.style.display !== "none") {
            const r = lb.getBoundingClientRect();
            const z = window.__crimsonZoom?.() || 1;
            Object.assign(bar.style, { display: "grid", left: r.left / z + "px", top: (r.bottom + 8) / z + "px", width: r.width / z + "px" });
        } else Object.assign(bar.style, { display: "grid", left: gap / s + "px", top: (gap + (window.__fxLbH || window.__fxLbW * 1.105) + gap * 0.6) / s + "px", width: window.__fxLbW / s + "px" });
    } catch (e) { console.error("[crimson emojibar]", e); }
}, 300);

// emoji picker when you click your own land: half-size emojis, 2 rows of 10 (9 quick + 10 more + "more" button)
window.__fxEmojiScale = 0.5;
window.__fxEmojiExtra = 10;
