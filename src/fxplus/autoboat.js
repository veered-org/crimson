// R: send a boat (at your attack %) to each nearby empty island, nearest first, one every 1-6 s,
// until no empty island is left in reach or you press R again.
import * as C from "./core.js";
import tracker from "./tracker.js";
import { prefs } from "./prefs.js";
import { flash } from "./hotkeys.js";

const GAP = [1, 6], ON_WAY = 40, TRIES = 2;      // seconds between boats, seconds a boat may be under way, boats per island
let on = false, timer = 0, game = null, sent = [], refused = 0;

const tag = Object.assign(document.createElement("div"), { id: "pc-boats", textContent: "⛵ Boats to empty islands · R to stop" });
tag.style.cssText = "position:fixed;left:50%;top:12%;transform:translateX(-50%);z-index:7;display:none;padding:.35em .9em;border-radius:12px;cursor:pointer;user-select:none;"
    + "font:700 14px Lexend,'Trebuchet MS',sans-serif;color:#fff;background:rgba(20,70,120,.88);border:1px solid #8fd0ff";
for (const ev of ["pointerdown", "mousedown", "mouseup", "touchstart"]) tag.addEventListener(ev, e => e.stopPropagation());
tag.addEventListener("click", e => { e.stopPropagation(); stop("Boats stopped"); });

const canPlay = () => C.inGame() && !C.isReplay() && !C.isSpawnPhase() && C.alive(C.me()) && !!window.__fxBoat;

function stop(text) {
    on = false;
    clearTimeout(timer);
    tag.style.display = "none";
    if (text) flash(text, true);
}
function next() {
    clearTimeout(timer);
    timer = setTimeout(step, 1000 * (GAP[0] + Math.random() * (GAP[1] - GAP[0])));
}
function step() {
    if (!on) return;
    try {
        if (!canPlay() || tracker.current() !== game) return stop("");
        const now = performance.now() / 1000;
        const open = tracker.emptyIslands().filter(i => {
            const mine = sent.filter(s => i.has(s.px));
            return mine.length < TRIES && !mine.some(s => now - s.at < ON_WAY);
        });
        if (!open.length) return stop("No more empty islands nearby");
        const to = open.find(i => window.__fxBoat(i.px));
        if (to) { sent.push({ px: to.px, at: now }); refused = 0; flash("Boat to empty island", true); }
        else if (++refused >= 6) return stop("No boat can leave right now");      // the game allows only so many boats at once
        next();
    } catch (e) { console.error("[crimson boats]", e); stop(""); }
}
function toggle() {
    if (on) return stop("Boats stopped");
    const G = tracker.current(), now = performance.now() / 1000;
    sent = G === game ? sent.filter(s => now - s.at < ON_WAY) : [];              // boats still sailing from the last time count
    game = G; refused = 0; on = true;
    if (!tag.isConnected) document.body.appendChild(tag);
    tag.style.display = "block";
    step();
}

document.addEventListener("keydown", e => {
    if (e.key !== "r" && e.key !== "R") return;
    if (e.ctrlKey || e.metaKey || e.altKey || window.__crimsonKeyListening) return;
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (prefs.expandKey?.toLowerCase() === "r" || prefs.attackKey?.toLowerCase() === "r"
        || window.__fx?.settings?.attackPercentageKeybinds?.some(k => String(k.key).toLowerCase() === "r")) return;   // you gave R another job
    if (!canPlay()) return;
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat) toggle();
}, true);
