// Where the mouse is on the map: which pixel, and who owns it.
import * as C from "./core.js";

const mouse = { x: -1, y: -1, onMap: false };
// onMap: the pointer is on the map itself, not on a panel, button or box drawn over it
const note = e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.onMap = e.target?.tagName === "CANVAS"; };
document.addEventListener("pointermove", note, true);
document.addEventListener("pointerdown", note, true);
document.documentElement.addEventListener("pointerleave", () => { mouse.onMap = false; });

/** map pixel index at a screen point, -1 when off the map */
export function pixelAt(cx, cy) {
    const v = C.view(), base = document.getElementById("canvasA");
    if (!v || !base) return -1;
    const r = base.getBoundingClientRect(), k = base.width / Math.max(1, r.width);
    const mx = Math.floor(((cx - r.left) * k + v.ox) / v.s), my = Math.floor(((cy - r.top) * k + v.oy) / v.s);
    return mx < 0 || my < 0 || mx >= v.w || my >= v.h ? -1 : my * v.w + mx;
}
/** the player who owns the land at a screen point, -1 when nobody does */
export function ownerAt(cx, cy) {
    const px = pixelAt(cx, cy), d = C.pixels();
    return px >= 0 && d && C.isOwned(d, px * 4) ? C.ownerOf(d, px * 4) : -1;
}
/** what the mouse points at: { px, p } (p = owner) or { px, empty: true }; null on water, off the map or over a panel */
export function underMouse() {
    const px = mouse.onMap ? pixelAt(mouse.x, mouse.y) : -1, d = C.pixels();
    if (px < 0 || !d) return null;
    if (C.isOwned(d, px * 4)) return { px, p: C.ownerOf(d, px * 4) };
    return C.isNeutral(d, px * 4) ? { px, empty: true } : null;
}
export { mouse };
