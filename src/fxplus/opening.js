// Opening coach (first minute after spawn), from what the biggest openers did in your uploaded games:
//  0–10 s one 30% send · 10–40 s big 40% sends into empty land · 40–50 s 12% sends · 50–60 s 8% sends at players.
// It sets the attack % at each step (a change you make yourself stays until the next step)
// and flashes the Expand box in the top-right panel when a send is due. Click the box (or press E) to send.
import * as C from "./core.js";
import tracker from "./tracker.js";
import { prefs } from "./prefs.js";
import { expandOrAttack } from "./hotkeys.js";

const PLAN = [[0, 10, 30], [10, 40, 40], [40, 50, 12], [50, 60, 8]];      // [from s, to s, attack %]
const CUES = [4.5, 15, 22, 26, 30, 33, 36, 39, 41, 43, 45, 47, 49];        // send times; 50–60 s: keep sending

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
        const due = t >= 50 || (cue < CUES.length && CUES[cue] <= t);
        if (!el) return;
        if (due) {
            const key = (prefs.expandKey || "").toUpperCase(), pct = i >= 0 ? PLAN[i][2] : 8;
            const txt = `${key ? key + ": " : ""}${G.expand ? "expand" : "send"} now · ${pct}%`;
            if (!el.dataset.cue) { el.dataset.cue = txt; if (t < 40) window.__crimsonSfx?.("ping"); }
            el.dataset.cue = txt;
        } else delete el.dataset.cue;
    } catch (e) { console.error("[crimson opening]", e); }
}, 100);

export default {};
