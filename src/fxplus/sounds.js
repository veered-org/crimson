// Crimson sounds: each game event is SPOKEN ("Attack Bob with 15 percent"); the short synthesized tones are the
// fallback when "Speak alerts" is off or the browser has no voice. Off with Settings -> "Sound effects".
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

// ---- voice ----
const synth = window.speechSynthesis;
let voice = null, voiceBad = false;
function pickVoice() {
    const en = (synth?.getVoices() || []).filter(v => /^en/i.test(v.lang));
    const us = en.filter(v => /^en[-_]US/i.test(v.lang));
    voice = us.find(v => /natural/i.test(v.name)) || en.find(v => /natural/i.test(v.name)) || us.find(v => /google/i.test(v.name)) || us[0] || en[0] || null;
}
try { pickVoice(); synth?.addEventListener("voiceschanged", pickVoice); } catch { }
// names can hold emoji, clan brackets and symbols: keep what can be read aloud
const clean = t => String(t).replace(/×/g, " times ").replace(/%/g, " percent").replace(/[^\p{L}\p{N} .,:!?'-]/gu, " ").replace(/\s+/g, " ").trim();
// urgent lines cut off whatever is being said; others wait their turn, and at most one waits (a backlog is old news)
// how long a line took from "speak" to its last word (seconds), measured as it plays: a cue that must END on
// the moment to act starts that much early
const TOOK_KEY = "crimson_say_secs";
const took = new Map((() => { try { return JSON.parse(localStorage.getItem(TOOK_KEY) || "[]"); } catch { return []; } })());
let current = null, again = "";       // again = a line that must be heard but was cut off by a cue: said right after it
export function sayLead(text) {
    text = clean(text);
    return took.get(text) ?? 0.35 + 0.055 * text.length;
}
function speak(text, urgent, fallback, keep) {
    text = clean(text);
    if (!text || !synth || voiceBad || !voice) return false;
    if (keep) again = "";                                    // a newer line of this kind replaces the old one
    if (urgent) { if (current && !current.over) { current.cut = true; if (current.keep && !keep) again = current.text; } synth.cancel(); }
    else if (synth.pending) return true;
    const u = new SpeechSynthesisUtterance(text), t0 = performance.now();
    current = u; u.keep = keep;
    u.onend = () => {
        u.over = true;
        if (u.cut) return;
        if (again) { const line = again; again = ""; speak(line, false, null, true); }
        took.set(text, Math.max(0.3, Math.min(2.5, (performance.now() - t0) / 1000)));
        // kept between games for the fixed short lines, so the first cue of a game is on time too
        try { localStorage.setItem(TOOK_KEY, JSON.stringify([...took].filter(([k]) => k === "Expand" || k === "Push"))); } catch { }
    };
    u.voice = voice; u.lang = voice.lang; u.rate = 1.25;
    u.volume = Math.max(0, Math.min(100, prefs.soundVol ?? 60)) / 100;
    u.onerror = e => { if (e.error !== "interrupted" && e.error !== "canceled") { voiceBad = true; fallback?.(); } };
    synth.speak(u);
    return true;
}

/** one event: say `say` aloud (or play the tone `name` when the voice is off / missing); `gap` = minimum seconds between two of the same kind */
export function play(name, gap = 0, say = "", urgent = false) {
    if (!prefs.sounds || !(SFX[name] || say)) return;
    const now = performance.now();
    if (now - last < 120 && !urgent) return;
    if (gap && lastBy.has(name) && now - lastBy.get(name) < gap * 1000) return;
    last = now; lastBy.set(name, now);
    const tones = () => { try { SFX[name]?.(); } catch { } };
    try { if (say && prefs.voice !== false && speak(say, urgent, tones)) return; } catch { }
    tones();
}
window.__crimsonSfx = play;
/** say a line right away, voice only (no tone); false when the voice is off or missing */
export function say(text) {
    try { return !!(prefs.sounds && prefs.voice !== false && speak(text, true)); } catch { return false; }
}
window.__crimsonSay = say;
/** say a line that must be heard: if a cue cuts it off, it is said again after the cue */
window.__crimsonTell = text => { try { return !!(prefs.sounds && prefs.voice !== false && speak(text, true, null, true)); } catch { return false; } };
window.__crimsonSayLead = sayLead;
/** read a longer text aloud (the end-of-game story), sentence by sentence; done() when over. false = no voice */
export function narrate(parts, done) {
    if (!synth || voiceBad || !voice) return false;
    synth.cancel();
    parts.map(clean).filter(Boolean).forEach((text, i, all) => {
        const u = new SpeechSynthesisUtterance(text);
        u.voice = voice; u.lang = voice.lang; u.rate = 1.08; u.volume = Math.max(0, Math.min(100, prefs.soundVol ?? 60)) / 100;
        if (i === all.length - 1) u.onend = u.onerror = done;
        synth.speak(u);
    });
    return true;
}
export const hush = () => { try { synth?.cancel(); } catch { } };

tracker.onUpdate(ev => {
    if (C.isReplay()) return;
    if (ev.type === "alert") {
        const a = ev.alert, k = a.key || "", say = a.say || a.text;
        if (k === "dead") play("dead", 0, say, true);
        else if (k.startsWith("inc")) { if (a.level === "high") play("danger", 4, say, true); else if (a.level === "mid") play("incoming", 3, say); }
        else if (a.level === "high") play("alert", k.startsWith("allin") || k.startsWith("join") ? 0 : 6, say, k.startsWith("allin") || k.startsWith("join"));
    }
    if (ev.type === "kill") play("kill", 0, `You eliminated ${C.nameOf(ev.p)}`);
    if (ev.type === "report" && ev.report.reason === "ended" && !ev.report.replay) play(ev.report.won ? "win" : ev.report.diedAt != null ? "" : "over", 0, ev.report.won ? "Victory" : ev.report.diedAt != null ? "" : "Game over");
});

// game start (spawn picked) and peace votes
let wasPlaying = false, voteOpen = false;
setInterval(() => {
    try {
        const playing = C.inGame() && !C.isSpawnPhase() && !C.isReplay();
        if (playing && !wasPlaying) play("start", 0, "Game started");
        wasPlaying = playing;
        const open = !!window.__fxVote?.()?.[4];
        if (open && !voteOpen && playing) play("peace", 0, "Peace vote");
        voteOpen = open;
    } catch { }
}, 250);

export default { play };
