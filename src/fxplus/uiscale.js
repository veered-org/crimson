// Crimson UI size: panels scale with the screen; Settings can make them smaller or larger.
import { prefs } from "./prefs.js";
const ZOOMED = ["#fxp-hud", "#pc-lb", "#pc-msgs", "#pc-emojibar", "#pc-abar", "#pc-keys-help", "#pc-tips", "#fxp-report", "#pc-bt-tag"];
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: ZOOMED.join(",") + ",#pc-menu > *,div.fx-page > div > *,.window:not(.pc-settings) > *{zoom:var(--pc-zoom,1)}" }));
export function uiZoom() {
    const auto = Math.max(1.3, Math.min(2.4, Math.min(innerWidth / 1000, innerHeight / 560)));
    return +(auto * ({ small: 0.85, normal: 1, large: 1.2, xlarge: 1.4 }[prefs.uiSize] || 1)).toFixed(3);
}
// leaderboard, attack bar and the troops panel: twice the size of the other panels
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: "html.pc-big #pc-abar,html.pc-big #fxp-hud{zoom:calc(var(--pc-zoom,1) * 2)}html.pc-big #pc-lb{zoom:calc(var(--pc-zoom,1) * 1.3)}" }));
function apply() { document.documentElement.style.setProperty("--pc-zoom", String(uiZoom())); document.documentElement.classList.toggle("pc-big", prefs.bigPanels !== false); }
addEventListener("resize", apply);
setInterval(apply, 1000);
apply();
window.__crimsonZoom = uiZoom;
