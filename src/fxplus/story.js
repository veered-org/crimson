// Crimson game story: records your land on a small map while you play, then tells the game in a few lines
// (announcer style, by name) with your land at 1:00, at its biggest and at the end. storyUI.js shows and animates it.
import * as C from "./core.js";

export const WATER = 0, EMPTY = 1, OTHER = 2, ALLY = 3, MINE = 4;
const CELLS = 110000, MAX_FRAMES = 90;

/** one small map picture of who owns what, every 2 s at first; when there are too many, every other one goes */
export function snapLand(G, t, force) {
    try {
        if (G.replay) return;
        const S = G.land ||= { frames: [], every: 2, at: -99, over: false };
        if (S.over || (!force && t - S.at < S.every - 0.1)) return;
        const d = C.pixels(), v = C.view(), me = C.me();
        if (!d || !v) return;
        S.at = t;
        const k = S.k ||= Math.max(1, Math.ceil(Math.sqrt(v.w * v.h / CELLS)));
        const gw = S.gw = Math.floor(v.w / k), gh = S.gh = Math.floor(v.h / k), g = new Uint8Array(gw * gh);
        const off = k >> 1, team = C.isTeamGame();
        for (let y = 0, i = 0; y < gh; y++) for (let x = 0; x < gw; x++, i++) {
            const f = ((y * k + off) * v.w + x * k + off) * 4;
            if (C.isOwned(d, f)) { const p = C.ownerOf(d, f); g[i] = p === me ? MINE : team && C.allied(p, me) ? ALLY : OTHER; }
            else g[i] = C.isNeutral(d, f) ? EMPTY : WATER;
        }
        if (force && C.lands()[me] > 50 * k * k && !g.includes(MINE)) return;       // the map is already gone
        S.frames.push({ t, g });
        if (!C.alive(me) && S.frames.length > 1) S.over = true;                     // out of the game: that was the last one
        if (S.frames.length > MAX_FRAMES) { const n = S.frames.length; S.frames = S.frames.filter((_, i) => i % 2 === 0 || i === n - 1); S.every *= 2; }
    } catch (e) { console.error("[crimson story]", e); }
}

const px = n => C.fmt(n) + " px", tm = C.fmtTime;
const pct = x => x >= 0.0995 ? Math.round(100 * x) + "%" : (100 * x).toFixed(1) + "%";
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");

export function buildStory(G, { last, totalLand, winner, won, report }) {
    if (!won && winner === G.me && report.reason === "ended" && G.myDeathAt == null) won = true;      // single player: not a win in your record, still a win here
    const S = G.samples.slice(0, last + 1).filter(s => s.land.length), me = G.me, N = /[\p{L}\p{N}]/u.test(G.names[me]) ? G.names[me] : "Crimson";      // a name of only dashes or symbols reads badly
    if (S.length < 15) return null;
    if (report.reason === "ended") snapLand(G, S[S.length - 1].t, true);
    const died = G.myDeathAt, land = S.map(s => s.land[me]), end = died != null ? Math.min(died, S[S.length - 1].t) : S[S.length - 1].t;
    const idx = t => { let i = S.findIndex(s => s.t >= t); return i < 0 ? S.length - 1 : i; };
    const rankAt = i => { let r = 1; for (let p = 0; p < G.n; p++) if (p !== me && S[i].land[p] > land[i]) r++; return r; };
    const aliveAt = i => { let n = 0; for (let p = 0; p < G.n; p++) if (S[i].land[p] > 0) n++; return n; };
    const mark = (label, i) => ({ label, t: S[i].t, land: land[i], share: land[i] / totalLand, rank: land[i] ? rankAt(i) : 0, of: aliveAt(i) });

    let iMax = 0;
    land.forEach((v, i) => { if (v > land[iMax]) iMax = i; });
    const early = end > 60, i1 = early ? idx(60) : 0, iEnd = idx(end);
    const peak = land[iMax];
    const marks = [mark(early ? "1:00" : "Start", i1), mark("Most", iMax), { ...mark("End", iEnd), ...(died != null ? { land: 0, share: 0, rank: 0, out: true } : {}) }];

    // the 30 seconds (after the first minute) where the land grew / shrank the most
    let up = null, down = null;
    for (let i = i1; i < iEnd; i++) {
        const j = Math.min(iEnd, idx(S[i].t + 30)), d = (j === iEnd && died != null ? 0 : land[j]) - land[i];
        if (!up || d > up.d) up = { d, i, j };
        if (!down || d < down.d) down = { d, i, j };
    }
    const sent = (a, b, from, to) => {               // who got / sent the most troops between a and b: [player, troops]
        const by = new Map();
        for (const e of G.log) {
            const t = e[0] / 10;
            if (t < a || t > b || (from != null && e[1] !== from) || (to != null && e[2] !== to) || (to != null && C.allied(e[1], me))) continue;
            const k = from != null ? e[2] : e[1];
            by.set(k, (by.get(k) || 0) + e[3]);
        }
        return [...by].sort((x, y) => y[1] - x[1])[0] || null;
    };

    const lines = [], add = (t, level, text) => lines.push({ t, level, text });
    const o = G.opening?.list.get(me), of = G.opening?.n || 0;
    if (early) {
        const at = `${px(land[i1])} at 1:00`;
        if (o && of >= 3) {
            const place = `${ord(o.rank)} of ${of} players`;
            add(60, o.rank <= of / 4 ? "go" : o.rank > of / 2 && of >= 6 ? "warn" : "info", o.rank <= of / 4 ? `${N} storms out of the gate: ${at}, ${place}.` : o.rank > of / 2 && of >= 6 ? `A quiet first minute for ${N}: ${at}, ${place}.` : `A steady opening from ${N}: ${at}, ${place}.`);
        } else add(60, "info", `${N} settles in with ${at}.`);
    }
    if (up && up.d >= 0.15 * peak) {
        const a = S[up.i].t, b = S[up.j].t, tgt = sent(a - 5, b, me, null);
        const from = !tgt ? "" : tgt[0] < 0 ? ", mostly troops into empty land" : `, with most troops going at ${G.names[tgt[0]]}`;
        add(a, "go", `The big push, ${tm(a)}–${tm(b)}: +${px(up.d)}${from}.`);
    }
    // the biggest players taken out
    const kills = [];
    for (let p = 0; p < G.n; p++) if (G.killedBy[p] === me && p !== me && G.deadAt[p] >= 0) kills.push(p);
    const people = kills.filter(p => !C.isBot(p)).sort((a, b) => G.peakLand[b] - G.peakLand[a]);
    people.slice(0, 2).forEach(p => add(G.deadAt[p], "go", `${G.names[p]} is out at ${tm(G.deadAt[p])}, finished off by ${N}.`));
    if (kills.length - Math.min(2, people.length) >= 3) add(Math.max(...kills.map(p => G.deadAt[p])), "info", `${kills.length} players and bots fall to ${N} in all.`);
    // time in front
    const front = S.filter((s, i) => i >= i1 && i <= iEnd && land[i] > 0 && rankAt(i) === 1);
    if (front.length >= 15) add(front[0].t, "go", `First place from ${tm(front[0].t)}, held for ${tm(front.length)}${G.team ? " across the whole map" : ""}.`);
    if (S[iEnd].t - S[iMax].t > 10 || (died != null && iMax < iEnd)) add(S[iMax].t, "info", `High-water mark at ${tm(S[iMax].t)}: ${px(peak)}, ${pct(peak / totalLand)} of the map, ${ord(marks[1].rank)} place.`);
    if (down && -down.d >= 0.15 * peak && -down.d >= 0.15 * land[down.i]) {
        const a = S[down.i].t, b = S[down.j].t, foe = sent(a - 8, b, null, me), share = Math.round(100 * -down.d / Math.max(1, land[down.i]));
        const big = G.log.filter(e => e[1] === me && e[4] >= 40 && e[0] / 10 > a - 12 && e[0] / 10 <= a + 5).sort((x, y) => y[4] - x[4])[0];
        add(a, "high", `The turn, ${tm(a)}–${tm(b)}: ${foe ? `${G.names[foe[0]]} leads the attack and ` : ""}${share >= 97 ? "all" : share + "%"} of the land changes hands${big ? `, soon after a ${big[4]}% send` : ""}.`);
    }
    const W = winner != null ? G.names[winner] : null, dur = S[S.length - 1].t, placed = `${ord(report.place)} of ${report.players}`;
    const kept = marks[2].land / Math.max(1, peak), left = kept >= 0.97 ? "the biggest it has been" : `${pct(kept)} of the peak`;
    if (won) add(dur, "go", G.team && winner !== me ? `Team victory at ${tm(dur)}: ${W} finishes biggest, ${N} holds ${px(marks[2].land)}.` : `Victory for ${N} at ${tm(dur)} with ${px(marks[2].land)}.`);
    else if (died != null) add(died, "high", `${report.killedBy ? `${report.killedBy} ends the run` : "The run ends"} at ${tm(died)}: ${placed}.`);
    else if (report.reason === "left") add(dur, "info", `${N} leaves at ${tm(dur)} in ${ord(marks[2].rank)} place, with ${px(marks[2].land)}, ${left}.`);
    else add(dur, "info", `${W && winner !== me ? `${W} finishes on top. ` : ""}${N} ends ${placed} with ${px(marks[2].land)}, ${left}.`);

    const f = marks[2].land / Math.max(1, peak), when = S[iMax].t / Math.max(1, end), good = o && of >= 3 && o.rank <= of / 4, slow = o && of >= 3 && o.rank > of / 2;
    const headline = won ? (good ? "In front early, in front at the end" : slow ? "Quiet start, winning finish" : "Built step by step, won at the end")
        : died != null ? (when < 0.35 ? "An early peak, then the squeeze" : down && S[down.j].t >= end - 5 && land[down.i] >= 0.6 * peak ? "A long climb, a sudden stop" : "A long climb, a slow squeeze")
        : f >= 0.9 ? "Still at full size at the end" : f >= 0.5 ? "Most of it held to the end" : "Past the peak, still standing";
    lines.sort((a, b) => a.t - b.t);
    const L = G.land;
    return { name: N, headline, lines, marks, dur: end, line: { t: S.slice(0, iEnd + 1).map(s => s.t), land: land.slice(0, iEnd + 1) }, map: L?.frames.length > 2 ? { gw: L.gw, gh: L.gh, frames: L.frames.filter((f, i) => f.t <= end + 2 || i === 0) } : null };
}
