// Crimson sound effects: short synthesized tones (no files), one per game event.
// Off with Settings -> "Sound effects"; volume slider beside the alert setting.
import * as C from "./core.js";
import { prefs } from "./prefs.js";
import tracker from "./tracker.js";

let ctx = null, master = null, last = 0;
const lastBy = new Map();

function audio() {
    if (!ctx) {
        ctx = new AudioContext();
        master = ctx.createGain();
        master.connect(ctx.destination);
    }
    master.gain.value = 0.6 * Math.max(0, Math.min(100, prefs.soundVol ?? 60)) / 100;
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
}
// browsers only allow sound after a click or key press
for (const ev of ["pointerdown", "keydown"]) addEventListener(ev, () => { if (prefs.sounds) try { audio(); } catch { } }, { capture: true, passive: true });

// [frequency Hz, start s, length s, options]
function tone(f, at, len, { type = "triangle", vol = 0.35, to = null } = {}) {
    const a = audio(), t0 = a.currentTime + at;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + len);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(g).connect(master);
    o.start(t0); o.stop(t0 + len + 0.05);
}

const SFX = {
    start:    () => { tone(523, 0, .1); tone(659, .09, .1); tone(784, .18, .18); },
    incoming: () => { tone(196, 0, .14, { type: "square", vol: .16 }); tone(196, .17, .14, { type: "square", vol: .16 }); },
    danger:   () => { for (let i = 0; i < 3; i++) { tone(880, i * .2, .1, { type: "sawtooth", vol: .14 }); tone(660, i * .2 + .1, .1, { type: "sawtooth", vol: .14 }); } },
    alert:    () => { tone(620, 0, .12); tone(620, .16, .12); },
    kill:     () => { tone(784, 0, .09, { type: "sine", vol: .4 }); tone(1047, .08, .22, { type: "sine", vol: .4 }); },
    dead:     () => { tone(440, 0, .7, { type: "triangle", vol: .35, to: 110 }); },
    win:      () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .12, i === 3 ? .6 : .14, { type: "square", vol: .14 })); },
    over:     () => { tone(392, 0, .2); tone(330, .2, .35); },
    peace:    () => { tone(988, 0, .5, { type: "sine", vol: .25 }); tone(1319, .12, .6, { type: "sine", vol: .2 }); },
    ping:     () => { tone(1200, 0, .06, { type: "sine", vol: .3 }); tone(1600, .06, .08, { type: "sine", vol: .25 }); },
};

/** play one effect; `gap` = minimum seconds between two of the same kind */
export function play(name, gap = 0) {
    if (!prefs.sounds || !SFX[name]) return;
    const now = performance.now();
    if (now - last < 120) return;
    if (gap && now - (lastBy.get(name) || 0) < gap * 1000) return;
    last = now; lastBy.set(name, now);
    try { SFX[name](); } catch { }
}
window.__crimsonSfx = play;

tracker.onUpdate(ev => {
    if (C.isReplay()) return;
    if (ev.type === "alert") {
        const a = ev.alert, k = a.key || "";
        if (k === "dead") play("dead");
        else if (k.startsWith("inc")) { if (a.level === "high") play("danger", 4); else if (a.level === "mid") play("incoming", 3); }
        else if (a.level === "high") play("alert", 6);
    }
    if (ev.type === "kill") play("kill");
    if (ev.type === "report" && ev.report.reason === "ended" && !ev.report.replay) play(ev.report.won ? "win" : ev.report.diedAt != null ? "" : "over");
});

// game start (spawn picked) and peace votes
let wasPlaying = false, voteOpen = false;
setInterval(() => {
    try {
        const playing = C.inGame() && !C.isSpawnPhase() && !C.isReplay();
        if (playing && !wasPlaying) play("start");
        wasPlaying = playing;
        const open = !!window.__fxVote?.()?.[4];
        if (open && !voteOpen && playing) play("peace");
        voteOpen = open;
    } catch { }
}, 250);

export default { play };
