// Opening coach (first minute after spawn), from what the biggest openers did in your uploaded games.
//  12-12 (17 games, top 10% = 37 openers): first send at ~5 s (28%), then they send again as soon as their troops
//  have regrown ~1.3× (you waited for ~1.9×): about 9 sends between 20 and 36 s at 33–37%, a ~60% push at ~37 s,
//  22% to 45 s, then 11% and 10% sends, turning on players at ~45 s.
//  So from 10 s the cue follows your troops, not the clock: it flashes once you're back to 1.3× what you had
//  right after your last send.
// It sets the attack % at each step (a change you make yourself stays until the next step)
// and flashes the Expand box in the top-right panel when a send is due. Click the box (or press E) to send.
import * as C from "./core.js";
import tracker from "./tracker.js";
import { prefs } from "./prefs.js";
import { expandOrAttack } from "./hotkeys.js";

const PLAN = [[0, 10, 28], [10, 20, 32], [20, 30, 33], [30, 36, 37], [36, 38.5, 60], [38.5, 45, 22], [45, 50, 11], [50, 60, 10]];   // [from s, to s, attack %]
const FIRST = 5, PUSH = 36.5, REGROW = 1.3;

document.head.appendChild(Object.assign(document.createElement("style"), { textContent: `
@keyframes pc-cue{0%,100%{box-shadow:0 0 0 0 rgba(80,220,130,0);background:rgba(40,160,90,.3)}50%{box-shadow:0 0 16px 4px rgba(80,220,130,.9);background:rgba(60,200,110,.7)}}
#fxp-hud #fxp-expand[data-cue]{animation:pc-cue .55s ease-in-out infinite;color:#fff!important;border:1px solid #8dffb6!important}
#fxp-hud #fxp-expand{cursor:pointer}` }));

const kf = () => window.__fx?.keybindFunctions;
let game = null, phase = -1, sent = 0, lastAt = -1, after = 0, measureAt = 0, pushed = false;

setInterval(() => {
    const el = document.getElementById("fxp-expand");
    try {
        if (el && !el.onclick) el.onclick = e => { e.stopPropagation(); if (C.inGame() && !C.isSpawnPhase()) expandOrAttack(); };
        const G = tracker.current(), me = C.me();
        const on = prefs.enabled && prefs.openingCoach !== false && G && C.inGame() && !C.isSpawnPhase() && !C.isReplay() && C.alive(me);
        const t = on ? (Date.now() - G.startedAt) / 1000 : -1;
        if (!on || t > 60 || t < 0) { if (el) { delete el.dataset.cue; delete el.dataset.cuewait; } if (!on) game = null; return; }
        if (game !== G) { game = G; phase = -1; sent = G.attacksBy?.[me] || 0; lastAt = -1; after = 0; measureAt = 0; pushed = false; }

        // attack % for this step
        const i = PLAN.findIndex(([a, b]) => t >= a && t < b);
        if (i >= 0 && i !== phase) {
            phase = i;
            kf()?.setAbsolute?.(PLAN[i][2] / 100);
            kf()?.repaintAttackPercentageBar?.();
        }
        // your sends: note when, then (a moment later, once the troops have left) how many you kept
        const nowSent = G.attacksBy?.[me] || 0, bal = C.balances()?.[me] || 0;
        if (nowSent > sent) { sent = nowSent; lastAt = t; after = 0; measureAt = performance.now() + 300; if (t >= PUSH) pushed = true; }
        if (measureAt && performance.now() >= measureAt) { after = Math.max(1, bal); measureAt = 0; }
        const regrown = lastAt >= 0 && !measureAt && after > 0 && bal >= after * REGROW;
        let due, push = false;
        if (lastAt < 0) due = t >= FIRST;                                        // first send
        else if (t < 10) due = false;                                            // one send before 10 s
        else if (t >= PUSH && t < 40 && !pushed) due = push = true;              // finishing push
        else if (t < 50) due = regrown && t - lastAt >= (t < 36 ? 1 : 1.5);      // send again once troops are back to 1.3×
        else due = true;                                                         // 50–60 s: keep sending
        // no empty land left next to you after the land grab: nothing to cue (the target box shows who to attack)
        due = due && !!(G.expand || (t >= 45 && G.bestTarget != null));
        // your last expansion still has troops out: those earn no interest, so wait until it's nearly spent
        const pctNow = (i >= 0 ? PLAN[i][2] : 10) / 100, out = C.expandingTroops(me);
        const busy = G.expand && out > 0.5 * pctNow * bal;
        if (busy && !push) due = false;
        if (!el) return;
        if (due) {
            const key = (prefs.expandKey || "").toUpperCase(), pct = i >= 0 ? PLAN[i][2] : 8;
            const txt = `${key ? key + ": " : ""}${push ? "finishing push" : G.expand ? "expand" : "attack"} now · ${pct}%`;
            if (!el.dataset.cue) { el.dataset.cue = txt; if (t < 40) window.__crimsonSfx?.("ping"); }
            el.dataset.cue = txt;
            delete el.dataset.cuewait;
        } else {
            delete el.dataset.cue;
            // between sends (10–50 s): how far your troops have regrown toward the next send
            if (busy) el.dataset.cuewait = `Expanding… ${C.fmt(out)} still out`;
            else if (t >= 10 && t < 50 && lastAt >= 0 && after > 0 && G.expand) el.dataset.cuewait = `Next send: ${Math.max(0, Math.min(99, Math.round(100 * (bal / after - 1) / (REGROW - 1))))}%`;
            else delete el.dataset.cuewait;
        }
    } catch (e) { console.error("[crimson opening]", e); }
}, 100);

export default {};
