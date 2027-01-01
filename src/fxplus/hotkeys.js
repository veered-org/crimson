// Crimson hotkey (default E): expand into empty land; with no empty land next to you, attack the best target, or send a
// boat when that is the better move (usually at a bot). A bot you are already attacking is skipped.
// While you fight a player, E adds to that fight
// unless a weak bot or a much thinner player is next door (tracker.mainFight). It never changes your attack %. B is left to the game (boat).
import * as C from "./core.js";
import tracker from "./tracker.js";
import { prefs } from "./prefs.js";
import { underMouse } from "./mouse.js";

let flashT = 0;
export function flash(text, ok) {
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
    if (C.isBot(t) && tracker.alreadyHitting(t)) return false;
    const more = tracker.addingTo(t);
    window.__fxAttack(t);
    tracker.noteSent(t);
    flash(`${more ? "More troops at" : "Attacking"} ${C.nameOf(t)}`, true);
    return true;
}
// same tick timing as the expand key
export function attackBestTarget() {
    const t = tracker.current()?.bestTarget;
    if (t == null || !window.__fxAttack || !C.inGame() || C.isReplay() || !C.alive(C.me())) return false;
    onBestTick(attackNow, "Attacking on next payout…");
    return true;
}
function boatNow(b) {
    if (!b || !window.__fxBoat || !C.inGame() || C.isReplay() || C.isSpawnPhase() || !C.alive(C.me()) || !window.__fxBoat(b.px)) return false;
    tracker.noteSent("boat" + (b.p < 0 ? C.maxPlayers() : b.p));
    flash(`Boat to ${b.name}`, true);
    return true;
}
// the expand key: expand first; nothing to expand into → attack the best target, or a boat (tracker.nextMove decides,
// and the panel shows the same choice)
const WAIT_TEXT = { expand: "Expanding on next payout…", attack: "Attacking on next payout…", boat: "Boat on next payout…" };
export function expandOrAttack() {
    const now = tracker.nextMove();
    const act = () => {
        const m = tracker.nextMove();                                  // chosen again at the moment it goes out
        if (m.kind === "boat" && boatNow(m.boat)) return;
        if (m.kind === "attack" && attackNow()) return;
        if (m.kind !== "wait" && expandNow(true)) return;
        if (m.kind !== "wait" && attackNow()) return;
        flash(m.kind !== "wait" ? "No empty land, no target" : m.boat ? `Boat to ${m.boat.name}: lower to 30% first` : "Already attacking", false);
    };
    if (WAIT_TEXT[now.kind]) onBestTick(act, WAIT_TEXT[now.kind]); else act();
}
window.__crimsonAttackBest = attackBestTarget;

function attackPlayer(p) {
    window.__fxAttack(p);
    tracker.noteSent(p);
    flash(`Attacking ${C.nameOf(p)}`, true);
}
// Attack what the mouse points at: an enemy next to you by land, one farther away by boat; empty land the same way.
// true = the press is used up, also when that spot can't be attacked (never send troops at somebody else instead).
// false = the mouse is on nothing to attack (your own land, water, a panel).
function attackUnderMouse() {
    const at = underMouse(), me = C.me();
    if (!at || at.p === me) return false;
    const name = at.empty ? "empty land" : C.nameOf(at.p);
    if (!at.empty && C.allied(at.p, me)) { flash(`${name} is on your team`, false); return true; }
    if (!at.empty && C.pact(at.p)) { flash(`Pact with ${name}`, false); return true; }
    if (!at.empty && tracker.touches(at.p)) { attackPlayer(at.p); return true; }
    if (at.empty && tracker.touchesEmpty(at.px)) { expandNow(); return true; }
    if (window.__fxCanBoat?.(me) && boatNow({ px: at.px, p: at.empty ? -1 : at.p, name })) return true;
    flash(`No way to ${name} right now`, false);
    return true;
}

// Space attacks what is under the mouse, at once, every press (no wait for the payout). Mouse on nothing to attack: the best
// enemy next to you; none there: same as the expand key. In a game it never reaches the page's
// buttons: after a click on the dashboard icon that button kept the focus, and Space pressed it again.
const typing = t => !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
const spaceTaken = e => e.key !== " " || e.ctrlKey || e.metaKey || e.altKey || window.__crimsonKeyListening || typing(e.target) || !C.inGame();
document.addEventListener("keydown", e => {
    if (spaceTaken(e)) return;
    if (prefs.expandKey === " " || prefs.attackKey === " ") return;
    e.preventDefault(); e.stopPropagation();
    if (e.repeat || C.isSpawnPhase() || C.isReplay() || !C.alive(C.me())) return;
    if (!window.__fxAttack) return expandOrAttack();
    if (attackUnderMouse()) return;
    const p = tracker.attackTarget();
    if (p == null) return expandOrAttack();
    attackPlayer(p);
}, true);
document.addEventListener("keyup", e => { if (!spaceTaken(e)) e.preventDefault(); }, true);   // Firefox clicks buttons on key up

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
