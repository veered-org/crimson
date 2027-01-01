// The Story tab of the end-of-game card: your land grows and shrinks on the map (about 9 s), the curve draws along,
// each line of commentary lights up at its moment. Drag the curve or press 1:00 / Most / End to jump.
import * as C from "./core.js";
import { escapeHtml as esc } from "../utils.js";
import { WATER, EMPTY, ALLY, MINE } from "./story.js";

const css = `
.st{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:16px}
.st-pic{position:relative;border-radius:12px;overflow:hidden;background:#0d0508;border:1px solid rgba(224,71,95,.25);aspect-ratio:2.35}
.st-pic canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.st-now{position:absolute;left:10px;bottom:8px;display:flex;align-items:baseline;gap:9px;padding:3px 10px;border-radius:999px;background:rgba(18,6,11,.78);font-variant-numeric:tabular-nums;font-size:12px;color:#c9b3b8}
.st-now b{font-size:15px;color:#ffd640}
.st-key{position:absolute;right:10px;top:8px;display:flex;gap:9px;padding:2px 9px;border-radius:999px;background:rgba(18,6,11,.7);font-size:10px;color:#d9c3c7}
.st-key i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:4px}
#fxp-report .st-play{position:absolute;right:10px;bottom:8px;margin:0;padding:4px 12px;font-size:11.5px;border-radius:999px;background:rgba(60,14,26,.9);border-color:rgba(224,71,95,.6)}
.st-curve{display:block;width:100%;height:58px;margin-top:8px;cursor:ew-resize;touch-action:none}
.st-marks{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:6px}
#fxp-report .st-marks button{all:unset;box-sizing:border-box;display:grid;grid-template-columns:34px 1fr;gap:9px;align-items:center;cursor:pointer;padding:6px 10px;border-radius:11px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.09);transition:background .2s,border-color .2s}
#fxp-report .st-marks button:hover,#fxp-report .st-marks button.on{background:rgba(255,214,64,.1);border-color:rgba(255,214,64,.55)}
#fxp-report .st-marks button:focus-visible{outline:2px solid #ffd640;outline-offset:2px}
.st-sq{width:34px;height:34px;display:grid;place-items:center}
.st-sq i{display:block;border-radius:3px;background:linear-gradient(160deg,#ffe27a,#e0a526)}
.st-marks small{display:block;font-size:10.5px;color:#c9b3b8;line-height:1.35}.st-marks b{display:block;font-size:14px;color:#fff;font-variant-numeric:tabular-nums;line-height:1.2}
.st-head{margin:0 0 8px;font-size:17px;line-height:1.25;font-weight:700;color:#fff;text-wrap:balance}
#fxp-report .st-lines{list-style:none;margin:0;padding:0}
#fxp-report .st-lines li{display:grid;grid-template-columns:38px 1fr;gap:8px;margin:0;padding:5px 0;font-size:12.5px;line-height:1.4;color:#f3e6e8;opacity:.28;transition:opacity .4s;cursor:pointer;border-top:1px solid rgba(255,255,255,.07)}
#fxp-report .st-lines li:first-child{border-top:0}
#fxp-report .st-lines li.in{opacity:1}
.st-lines time{font-variant-numeric:tabular-nums;font-weight:600;color:#c9b3b8}
.st-lines .go time{color:#8dffb6}.st-lines .warn time{color:#ffd35c}.st-lines .high time{color:#ff8a80}
@media(max-width:760px){.st{grid-template-columns:1fr}}`;
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: css }));

const PLAY_MS = 9000;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** draws the story into el and plays it; returns { stop } */
export function renderStory(el, s) {
    const peak = Math.max(1, s.marks[1].land), side = v => v ? Math.max(4, Math.round(34 * Math.sqrt(v / peak))) : 0;
    el.innerHTML = `<div class="st"><div>
      ${s.map ? `<div class="st-pic"><canvas></canvas><div class="st-key"><span><i style="background:#ffd640"></i>${esc(s.name)}</span><span><i style="background:#8e2338"></i>Lost</span></div><div class="st-now"></div><button class="st-play">Replay</button></div>` : `<div class="st-now" style="position:static"></div>`}
      <canvas class="st-curve"></canvas>
      <div class="st-marks">${s.marks.map((m, i) => `<button data-i="${i}"><span class="st-sq"><i style="width:${side(m.land)}px;height:${side(m.land)}px"></i></span><span><small>${i ? `${m.label}, ${C.fmtTime(m.t)}` : m.label}</small><b>${m.out ? "Out" : C.fmt(m.land) + " px"}</b><small>${m.out ? "no land left" : `${(100 * m.share).toFixed(1)}% · #${m.rank} of ${m.of}`}</small></span></button>`).join("")}</div>
    </div><div>
      <p class="st-head">${esc(s.headline)}</p>
      <ul class="st-lines">${s.lines.map((l, i) => `<li class="${l.level}" data-i="${i}"><time>${C.fmtTime(l.t)}</time><span>${esc(l.text)}</span></li>`).join("")}</ul>
    </div></div>`;
    const pic = el.querySelector(".st-pic canvas"), curve = el.querySelector(".st-curve"), now = el.querySelector(".st-now"), play = el.querySelector(".st-play");
    const items = [...el.querySelectorAll(".st-lines li")], cards = [...el.querySelectorAll(".st-marks button")];
    const draw = pic && mapPainter(pic, s.map), line = curvePainter(curve, s);
    const landAt = t => {                                              // between two samples: in between
        const T = s.line.t, L = s.line.land, last = s.marks[2];
        if (t >= s.dur - 0.01) return last.land;
        let i = T.findIndex(x => x >= t); if (i < 0) i = T.length - 1;
        if (!i) return L[0];
        return L[i - 1] + (L[i] - L[i - 1]) * (t - T[i - 1]) / Math.max(0.001, T[i] - T[i - 1]);
    };
    const total = s.marks[1].land / Math.max(1e-9, s.marks[1].share || 1);
    let raf = 0, at = 0;
    const show = t => {
        at = Math.max(0, Math.min(s.dur, t));
        draw?.(at); line(at);
        const v = landAt(at);
        now.innerHTML = `<span>${C.fmtTime(at)}</span><b>${C.fmt(v)} px</b><span>${(100 * v / total).toFixed(1)}%</span>`;
        items.forEach((li, i) => li.classList.toggle("in", s.lines[i].t <= at + 0.5));
        cards.forEach((b, i) => b.classList.toggle("on", Math.abs(s.marks[i].t - at) < Math.max(1, s.dur / 120)));
    };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; if (play) play.textContent = "Replay"; };
    const go = () => {
        stop();
        if (play) play.textContent = "Pause";
        const from = at >= s.dur - 0.5 ? 0 : at, t0 = performance.now();
        const step = n => {
            if (!curve.isConnected) return stop();
            const t = from + (n - t0) / PLAY_MS * s.dur;
            show(t);
            if (t < s.dur) raf = requestAnimationFrame(step); else stop();
        };
        raf = requestAnimationFrame(step);
    };
    if (play) play.onclick = e => { e.stopPropagation(); raf ? stop() : go(); };
    cards.forEach((b, i) => b.onclick = () => { stop(); show(s.marks[i].t); });
    items.forEach((li, i) => li.onclick = () => { stop(); show(s.lines[i].t); });
    const scrub = e => { const r = curve.getBoundingClientRect(); stop(); show((e.clientX - r.left) / r.width * s.dur); };
    curve.onpointerdown = e => { curve.setPointerCapture(e.pointerId); scrub(e); };
    curve.onpointermove = e => { if (e.buttons) scrub(e); };
    if (calm()) show(s.dur); else { show(0); go(); }
    return { stop };
}

function fitCanvas(cv) {
    const r = cv.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), w = Math.max(2, Math.round(r.width * k)), h = Math.max(2, Math.round(r.height * k));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return [cv.getContext("2d"), w, h];
}

// the map, cropped to where you ever had land; gold = yours at that moment, dark red = yours earlier and lost since
function mapPainter(cv, m) {
    const { gw, gh, frames } = m, n = gw * gh, first = new Uint8Array(n).fill(255);
    let x0 = gw, x1 = 0, y0 = gh, y1 = 0;
    frames.forEach((f, k) => {
        for (let i = 0; i < n; i++) if (f.g[i] === MINE && first[i] === 255) {
            first[i] = k;
            const x = i % gw, y = (i / gw) | 0;
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
    });
    if (x1 < x0) { x0 = 0; y0 = 0; x1 = gw - 1; y1 = gh - 1; }
    const pics = new Map();
    const picture = k => {
        let c = pics.get(k);
        if (c) return c;
        if (pics.size > 6) pics.delete(pics.keys().next().value);
        c = document.createElement("canvas"); c.width = gw; c.height = gh;
        const x = c.getContext("2d"), im = x.createImageData(gw, gh), d = im.data, g = frames[k].g;
        for (let i = 0, q = 0; i < n; i++, q += 4) {
            const v = g[i], col = i % gw;
            let r = 20, gr = 13, b = 24;                                // water
            if (v === MINE) {
                const edge = (col > 0 && g[i - 1] !== MINE) || (col < gw - 1 && g[i + 1] !== MINE) || (i >= gw && g[i - gw] !== MINE) || (i < n - gw && g[i + gw] !== MINE);
                [r, gr, b] = edge ? [255, 240, 176] : [255, 205, 58];
            } else if (v !== WATER) [r, gr, b] = first[i] <= k ? [142, 35, 56] : v === ALLY ? [74, 96, 138] : v === EMPTY ? [92, 78, 84] : [64, 52, 59];
            d[q] = r; d[q + 1] = gr; d[q + 2] = b; d[q + 3] = 255;
        }
        x.putImageData(im, 0, 0);
        pics.set(k, c);
        return c;
    };
    return t => {
        const [x, w, h] = fitCanvas(cv);
        let k = 0;
        while (k < frames.length - 1 && frames[k + 1].t <= t) k++;
        // crop: room around your land, same shape as the picture, never past the map's edge
        let cw = Math.max((x1 - x0 + 1) * 1.3, gw * 0.22), ch = Math.max((y1 - y0 + 1) * 1.3, gh * 0.22);
        if (cw / ch < w / h) cw = ch * w / h; else ch = cw * h / w;
        const s = Math.min(1, Math.max(gw / cw, gh / ch)); cw *= s; ch *= s;
        const cx = cw >= gw ? (gw - cw) / 2 : Math.max(0, Math.min(gw - cw, (x0 + x1 + 1 - cw) / 2)), cy = ch >= gh ? (gh - ch) / 2 : Math.max(0, Math.min(gh - ch, (y0 + y1 + 1 - ch) / 2));
        x.globalAlpha = 1; x.fillStyle = "rgb(20,13,24)"; x.fillRect(0, 0, w, h);
        x.imageSmoothingEnabled = true;
        const put = (p, a) => { x.globalAlpha = a; x.drawImage(p, -cx * w / cw, -cy * h / ch, gw * w / cw, gh * h / ch); };
        put(picture(k), 1);
        if (k < frames.length - 1) put(picture(k + 1), Math.max(0, Math.min(1, (t - frames[k].t) / Math.max(0.1, frames[k + 1].t - frames[k].t))));
        x.globalAlpha = 1;
    };
}

// land over time: the part already played is gold, the rest faint; dots at 1:00, the most and the end
function curvePainter(cv, s) {
    const T = s.line.t, L = s.line.land, peak = Math.max(1, s.marks[1].land);
    return t => {
        const [x, w, h] = fitCanvas(cv), pad = h * 0.13, X = v => v / Math.max(1, s.dur) * w, Y = v => h - 1 - v / peak * (h - 2 * pad);
        x.clearRect(0, 0, w, h);
        const path = () => { x.beginPath(); x.moveTo(X(T[0]), Y(L[0])); for (let i = 1; i < T.length; i++) x.lineTo(X(T[i]), Y(L[i])); if (s.marks[2].out) x.lineTo(X(s.dur), Y(0)); };
        const fill = (a, b) => { path(); x.lineTo(w, h); x.lineTo(X(T[0]), h); x.closePath(); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fill(); };
        const lw = Math.max(1.5, h / 32);
        x.lineJoin = "round"; x.lineWidth = lw;
        fill("rgba(255,255,255,.07)", "rgba(255,255,255,0)"); path(); x.strokeStyle = "rgba(255,255,255,.22)"; x.stroke();
        x.save(); x.beginPath(); x.rect(0, 0, X(t), h); x.clip();
        fill("rgba(255,214,64,.38)", "rgba(224,71,95,.04)"); path(); x.strokeStyle = "#ffd640"; x.stroke(); x.restore();
        for (const m of s.marks) {
            const on = m.t <= t + 0.5, r = h * 0.07, mx = Math.max(r + 1, Math.min(w - r - 1, X(m.t)));
            x.beginPath(); x.arc(mx, Math.min(h - r - 1, Y(m.land)), r, 0, 7); x.fillStyle = on ? "#fff" : "#7d6a70"; x.fill(); x.lineWidth = lw * 0.8; x.strokeStyle = "#1a0a10"; x.stroke();
        }
        x.fillStyle = "rgba(255,255,255,.65)"; x.fillRect(Math.min(w - 1.5, X(t)), 0, 1.5, h);
    };
}
