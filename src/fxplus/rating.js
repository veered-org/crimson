// Player strength 0..100 for everyone, not just players you've met twice:
//   known  = your scouting record (2+ games together)          → "strong 65"
//   once   = one game together                                 → "strong 60?"
//   clan   = average of rated players wearing the same [TAG]
//   live   = this game: land and troops vs the other humans (after the first 15 s),
//            blended with their opening score once the first minute is over
// Uncertain sources are blended and shown with "?".
import * as C from "./core.js";
import scouting from "./scouting.js";
import tracker from "./tracker.js";

export const clanOf = name => (/^\s*[\[(]([^\])]{1,8})[\])]/.exec(String(name || "")) || [])[1]?.toLowerCase() || null;

let clanCache = { t: 0, m: new Map() };
function clanSkill(tag) {
    const now = performance.now();
    if (now - clanCache.t > 10000) {
        const m = new Map();
        for (const r of scouting.all()) {
            const c = clanOf(r.name), s = scouting.skillAny(r);
            if (!c || s == null) continue;
            const e = m.get(c) || { sum: 0, n: 0 };
            e.sum += s; e.n++; m.set(c, e);
        }
        clanCache = { t: now, m };
    }
    const e = clanCache.m.get(tag);
    return e && e.n >= 2 ? Math.round(e.sum / e.n) : null;
}

let liveCache = { t: 0, m: new Map() };
function liveSkill(p) {
    const G = tracker.current();
    if (!G || C.isSpawnPhase() || G.samples.length < 15) return null;
    const now = performance.now();
    if (now - liveCache.t > 1000) {
        const land = C.lands(), bal = C.balances(), m = new Map();
        const hum = C.alivePlayers().filter(q => !C.isBot(q));
        if (land && bal && hum.length >= 3) {
            const med = a => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1] || 1; };
            const mLand = med(hum.map(q => land[q])), mDen = med(hum.map(q => bal[q] / Math.max(1, land[q])));
            for (const q of hum) {
                const den = bal[q] / Math.max(1, land[q]);
                const s = 50 + 18 * Math.log2(Math.max(1, land[q]) / Math.max(1, mLand)) + 8 * Math.log2(Math.max(0.05, den) / Math.max(0.05, mDen));
                m.set(q, Math.round(Math.max(3, Math.min(97, s))));
            }
        }
        liveCache = { t: now, m };
    }
    const now2 = liveCache.m.get(p) ?? null, op = G.opening?.n >= 3 ? G.opening.list.get(p)?.score : null;
    // after the first minute, how they opened counts as much as how they're doing now
    return op == null ? now2 : now2 == null ? op : Math.round(0.5 * op + 0.5 * now2);
}

/** { skill 0..100, sure } or null. opts.live = false skips this game's numbers (spawn phase) */
export function ratingOf(p, opts = {}) {
    if (C.isBot(p)) return null;
    const name = C.nameOf(p), r = scouting.get(name);
    const known = r ? scouting.skill(r) : null;
    if (known != null) return { skill: known, sure: true };
    const parts = [];
    const once = r ? scouting.skillAny(r) : null;
    if (once != null) parts.push([once, 0.5]);
    if (opts.live !== false) { const l = liveSkill(p); if (l != null) parts.push([l, 0.35]); }
    const tag = clanOf(name), cl = tag ? clanSkill(tag) : null;
    if (cl != null) parts.push([cl, 0.15]);
    if (!parts.length) return null;
    const w = parts.reduce((s, x) => s + x[1], 0);
    return { skill: Math.round(parts.reduce((s, x) => s + x[0] * x[1], 0) / w), sure: false };
}

export const levelOf = s => s == null ? null : s >= 60 ? "strong" : s <= 20 ? "weak" : "avg";

/** what to show for a player: rating + your notes */
export function badgeFor(p) {
    const name = C.nameOf(p), b = scouting.badge(name);
    if (b && (b.tag === "good" || b.tag === "bad")) return b;
    const rt = ratingOf(p), level = rt ? levelOf(rt.skill) : null;
    const head = level ? (level === "strong" ? "★ strong " : level + " ") + rt.skill + (rt.sure ? "" : "?") : null;
    const parts = [head, ...(b?.extra || [])].filter(Boolean);
    if (!parts.length) return null;
    return { text: parts.join(" · "), level, skill: rt?.skill ?? null, sure: !!rt?.sure, tag: b?.tag || "", danger: level === "strong" || !!b?.danger };
}

export default { ratingOf, badgeFor, levelOf, clanOf };
