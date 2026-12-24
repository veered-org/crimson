// Opening coach (first minute after spawn), copying the #1 opener of each of your games.
//  12-24 (59 lobbies of 12+): level with the top 10% at 20 s, but 72% of their land by 30 s in big lobbies: they expand
//  3.9 times in 20-30 s and 5.8 in 30-40 s, the coach's 2x regrowth wait allowed 2.6 and 2.8. How often mattered, size
//  didn't. So from 20 s each expansion is cued as soon as the last one is used up, with no regrowth wait. Same sizes
//  as before: offline (3 starts) that gave ~10% more land at 40-60 s, while 17% sends gave less land until 50 s.
//  12-14 (40 games): your openings that started by 4.5 s ranked clearly better than the ones at 5–6.5 s, and across
//  all players 3.5–5.5 s is the best start. The press lands 0.3–1 s after the cue, so the cue moved from 5 s to 3 s.
//  12-13 (big lobbies, 80+ players): the top 10% there send ~27–35% at ~2.2× regrowth until 30 s, then ~1.3×
//  (7 sends in 30–40 s), and when the empty land runs out (often by 35 s on a crowded map) they turn on players
//  straight away (first hit at ~42 s vs ~57 s in small lobbies). Your two big-lobby openings sat 10 s with no room
//  (land flat 35–45 s while troops piled up). Now: when no empty land is left from 25 s, the cue says attack the
//  best target at 15%, and the regrowth wait is 2× before 30 s, 1.3× for 30–40 s, 1.15× after.
//  12-12 fix (your 32-score game): when a lot of empty land opens up (30–45 s), the #1 kept sending ~26% about every
//  second while earlier sends were still out; the coach made you WAIT for 1.8× regrowth and for your expansion to
//  run dry, so you fell from ahead at 30 s to 41st at 60 s. Now: send again at 1.25× regrowth (or 3 s), and only
//  hold back when the troops already out cover all the empty land next to you.
//  12-12 (19 games, the #1 opener in each): first send at ~5 s (30%), 34–38% sends into empty land until 40 s,
//  each sent once troops have regrown ~1.8–2× (no single giant push: only half of them made one), 24% from 40 s,
//  then 12–14% sends turning on players at ~47 s while still taking empty land to the end of the minute.
//  The cue follows your troops: it flashes when you're back to 1.8× (before 40 s) / 1.3× (after) what you had
//  right after your last send, or after 4 s at most.
// It sets the attack % at each step (a change you make yourself stays until the next step)
// and flashes the Expand box in the top-right panel when a send is due. Click the box (or press E) to send.
import * as C from "./core.js";
import tracker from "./tracker.js";
import { prefs } from "./prefs.js";
import { expandOrAttack } from "./hotkeys.js";

const PLAN = [[0, 10, 30], [10, 20, 32], [20, 40, 32], [40, 45, 24], [45, 50, 12], [50, 60, 12]];   // [from s, to s, attack %]
const FIRST = 3, PUSH = 999, EARLY_HIT = 15, ATTACK_FROM = 25, QUICK = 20, MIN_GAP = 0.8;
const regrowAt = t => t < 30 ? 2.0 : t < 40 ? 1.3 : 1.15;
const maxGapAt = t => t < 30 ? 5 : 2.5;
// How far along the wait for the next send is (0-1), from the same rules that fire the cue: troops regrown to the target,
// or the longest gap, whichever comes first. So it reaches 100% exactly when the cue says go.
function waitProgress(t, lastAt, bal, after, expand) {
    if (expand && t >= QUICK) return Math.max(0, Math.min(1, (t - lastAt) / MIN_GAP));             // only the troops still out hold it back
    const reg = regrowAt(t), grown = (bal / after - 1) / (reg - 1);
    let goAt = lastAt + maxGapAt(t);
    if (goAt > 30 && t < 30) goAt = Math.max(30, lastAt + maxGapAt(30));                        // the gap gets shorter at 30 s
    for (const s of [30, 40]) if (t < s && bal >= after * regrowAt(s)) goAt = Math.min(goAt, s);  // and the regrowth target lower
    if (expand) goAt = Math.min(goAt, Math.max(QUICK, lastAt + MIN_GAP));
    goAt = Math.min(goAt, 50);                                                                  // from 50 s on every moment is go
    const timed = (t - lastAt) / Math.max(0.1, goAt - lastAt);
    let p = Math.max(grown, timed);
    p = Math.min(p, (t - lastAt) / 0.8);                                                        // never within 0.8 s of the last send
    if (t < 10) p = Math.min(p, (t - lastAt) / Math.max(0.1, 10 - lastAt));                     // one send before 10 s
    return Math.max(0, Math.min(1, p));
}

document.head.appendChild(Object.assign(document.createElement("style"), { textContent: `
@keyframes pc-cue{0%,100%{box-shadow:0 0 0 0 rgba(80,220,130,0);background:rgba(40,160,90,.3)}50%{box-shadow:0 0 16px 4px rgba(80,220,130,.9);background:rgba(60,200,110,.7)}}
#fxp-hud #fxp-expand[data-cue]{animation:pc-cue .55s ease-in-out infinite;color:#fff!important;border:1px solid #8dffb6!important}
#fxp-hud #fxp-expand{cursor:pointer}
@keyframes pc-go{0%,100%{transform:translateX(-50%) scale(1);box-shadow:0 0 0 0 rgba(80,255,150,0)}50%{transform:translateX(-50%) scale(1.06);box-shadow:0 0 28px 8px rgba(80,255,150,.75)}}
#pc-cue{position:fixed;left:50%;transform:translateX(-50%);z-index:7;display:none;min-width:11em;padding:.35em .9em .45em;border-radius:14px;text-align:center;cursor:pointer;
  font-family:Lexend,"Trebuchet MS",sans-serif;color:#fff;user-select:none;background:rgba(30,30,36,.88);border:2px solid rgba(255,255,255,.25)}
#pc-cue .big{font-weight:800;font-size:1.9em;letter-spacing:.04em;line-height:1.1}
#pc-cue .sm{font-size:.9em;opacity:.85;margin-top:.1em}
#pc-cue .bar{height:.35em;border-radius:.2em;background:rgba(255,255,255,.15);margin-top:.35em;overflow:hidden}
#pc-cue .bar i{display:block;height:100%;width:0;background:#ffd35c}
#pc-cue.go{background:linear-gradient(180deg,#22b45f,#137a3e);border-color:#8dffb6;animation:pc-go .6s ease-in-out infinite}
#pc-cue.wait .big{color:#ffd35c}` }));

// the big prompt above the attack bar: PRESS E (green, pulsing) or WAIT (with how long / how far)
const cueEl = Object.assign(document.createElement("div"), { id: "pc-cue" });
cueEl.innerHTML = `<div class="big"></div><div class="sm"></div><div class="bar"><i></i></div>`;
cueEl.addEventListener("pointerdown", e => { e.stopPropagation(); e.preventDefault(); if (C.inGame() && !C.isSpawnPhase()) expandOrAttack(); });
for (const ev of ["mousedown", "mouseup", "click", "touchstart"]) cueEl.addEventListener(ev, e => e.stopPropagation());
function showCue(state, big, sm, frac) {
    if (!cueEl.isConnected) document.body.appendChild(cueEl);
    if (!state) { cueEl.style.display = "none"; return; }
    const z = window.__crimsonZoom?.() || 1, ab = document.getElementById("pc-abar");
    const top = ab && ab.style.display !== "none" && ab.offsetHeight ? ab.getBoundingClientRect().top : innerHeight - 40;
    cueEl.style.fontSize = (13 * z).toFixed(1) + "px";
    cueEl.style.bottom = (innerHeight - top + 14) + "px";
    cueEl.className = state;
    cueEl.children[0].textContent = big;
    cueEl.children[1].textContent = sm;
    cueEl.children[2].style.display = frac == null ? "none" : "block";
    if (frac != null) cueEl.children[2].firstChild.style.width = Math.round(100 * Math.max(0, Math.min(1, frac))) + "%";
    cueEl.style.display = "block";
}

const showAllIn = a => showCue("go", `PRESS ${(prefs.expandKey || "E").toUpperCase()}`, `${C.nameOf(a.p)} just sent ${a.pct}%${a.onMe ? " at you" : ""}: good time to attack`, null);

const kf = () => window.__fx?.keybindFunctions;
let game = null, phase = -1, sent = 0, lastAt = -1, after = 0, measureAt = 0, pushed = false, setTen = false, hitMode = false;
let spokeAt = -1;            // when the spoken cue for the coming send was said (-1 = not yet)
const pHist = [];            // recent [t, wait progress], to tell how soon the send is due
const outHist = [];          // recent [t, troops still out expanding], to tell when they run out
// seconds until the troops out expanding are used up at the current pace
function outEta(t, out) {
    const last = outHist[outHist.length - 1];
    if (last && out > last[1]) outHist.length = 0;                    // reinforced: start over
    outHist.push([t, out]);
    while (outHist.length > 1 && t - outHist[0][0] > 0.7) outHist.shift();
    const [t0, out0] = outHist[0], rate = t - t0 >= 0.25 ? (out0 - out) / (t - t0) : 0;
    return rate > 0 ? out / rate : Infinity;
}

setInterval(() => {
    const el = document.getElementById("fxp-expand");
    try {
        if (el && !el.onclick) el.onclick = e => { e.stopPropagation(); if (C.inGame() && !C.isSpawnPhase()) expandOrAttack(); };
        const G = tracker.current(), me = C.me();
        const on = prefs.enabled && prefs.openingCoach !== false && G && C.inGame() && !C.isSpawnPhase() && !C.isReplay() && C.alive(me);
        const t = on ? (Date.now() - G.startedAt) / 1000 : -1;
        // after the opening: 10% per send (what the fastest-growing players used from 2 to 4 min, whatever their troops)
        if (on && t > 60 && game === G && !setTen) { setTen = true; kf()?.setAbsolute?.(0.10); kf()?.repaintAttackPercentageBar?.(); }
        // an enemy next to you just went all-in: the big prompt says so (any time from 45 s on)
        const open = on ? tracker.allInNow() : null;
        if (!on || t > 60 || t < 0) {
            if (el) { delete el.dataset.cue; delete el.dataset.cuewait; }
            if (open) showAllIn(open); else showCue(null);
            if (!on) game = null;
            return;
        }
        if (game !== G) { game = G; spokeAt = -1; pHist.length = outHist.length = 0; phase = -1; sent = (G.attacksBy?.[me] || 0) - (G.boatHits || 0); lastAt = -1; after = 0; measureAt = 0; pushed = false; setTen = false; hitMode = false; }

        // attack % for this step
        const i = PLAN.findIndex(([a, b]) => t >= a && t < b);
        // out of empty land before 45 s with someone to hit: attack at 15% instead of the land-grab size
        const target = G.bestTarget != null || !!G.boat;
        const hitNow = t >= ATTACK_FROM && t < 45 && target && (!G.expand || G.preferAttack);
        if ((i >= 0 && i !== phase) || hitNow !== hitMode) {
            phase = i; hitMode = hitNow;
            kf()?.setAbsolute?.((hitNow ? EARLY_HIT : PLAN[i][2]) / 100);
            kf()?.repaintAttackPercentageBar?.();
        }
        const MAXGAP = maxGapAt(t), growing = !!G.expand && !G.preferAttack;
        // your sends: note when, then (a moment later, once the troops have left) how many you kept
        const nowSent = (G.attacksBy?.[me] || 0) - (G.boatHits || 0), bal = C.balances()?.[me] || 0;
        if (nowSent > sent) { spokeAt = -1; pHist.length = outHist.length = 0; sent = nowSent; lastAt = t; after = 0; measureAt = performance.now() + 300; if (t >= PUSH) pushed = true; }
        if (measureAt && performance.now() >= measureAt) { after = Math.max(1, bal); measureAt = 0; }
        const REGROW = regrowAt(t), regrown = lastAt >= 0 && !measureAt && after > 0 && ((growing && t >= QUICK) || bal >= after * REGROW || t - lastAt >= MAXGAP);
        let due, push = false;
        if (lastAt < 0) due = t >= FIRST;                                        // first send
        else if (t < 10) due = false;                                            // one send before 10 s
        else if (t >= PUSH && t < 40 && !pushed) due = push = true;              // finishing push
        else if (t < 50) due = regrown && t - lastAt >= 0.8;                     // send again once troops have regrown
        else due = true;                                                         // 50–60 s: keep sending
        // no empty land left next to you after the land grab: nothing to cue (the target box shows who to attack)
        due = due && !!(G.expand || (t >= ATTACK_FROM && target));
        // your last expansion still has troops out: never cue another one until they are used up (12-24)
        const pctNow = (i >= 0 ? PLAN[i][2] : 10) / 100, out = C.expandingTroops(me);
        const busy = !!G.expand && !G.preferAttack && C.expanding(me);
        const spentIn = busy ? outEta(t, out) : 0;
        if (!busy) outHist.length = 0;
        if (busy) due = false;

        // big prompt
        const key = (prefs.expandKey || "E").toUpperCase(), pctCue = hitMode ? EARLY_HIT : i >= 0 ? PLAN[i][2] : 10, mv = tracker.nextMove(), what = G.expand && !G.preferAttack ? "expand" : mv.kind === "boat" ? `boat to ${mv.boat.name}` : G.bestTarget == null ? "attack" : `attack ${C.nameOf(G.bestTarget)}${C.isBot(G.bestTarget) ? " (bot)" : ""}`;
        if (open) showAllIn(open);
        else if (due) showCue("go", `PRESS ${key}`, `${what} · ${pctCue}%`, null);
        else if (!G.expand && !(t >= ATTACK_FROM && target)) showCue(null);
        else if (lastAt < 0) showCue("wait", "WAIT", `first send in ${Math.max(0, FIRST - t).toFixed(1)} s`, t / FIRST);
        else if (t < 10) showCue("wait", "WAIT", `next send in ${Math.max(0, 10 - t).toFixed(1)} s`, (t - lastAt) / Math.max(0.1, 10 - lastAt));
        else if (busy) showCue("wait", "WAIT", `still expanding · ${C.fmt(out)} out`, null);
        else if (after > 0) showCue("wait", "WAIT", `troops growing`, waitProgress(t, lastAt, bal, after, growing));
        else showCue("wait", "WAIT", "", null);
        // spoken cue ("Expand" / "Attack Bob now" / "Boat to Bob now"): it starts early so its LAST word lands on
        // the moment to send. The time left comes from how fast the wait is filling up.
        {
            const who = G.bestTarget == null ? "" : " " + C.nameOf(G.bestTarget);
            const line = G.expand && !G.preferAttack ? "Expand" : push ? "Push" : `${mv.kind === "boat" ? `Boat to ${mv.boat.name}` : `Attack${who}`} now`;
            let eta = Infinity;
            if (!due && !open && (G.expand || (t >= ATTACK_FROM && target))) {
                if (lastAt < 0) eta = FIRST - t;
                else if (after > 0 && t >= 50) eta = 0;
                else if (after > 0) {
                    const p = waitProgress(t, lastAt, bal, after, growing), old = pHist[0];
                    pHist.push([t, p]);
                    while (pHist.length > 1 && t - pHist[0][0] > 0.6) pHist.shift();
                    if (p >= 1) eta = 0;
                    else if (old && t - old[0] >= 0.25 && p > old[1]) eta = (1 - p) * (t - old[0]) / (p - old[1]);
                }
                eta = Math.max(eta, spentIn);                                                      // both: troops regrown, last send used up
            } else pHist.length = 0;
            if (due) { if (spokeAt < 0) { spokeAt = t; window.__crimsonSfx?.("ping", 0, line, true); } }
            else if (spokeAt >= 0) { if (t - spokeAt > 2.5) spokeAt = -1; }                    // said it, the moment passed without a send
            else if (eta <= (window.__crimsonSayLead?.(line) ?? 0.8) + 0.05 && window.__crimsonSay?.(line)) spokeAt = t;
        }
        if (!el) return;
        if (due) {
            const key = (prefs.expandKey || "").toUpperCase(), pct = pctCue;
            const txt = `${key ? key + ": " : ""}${push ? "finishing push" : G.expand && !G.preferAttack ? "expand" : mv.kind === "boat" ? "boat" : "attack"} now · ${pct}%`;
            el.dataset.cue = txt;
            delete el.dataset.cuewait;
        } else {
            delete el.dataset.cue;
            // between sends (up to 50 s): how close the next send is
            if (busy) el.dataset.cuewait = `Expanding… ${C.fmt(out)} still out`;
            else if (lastAt < 0 && t < FIRST && G.expand) el.dataset.cuewait = `First send in ${(FIRST - t).toFixed(1)} s`;
            else if (t < 50 && lastAt >= 0 && after > 0 && G.expand) el.dataset.cuewait = `Next send: ${Math.min(99, Math.floor(100 * waitProgress(t, lastAt, bal, after, growing)))}%`;
            else delete el.dataset.cuewait;
        }
        // write it now rather than at the panel's next update, so the box and the big prompt never disagree
        if (!el.dataset.flash) { const c = el.dataset.cue || el.dataset.cuewait; if (c) { el.className = "xp " + (el.dataset.cue ? "go" : "wait"); el.textContent = c; } }
    } catch (e) { console.error("[crimson opening]", e); }
}, 100);

export default {};
