// Crimson emoji bar: your 19 most-used emojis (learned from what you send) in two tight rows under the leaderboard (one click = send).
import * as C from "./core.js";
import { getUIGap } from "../gameInterface.js";
import { countryCode } from "./controls.js";

window.__fxLbScale = 0.78;   // smaller leaderboard

const bar = document.createElement("div");
bar.id = "pc-emojibar";
const style = document.createElement("style");
style.textContent = `
#pc-emojibar { position: fixed; z-index: 3; display: none; box-sizing: border-box; padding: 3px; gap: 1px;
  grid-template-columns: repeat(10, 1fr); background: rgba(20,8,14,.82); border: 1px solid rgba(179,18,46,.5); border-radius: 10px;
  box-shadow: 0 4px 14px rgba(0,0,0,.45); }
#pc-emojibar button { all: unset; cursor: pointer; display: flex; align-items: center; justify-content: center; aspect-ratio: 1;
  border-radius: 5px; font-size: 15px; line-height: 1; transition: background .12s, transform .12s; }
#pc-emojibar button:hover { background: rgba(179,18,46,.35); transform: scale(1.08); }
#pc-emojibar img { width: 86%; height: 86%; object-fit: contain; }
#pc-emojibar button.edit { font: 600 11px Lexend, sans-serif; color: #f28a9a; border: 1px dashed rgba(224,71,95,.55); }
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

// learned list: every emoji you send (bar or picker) scores +30, everything else slowly fades
const N = 19, KEY = "crimson_emoji_scores";
let scores = {};
try { scores = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { scores = {}; }
const save = () => localStorage.setItem(KEY, JSON.stringify(scores));
function use(code) {
    code = Number(code);
    if (!Number.isFinite(code) || code === 1024) return;
    for (const k in scores) { scores[k] *= 0.97; if (scores[k] < 0.5) delete scores[k]; }
    scores[code] = Math.min(999, (scores[code] || 0) + 30);
    save();
}
let seededFrom = localStorage.getItem(KEY + "_seed") || "";
function seed() {
    const q = window.__fx?.quickEmojis || {};
    const s = window.__fx?.settings;
    const custom = s?.customQuickEmojisEnabled && s.customQuickEmojis?.length
        ? s.customQuickEmojis.map(e => Number(e?.code ?? e?.sL ?? e)).filter(n => Number.isFinite(n)) : [];
    const key = custom.join(",");
    // first run, or you saved a new set in Settings: put those at the top
    if (custom.length && key !== seededFrom) {
        const top = Math.max(0, ...Object.values(scores));
        custom.forEach((c, i) => { scores[c] = Math.max(scores[c] || 0, top + 9 - i); });
        seededFrom = key; localStorage.setItem(KEY + "_seed", key); save();
    }
    if (Object.keys(scores).length < 9) {
        const base = (window.__fxQuickEmojis?.() || []).map(Number).filter(n => Number.isFinite(n));
        base.forEach((c, i) => { if (!(c in scores)) scores[c] = 9 - i; });
        if (Object.keys(scores).length) save();
    }
    const list = Object.keys(scores).map(Number).sort((a, b) => scores[b] - scores[a]);
    const base = q.emojiBaseCode ?? 676;
    for (let i = 0; list.length < N && i < (q.emojiList?.length || 0); i++) if (!list.includes(base + i)) list.push(base + i);
    // your location's flag always comes first
    const cc = countryCode(), flag = (cc.charCodeAt(0) - 65) * 26 + (cc.charCodeAt(1) - 65);
    return [flag, ...list.filter(c => c !== flag)].slice(0, N);
}
window.__fxEmojiFirst = () => { try { return seed(); } catch { return null; } };
window.__fxEmojiUsed = use;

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
        b.onclick = e => { e.stopPropagation(); window.__fxSendEmoji?.(code); use(code); };
        bar.appendChild(b);
    }
    const edit = Object.assign(document.createElement("button"), { className: "edit", title: "Pin emojis to the top", textContent: "✎" });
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
            if (cb && !cb.checked) cb.click();   // the chosen 9 get pinned near the top of the learned list (see seed)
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
        render(seed());
        const lb = document.getElementById("pc-lb");
        if (lb && lb.style.display !== "none") {
            const r = lb.getBoundingClientRect();
            const z = window.__crimsonZoom?.() || 1;
            Object.assign(bar.style, { display: "grid", left: r.left / z + "px", top: (r.bottom + 8) / z + "px", width: r.width / z + "px" });
        } else Object.assign(bar.style, { display: "grid", left: gap / s + "px", top: (gap + (window.__fxLbH || window.__fxLbW * 1.105) + gap * 0.6) / s + "px", width: window.__fxLbW / s + "px" });
    } catch (e) { console.error("[crimson emojibar]", e); }
}, 300);

// emoji picker when you click your own land: half-size emojis, 2 rows of 10 (your 19 learned + "more" button)
window.__fxEmojiScale = 0.5;
window.__fxEmojiExtra = 10;
