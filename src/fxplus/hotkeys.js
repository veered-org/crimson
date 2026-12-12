// Crimson hotkey (default E): expand into empty land; with no empty land next to you, attack the best target instead.
// It never changes your attack %. B is left to the game (boat).
import * as C from "./core.js";
import tracker from "./tracker.js";
import { prefs } from "./prefs.js";

let flashT = 0;
function flash(text, ok) {
    const el = document.getElementById("fxp-expand");
    if (!el) return;
    clearTimeout(flashT);
    el.dataset.flash = "1";
    el.className = "xp " + (ok ? "go" : "warn");
    el.textContent = text;
    flashT = setTimeout(() => delete el.dataset.flash, 1500);
}

export function expandNow(quiet) {
    if (!C.inGame() || C.isReplay() || C.isSpawnPhase() || !C.alive(C.me()) || !window.__fxExpand) return false;
    const ok = window.__fxExpand(C.me());
    if (ok || !quiet) flash(ok ? "Expanding" : "No empty land next to you", ok);
    return ok;
}

// best tick: interest is paid on ticks ending in 9.
//  - below the interest cap: send right AFTER the payout (tick ending in 0), so the troops you send
//    still collect this round's interest;
//  - above the cap: send right away (before the payout) — a lower balance raises your interest rate,
//    so the payout on the troops you keep goes up.
let waiting = false;
function onBestTick(action, waitText) {
    if (!prefs.expandOnPayout) return action();
    if (waiting) return;
    const me = C.me();
    if (C.balances()?.[me] >= C.softCap(me)) return action();
    const t0 = C.tick();
    // a big send (40%+) within 10 ticks of the land payout (ticks ending in 99) waits for it, so it goes out with that income
    const big = (window.__fx?.keybindFunctions?.getAbsolute?.() || 0) >= 0.4, landSoon = t0 % 100 >= 90;
    if (big && landSoon) {
        waiting = true;
        flash(waitText.replace("next payout", "land payout"), true);
        const iv = setInterval(() => {
            const t = C.tick();
            if (t % 100 < 90 || t - t0 >= 12 || !C.inGame()) { clearInterval(iv); waiting = false; action(); }
        }, 8);
        return;
    }
    if (t0 % 10 === 0) return action();
    waiting = true;
    flash(waitText, true);
    const iv = setInterval(() => {
        const t = C.tick();
        if (t % 10 === 0 || t - t0 >= 10 || !C.inGame()) { clearInterval(iv); waiting = false; action(); }
    }, 8);
}
export const expandOnPayout = () => onBestTick(expandNow, "Expanding on next payout…");

// attack the highlighted best target (recommended %)
function attackNow() {
    const G = tracker.current(), t = G?.bestTarget;
    if (t == null || !window.__fxAttack || !C.inGame() || C.isReplay() || !C.alive(C.me()) || !C.alive(t)) return false;
    window.__fxAttack(t);
    flash(`Attacking ${C.nameOf(t)}`, true);
    return true;
}
// same tick timing as the expand key
export function attackBestTarget() {
    const t = tracker.current()?.bestTarget;
    if (t == null || !window.__fxAttack || !C.inGame() || C.isReplay() || !C.alive(C.me())) return false;
    onBestTick(attackNow, "Attacking on next payout…");
    return true;
}
// the expand key: always expand first; nothing to expand into → attack the best target
export function expandOrAttack() {
    const G = tracker.current();
    // no real room left (crumbs only) and a target to hit: attack instead of expanding into crumbs
    const attackFirst = G && (!G.expand || G.preferAttack) && G.bestTarget != null;
    onBestTick(() => {
        if (attackFirst && attackNow()) return;
        if (expandNow(true)) return;
        if (!attackNow()) flash("No empty land, no target", false);
    }, G?.expand ? "Expanding on next payout…" : "Attacking on next payout…");
}
window.__crimsonAttackBest = attackBestTarget;

document.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tt = e.target;
    if (tt && (tt.tagName === "INPUT" || tt.tagName === "TEXTAREA" || tt.isContentEditable)) return;
    if (window.__crimsonKeyListening) return;
    if (prefs.attackKey && e.key.toLowerCase() === prefs.attackKey.toLowerCase() && C.inGame()) {
        if (attackBestTarget()) { e.preventDefault(); e.stopPropagation(); }
        return;
    }
}, true);

document.addEventListener("keydown", e => {
    if (!prefs.expandKey || e.ctrlKey || e.metaKey || e.altKey || window.__crimsonKeyListening) return;
    const t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (e.key.toLowerCase() !== prefs.expandKey.toLowerCase()) return;
    if (!C.inGame()) return;
    e.preventDefault(); e.stopPropagation();
    expandOrAttack();
}, true);

window.__crimsonExpand = expandNow;
