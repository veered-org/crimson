// Crimson keys card: press ? to see your keys (and again or Esc to close).
import * as C from "./core.js";
import { prefs } from "./prefs.js";

const css = `
#pc-keys-help { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 40; display: none; min-width: 300px; padding: 16px 20px;
  font: 13px Lexend, "Trebuchet MS", sans-serif; color: #f3e6e8; border-radius: 16px;
  background: linear-gradient(180deg, rgba(40,12,20,.96), rgba(18,6,11,.97)); border: 1px solid rgba(224,71,95,.5); box-shadow: 0 20px 60px rgba(0,0,0,.6); }
#pc-keys-help h3 { margin: 0 0 10px; font-size: 14px; color: #E0475F; letter-spacing: .06em; text-transform: uppercase; }
#pc-keys-help .g { display: grid; grid-template-columns: auto 1fr; gap: 6px 14px; align-items: center; }
#pc-keys-help kbd { min-width: 22px; text-align: center; font: 700 12px Lexend, sans-serif; padding: 3px 7px; border-radius: 6px; color: #fff;
  background: linear-gradient(180deg, #3a1420, #1c0910); border: 1px solid rgba(224,71,95,.6); box-shadow: 0 2px 0 #0a0306; }
`;
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));
const card = Object.assign(document.createElement("div"), { id: "pc-keys-help" });

const pct = v => (Math.round(v * 1000) / 10) + "%";
function render() {
    const rows = [];
    for (const k of window.__fx?.settings?.attackPercentageKeybinds || []) {
        if (!k.key) continue;
        const what = k.type === "absolute" ? "Attack % to " + pct(k.value) : k.type === "add" ? (k.value >= 0 ? "Attack % +" : "Attack % −") + pct(Math.abs(k.value)).replace("%", "") + " pts" : "Attack % ×" + k.value;
        rows.push([k.key.toUpperCase(), what]);
    }
    if (prefs.expandKey) rows.push([prefs.expandKey.toUpperCase(), "Expand; no empty land → attack best target, or boat to a weak bot · in a fight with a player: adds troops, unless a weak bot or a much thinner player is next door"]);
    if (prefs.attackKey) rows.push([prefs.attackKey.toUpperCase(), "Attack the best target"]);
    rows.push(["Space", "Attack what is under your mouse (by boat if it is not next to you) · mouse on your own land or water: best target next to you"]);
    rows.push(["R", "Small (0.1%) boats to nearby empty islands, one every 1–6 s · R again stops"]);
    rows.push(["V", "Hold: strength view (red weak → green strong)"]);
    rows.push(["T", "Enemy under your mouse: send 🎯 \"attack them\" to every human around them (not to them) · also Alt+click"]);
    rows.push(["?", "Show / hide this card"]);
    card.innerHTML = `<h3>Your keys</h3><div class="g">${rows.map(([k, w]) => `<kbd>${k}</kbd><span>${w}</span>`).join("")}</div>`;
}
function toggle(open) {
    if (!card.isConnected) document.body.appendChild(card);
    if (open) render();
    card.style.display = open ? "block" : "none";
}
window.__crimsonKeys = () => toggle(card.style.display !== "block");
card.addEventListener("click", () => toggle(false));
document.addEventListener("keydown", e => {
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (window.__crimsonKeyListening) return;
    if (e.key === "?" || (e.key === "Escape" && card.style.display === "block")) {
        if (!card.isConnected) document.body.appendChild(card);
        const open = e.key === "?" && card.style.display !== "block";
        if (open) render();
        card.style.display = open ? "block" : "none";
        e.preventDefault(); e.stopPropagation();
    }
}, true);
