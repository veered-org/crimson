// Opening coach (first minute after spawn), from what the biggest openers did in your uploaded games:
//  12-10 (after 4 games): the #1 opener's pattern — first send at 5 s, 30% sends into empty land until 36 s,
//  a 60% finishing push at 37 s to take the rest of the nearby empty land, then 28% (40–50 s) and 22% (50–60 s) at players.
// It sets the attack % at each step (a change you make yourself stays until the next step)
// and flashes the Expand box in the top-right panel when a send is due. Click the box (or press E) to send.
import * as C from "./core.js";
import tracker from "./tracker.js";
import { prefs } from "./prefs.js";
import { expandOrAttack } from "./hotkeys.js";

const PLAN = [[0, 10, 30], [10, 36, 30], [36, 40, 60], [40, 50, 28], [50, 60, 22]];   // [from s, to s, attack %]
const CUES = [5, 15, 21, 23, 25, 27, 29, 32, 34, 37, 41, 42, 43, 44, 45, 46, 47, 48, 49];   // send times; 50–60 s: keep sending
const PUSH = 37;   // the finishing push

document.head.appendChild(Object.assign(document.createElement("style"), { textContent: `
@keyframes pc-cue{0%,100%{box-shadow:0 0 0 0 rgba(80,220,130,0);background:rgba(40,160,90,.3)}50%{box-shadow:0 0 16px 4px rgba(80,220,130,.9);background:rgba(60,200,110,.7)}}
#fxp-hud #fxp-expand[data-cue]{animation:pc-cue .55s ease-in-out infinite;color:#fff!important;border:1px solid #8dffb6!important}
#fxp-hud #fxp-expand{cursor:pointer}` }));

const kf = () => window.__fx?.keybindFunctions;
let game = null, phase = -1, cue = 0, sent = 0;

setInterval(() => {
    const el = document.getElementById("fxp-expand");
    try {
        if (el && !el.onclick) el.onclick = e => { e.stopPropagation(); if (C.inGame() && !C.isSpawnPhase()) expandOrAttack(); };
        const G = tracker.current(), me = C.me();
        const on = prefs.enabled && prefs.openingCoach !== false && G && C.inGame() && !C.isSpawnPhase() && !C.isReplay() && C.alive(me);
        const t = on ? (Date.now() - G.startedAt) / 1000 : -1;
        if (!on || t > 60 || t < 0) { if (el) delete el.dataset.cue; if (!on) game = null; return; }
        if (game !== G) { game = G; phase = -1; cue = 0; sent = G.attacksBy?.[me] || 0; }

        // attack % for this step
        const i = PLAN.findIndex(([a, b]) => t >= a && t < b);
        if (i >= 0 && i !== phase) {
            phase = i;
            kf()?.setAbsolute?.(PLAN[i][2] / 100);
            kf()?.repaintAttackPercentageBar?.();
        }
        // a send of yours uses up the cues that are due
        const nowSent = G.attacksBy?.[me] || 0;
        if (nowSent > sent) { sent = nowSent; while (cue < CUES.length && CUES[cue] <= t + 1) cue++; }
        // no empty land left next to you after the land grab: nothing to cue (the target box shows who to attack)
        const due = (t >= 50 || (cue < CUES.length && CUES[cue] <= t)) && (G.expand || (t >= 40 && G.bestTarget != null));
        if (!el) return;
        if (due) {
            const key = (prefs.expandKey || "").toUpperCase(), pct = i >= 0 ? PLAN[i][2] : 8;
            const push = cue < CUES.length && CUES[cue] === PUSH && t < 40;
            const txt = `${key ? key + ": " : ""}${push ? "finishing push" : G.expand ? "expand" : "attack"} now · ${pct}%`;
            if (!el.dataset.cue) { el.dataset.cue = txt; if (t < 40) window.__crimsonSfx?.("ping"); }
            el.dataset.cue = txt;
        } else delete el.dataset.cue;
    } catch (e) { console.error("[crimson opening]", e); }
}, 100);

export default {};
