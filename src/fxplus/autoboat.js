// R: send the smallest boat (0.1%; the game makes it at least 60 troops) to each nearby empty island, nearest first, one every 1-6 s,
// until no empty island has been in reach for a few seconds or you press R again. Says aloud when it goes on and off.
import * as C from "./core.js";
import tracker from "./tracker.js";
import { prefs } from "./prefs.js";
import { flash } from "./hotkeys.js";

const GAP = [1, 6], ON_WAY = 40, TRIES = 2;      // seconds between boats, seconds a boat may be under way, boats per island
const PATIENCE = 8;                              // seconds without any island in reach before it turns itself off
let on = false, timer = 0, game = null, sent = [], lastWork = 0;

const tag = Object.assign(document.createElement("div"), { id: "pc-boats", textContent: "⛵ Boats to empty islands · R to stop" });
tag.style.cssText = "position:fixed;left:50%;top:12%;transform:translateX(-50%);z-index:7;display:none;padding:.35em .9em;border-radius:12px;cursor:pointer;user-select:none;"
    + "font:700 14px Lexend,'Trebuchet MS',sans-serif;color:#fff;background:rgba(20,70,120,.88);border:1px solid #8fd0ff";
for (const ev of ["pointerdown", "mousedown", "mouseup", "touchstart"]) tag.addEventListener(ev, e => e.stopPropagation());
tag.addEventListener("click", e => { e.stopPropagation(); stop("Boats off"); });

const canPlay = () => C.inGame() && !C.isReplay() && !C.isSpawnPhase() && C.alive(C.me()) && !!window.__fxBoat;

function stop(text) {
    on = false;
    clearTimeout(timer);
    tag.style.display = "none";
    if (text) tell(text);
}
function tell(text) { flash(text, true); if (!window.__crimsonTell?.(text)) window.__crimsonSfx?.("ping"); }
function next(secs = GAP[0] + Math.random() * (GAP[1] - GAP[0])) {
    clearTimeout(timer);
    timer = setTimeout(step, 1000 * secs);
}
// the order reads the attack % the moment it is made, so yours is back before anything can redraw or use it
function smallBoat(px) {
    const kf = window.__fx?.keybindFunctions, mine = kf?.getAbsolute?.();
    if (!(mine > 0)) return window.__fxBoat(px);
    try { kf.setAbsolute(1 / 1024); return window.__fxBoat(px); } finally { kf.setAbsolute(mine); }
}
function step() {
    if (!on) return;
    try {
        if (!canPlay() || tracker.current() !== game) return stop("");
        const now = performance.now() / 1000;
        const coast = !!window.__fxCoast?.(C.me())?.length;
        // the game allows 6 boats at a time: with a coast but no boat to spare, wait for one to land
        if (coast && !window.__fxCanBoat?.(C.me())) { lastWork = now; return next(1); }
        const sailing = game.myBoats.some(b => !b.landed && (Date.now() - game.startedAt) / 1000 - b.t < ON_WAY);
        if (!sailing) for (const s of sent) if (now - s.at > 3) s.at = -1e9;                     // all landed: an island still empty may get its second boat
        const open = tracker.emptyIslands().filter(i => {
            const mine = sent.filter(s => i.has(s.px));
            return mine.length < TRIES && !mine.some(s => now - s.at < ON_WAY);
        });
        const to = open.find(i => smallBoat(i.px));
        if (to) {
            sent.push({ px: to.px, at: now }); lastWork = now;
            flash("Boat to empty island", true);
            return next();
        }
        // nothing in reach right now: your land is growing, so keep looking for a few seconds before giving up
        if (sailing) lastWork = now;
        if (now - lastWork >= PATIENCE) return stop(coast ? "Boats off. No empty islands" : "Boats off. No coast");
        next(1);
    } catch (e) { console.error("[crimson boats]", e); stop(""); }
}
function toggle() {
    if (on) return stop("Boats off");
    const G = tracker.current(), now = performance.now() / 1000;
    sent = G === game ? sent.filter(s => now - s.at < ON_WAY) : [];              // boats still sailing from the last time count
    game = G; lastWork = now; on = true;
    if (!tag.isConnected) document.body.appendChild(tag);
    tag.style.display = "block";
    tell("Boats on");
    step();
}

document.addEventListener("keydown", e => {
    if (e.key !== "r" && e.key !== "R" && !(e.code === "KeyR" && !/^[a-z]$/i.test(e.key))) return;   // also on a Hebrew keyboard
    if (e.ctrlKey || e.metaKey || e.altKey || window.__crimsonKeyListening) return;
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (!canPlay()) return;
    if (prefs.expandKey?.toLowerCase() === "r" || prefs.attackKey?.toLowerCase() === "r"
        || window.__fx?.settings?.attackPercentageKeybinds?.some(k => String(k.key).toLowerCase() === "r"))
        return void (e.repeat || tell("R is set to something else in Settings"));
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat) toggle();
}, true);
