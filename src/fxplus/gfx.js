// Crimson graphics: high-quality map image (upscaled + sharpened + fine grain) used for the
// menu background and the in-game terrain, smooth territory edges, terrain relief.
import { prefs } from "./prefs.js";

const MAX_PIXELS = 6e6;   // cap for the upscaled copy
let hq = null;             // { src, w, h, sig, canvas, building }
let lastCheck = 0;

function signature(img) {
    // cheap fingerprint: a handful of pixels from a tiny downscale (detects map changes / progressive loading)
    try {
        const c = signature.c ??= Object.assign(document.createElement("canvas"), { width: 8, height: 8 });
        const x = c.getContext("2d", { willReadFrequently: true });
        x.clearRect(0, 0, 8, 8);
        x.drawImage(img, 0, 0, 8, 8);
        const d = x.getImageData(0, 0, 8, 8).data;
        let h = 0;
        for (let i = 0; i < d.length; i += 3) h = (h * 31 + d[i]) | 0;
        return h + ":" + img.width + "x" + img.height;
    } catch { return img.width + "x" + img.height; }
}

function sharpen(x, W, H, r, amt, grain) {
    const id = x.getImageData(0, 0, W, H), d = id.data, src = new Uint8ClampedArray(d), row = W * 4, o = r * 4, orow = r * row;
    let seed = 1234567;
    for (let yy = r; yy < H - r; yy++) {
        for (let xx = r; xx < W - r; xx++) {
            const i = yy * row + xx * 4;
            let g = 0;
            if (grain) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; g = (((seed >> 16) & 15) - 7.5) * grain; }
            for (let k = 0; k < 3; k++) {
                const c0 = src[i + k];
                const blur = (src[i + k - o] + src[i + k + o] + src[i + k - orow] + src[i + k + orow]) * 0.25;
                d[i + k] = c0 + amt * (c0 - blur) + g;
            }
        }
    }
    x.putImageData(id, 0, 0);
}

// light from the north-west: brightness differences across a pixel act as slopes (land only)
function hillshade(x, W, H, r) {
    const id = x.getImageData(0, 0, W, H), d = id.data, row = W * 4;
    const lum = new Float32Array(W * H);
    for (let i = 0, j = 0; j < lum.length; i += 4, j++) lum[j] = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    for (let yy = r; yy < H - r; yy++) {
        for (let xx = r; xx < W - r; xx++) {
            const j = yy * W + xx, i = j * 4;
            const R = d[i], Gc = d[i + 1], B = d[i + 2];
            if (B > R + 25 && B > Gc - 10) continue;              // water keeps its own shading
            const slope = (lum[j - r * W - r] - lum[j + r * W + r]) * 0.55 + (lum[j - r] - lum[j + r]) * 0.25;
            const k = Math.max(-38, Math.min(38, slope));
            d[i] = R + k; d[i + 1] = Gc + k; d[i + 2] = B + k * 0.8;
        }
    }
    x.putImageData(id, 0, 0);
}

function build(img) {
    const w = img.width, h = img.height;
    const f = Math.max(1, Math.min(4, Math.floor(Math.sqrt(MAX_PIXELS / Math.max(1, w * h)))));
    // 1) sharpen at native resolution
    const n = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const nx = n.getContext("2d", { willReadFrequently: true });
    nx.filter = "saturate(1.15) contrast(1.06)";
    nx.drawImage(img, 0, 0);
    nx.filter = "none";
    sharpen(nx, w, h, 1, 0.3, 0);
    // 2) high-quality upscale, 3) wide unsharp at the new scale + fine grain
    const W = w * f, H = h * f;
    const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
    const x = c.getContext("2d", { willReadFrequently: true });
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
    if (f >= 4) {   // two smooth 2x steps avoid stair-stepped coastlines
        const m = Object.assign(document.createElement("canvas"), { width: w * 2, height: h * 2 });
        const mx = m.getContext("2d"); mx.imageSmoothingEnabled = true; mx.imageSmoothingQuality = "high";
        mx.drawImage(n, 0, 0, w * 2, h * 2);
        x.drawImage(m, 0, 0, W, H);
    } else x.drawImage(n, 0, 0, W, H);
    if (f > 1) sharpen(x, W, H, Math.max(1, f >> 1), 0.75, 0.55);
    hillshade(x, W, H, Math.max(1, f));
    return c;
}

function hqFor(img) {
    if (!prefs.enabled || !prefs.hqMap || !img || !img.width) return img;
    const now = performance.now();
    if (!hq || hq.src !== img || hq.w !== img.width || hq.h !== img.height) {
        hq = { src: img, w: img.width, h: img.height, sig: null, canvas: null };
        lastCheck = 0;
    }
    if (now - lastCheck > 1500) {
        lastCheck = now;
        const sig = signature(img);
        if (sig !== hq.sig && !hq.pending) {
            hq.pending = true;
            const target = hq;
            setTimeout(() => {           // build outside the draw call; the plain map shows meanwhile
                try { target.canvas = build(img); target.sig = sig; } catch (e) { console.error("[crimson gfx]", e); target.canvas = null; target.sig = sig; }
                target.pending = false;
            }, 300);
        }
    }
    return hq.canvas || img;
}

function drawMap(ctx, img, x, y) {
    const src = hqFor(img);
    if (src !== img) ctx.drawImage(src, x, y, img.width, img.height);
    else ctx.drawImage(img, x, y);
}

const gfx = {
    drawBg(ctx, img) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        drawMap(ctx, img, 0, 0);
    },
    drawTerrain(ctx, terrain, x, y, scale) {
        ctx.imageSmoothingEnabled = scale < 3 || (prefs.enabled && prefs.smoothMap);
        ctx.imageSmoothingQuality = "high";
        drawMap(ctx, terrain, x, y);
    },
    drawTerritory(ctx, territory, terrain, x, y, scale) {
        if (!prefs.enabled) { ctx.drawImage(territory, x, y); return; }
        ctx.imageSmoothingEnabled = scale < 3 || (prefs.smoothMap && scale < 9);
        ctx.drawImage(territory, x, y);
        if (prefs.relief) {
            const op = ctx.globalCompositeOperation, a = ctx.globalAlpha;
            ctx.globalCompositeOperation = "soft-light";
            ctx.globalAlpha = 0.4;
            ctx.imageSmoothingEnabled = true;
            drawMap(ctx, terrain, x, y);
            ctx.globalCompositeOperation = op;
            ctx.globalAlpha = a;
        }
        ctx.imageSmoothingEnabled = scale < 3;
    },
};
window.__fxGfx = gfx;
export default gfx;
