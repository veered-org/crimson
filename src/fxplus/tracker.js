// FX Plus tracker: samples the game, derives alerts / recommendations / timers,
// and writes the post-game report + replay-coach notes + scouting records.
import * as C from "./core.js";
import scouting from "./scouting.js";
import gamelog from "./gamelog.js";
import { snapLand, buildStory } from "./story.js";

const HISTORY_KEY = "fxp_history";
const listeners = new Set();
export const onUpdate = fn => listeners.add(fn);

let G = null;               // current game record
let lastState = 0;
let tps = 1000 / 56;        // ticks per second, re-measured live
let tpsRef = null;
let lastReport = null;
let lastStory = null;         // the end-of-game story (map frames are big: kept in memory only, never saved)

export const current = () => G;
export const lastGameReport = () => lastReport;
export const story = () => lastStory;

// spawn memory: where you started on each map and how it went
const SPAWN_KEY = "crimson_spawns";
export function spawnMemory(key) {
    try { return (JSON.parse(localStorage.getItem(SPAWN_KEY) || "{}")[key]) || []; } catch { return []; }
}
function saveSpawn(key, rec) {
    let all = {};
    try { all = JSON.parse(localStorage.getItem(SPAWN_KEY) || "{}") || {}; } catch { }
    all[key] = [rec, ...(all[key] || [])].slice(0, 30);
    localStorage.setItem(SPAWN_KEY, JSON.stringify(all));
}

export function history() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch { return []; }
}
function saveHistory(report) {
    const h = history();
    h.unshift(report);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(h.slice(0, 300)));
}

function newGame() {
    const n = C.maxPlayers();
    G = {
        startedAt: Date.now(), startTick: C.tick(), me: C.me(), n,
        team: C.isTeamGame(), replay: C.isReplay(), single: C.isSingle(),
        humans: C.humans(),
        names: Array.from({ length: n }, (_, p) => C.nameOf(p)),
        samples: [],               // {t, bal: Int32Array, land: Int32Array, rate, soft, attacking}
        attacksBy: new Uint32Array(n), attacksOnMe: new Uint32Array(n), troopsOnMe: new Float64Array(n),
        lastAttacker: new Int32Array(n).fill(-1), lastAttackAt: new Float64Array(n),
        killedBy: new Int32Array(n).fill(-1), deadAt: new Float64Array(n).fill(-1), place: new Uint16Array(n),
        peakLand: new Float64Array(n), aliveCount: 0,
        myLastAttackAt: -1e9, myDeathAt: null,
        feed: [], alerts: [], alertCooldown: new Map(),
        recs: [], neighbors: [], emptyLand: null, timer: null,
        coach: { idleCap: 0, idleSpans: [], unusedLand: 0, losses: [], overcommits: [], oversends: [], bigBoats: [], badBoats: [], joint: [], safeIdle: 0, safeAt: -1, giveTo: "" },
        hits: [], jointUntil: -1, myBoats: [], sentTo: new Map(), boat: null,
        spawnSeen: false,
        firstAttackAt: new Float64Array(n).fill(-1), opening: null,
        log: [],                   // every attack: [t*10, attacker, target (-1 = empty land), troops, % of their troops, % of their cap]
    };
    G.aliveCount = C.alivePlayers().length;
}

const nowSec = () => G ? (Date.now() - G.startedAt) / 1000 : 0;

function pushFeed(kind, text, extra = {}) {
    G.feed.unshift({ t: nowSec(), kind, text, ...extra });
    if (G.feed.length > 200) G.feed.length = 200;
}
// `say` = the short version read aloud (sounds.js); without it the text itself is read
function alert(key, level, text, cooldown = 20, say = "") {
    const t = nowSec();
    if ((G.alertCooldown.get(key) ?? -1e9) + cooldown > t) return;
    G.alertCooldown.set(key, t);
    const a = { t, level, text, key, say };
    G.alerts.unshift(a);
    if (G.alerts.length > 50) G.alerts.length = 50;
    listeners.forEach(fn => fn({ type: "alert", alert: a }));
}

// called from the patched game (every attack launch / reinforcement)
function onAttack(attacker, troops, target) {
    if (!G || !C.inGame()) return;
    const me = C.me(), t = nowSec();
    if (attacker >= G.n) return;
    G.attacksBy[attacker]++;
    if (target < G.n) { G.lastAttacker[target] = attacker; G.lastAttackAt[target] = t; }
    const byBoat = attacker === me && G.landing;
    if (byBoat) { G.landing = false; G.boatHits = (G.boatHits || 0) + 1; }
    if (attacker === me && !byBoat && target < G.n && !C.allied(target, me) && !G.replay) setTimeout(checkOversend, 300, G, troops, target, C.balances()?.[target] || 0);
    if (attacker === me) { G.myLastAttackAt = t; if (target < G.n) (G.myHitAt ||= {})[target] = t; }
    // you just attacked a much stronger player
    if (attacker === me && target < G.n && !C.allied(target, me) && !G.replay && t >= 40) {
        const b = C.balances(), r = (b?.[target] || 0) / Math.max(1, (b?.[me] || 0) + troops);
        if (r >= 1.3) alert("hitstrong:" + target, "high", `Warning: ${G.names[target]} is ${r.toFixed(1)}× stronger`, 30, `Careful: ${G.names[target]} is stronger`);
    }
    if (G.firstAttackAt[attacker] < 0) G.firstAttackAt[attacker] = t;
    if (G.log.length < 60000) {
        const ls = G.samples[G.samples.length - 1];
        const bal = Math.max(1, ls ? ls.bal[attacker] : (C.balances()?.[attacker] || 0) + troops);
        const soft = Math.max(1, C.softCap(attacker) || 1);
        G.log.push([Math.round(t * 10), attacker, target >= G.n ? -1 : target, troops, Math.round(100 * Math.min(1, troops / bal)), Math.round(100 * bal / soft)]);
    }
    const neutral = target >= G.n;
    if (!neutral && attacker !== me && t >= 45 && !G.replay && !C.isBot(attacker) && !C.allied(attacker, me)) setTimeout(checkAllIn, 300, G, attacker, troops, target);
    // joining forces: you and a teammate hitting the same enemy within 15 s (usually a good move)
    if (!neutral && C.allied(attacker, me) && !C.allied(target, me) && !G.replay) {
        G.hits = G.hits.filter(h => t - h.t < 15);
        const partner = G.hits.find(h => h.target === target && (attacker === me ? h.a !== me : h.a === me));
        G.hits.push({ a: attacker, target, t });
        // a teammate opens a real attack on an enemy next to you: prompt you to join in
        if (attacker !== me && t >= 45 && C.alive(me) && !C.pact(target)) {
            const nb = G.neighbors?.find(x => x.p === target && x.border >= 3), tb = C.balances()?.[target] || 0;
            if (nb && troops >= 0.2 * tb) {
                G.joinTarget = { p: target, until: t + 8, ally: attacker };
                alert("join:" + target, "high", `Join: ${G.names[attacker]} is hitting ${G.names[target]}. Hit them now.`, 30, `Attack ${G.names[target]} now`);
            }
        }
        if (partner) {
            const ally = attacker === me ? partner.a : attacker, j = G.coach.joint, last = j[j.length - 1];
            G.jointUntil = t + 20;
            if (!last || last.target !== G.names[target] || t - last.t > 20) j.push({ t, target: G.names[target], ally: G.names[ally] });
        }
    }
    if (target === me && !C.allied(attacker, me)) {
        (G.incoming ||= []).push({ a: attacker, troops, at: performance.now() });
        if (G.incoming.length > 20) G.incoming.shift();
        G.attacksOnMe[attacker]++;
        G.troopsOnMe[attacker] += troops;
        const myBal = C.balances()[me] || 1, ratio = troops / myBal;
        const lvl = ratio >= 0.5 ? "high" : ratio >= 0.2 ? "mid" : "low";
        alert("inc" + attacker, lvl, `${G.names[attacker]} is attacking you with ${C.fmt(troops)} (${Math.round(ratio * 100)}% of your troops)`, 8, `${G.names[attacker]} is attacking you with ${C.sayNum(troops)}`);
    }
    if (troops >= 5000 || target === me || attacker === me)
        pushFeed("attack", neutral ? `${G.names[attacker]} → empty land (${C.fmt(troops)})` : `${G.names[attacker]} → ${G.names[target] ?? "?"} (${C.fmt(troops)})`, { a: attacker, b: neutral ? -1 : target });
}

/* ---------- boats, and sends that were bigger than needed ---------- */
const attackPct = () => window.__fx?.keybindFunctions?.getAbsolute?.() || 0;
const strongestNear = except => (G.neighbors || []).reduce((m, n) => !n.ally && n.p !== except && n.border >= 3 && !C.pact(n.p) && (!m || n.bal > m.bal) ? n : m, null);

// Runs a moment after one of your land sends: 40%+ of your troops, and either home was left open or the target needed far less.
// Not counted: joining a teammate, answering an all-in, and the land-grab minute.
function checkOversend(game, troops, target, theirs) {
    if (game !== G || !C.inGame()) return;
    const t = nowSec(), me = C.me(), left = C.balances()?.[me] || 0, pct = Math.round(100 * troops / Math.max(1, troops + left));
    if (t < OPENING_SEC || pct < 40 || t < G.jointUntil || (G.allIn?.p === target && t < G.allIn.until + 3)) return;
    const list = G.coach.oversends, last = list[list.length - 1], near = strongestNear(target);
    if (last && t - last.t < 15) return;
    const open = near && left < 0.5 * near.bal, over = theirs > 0 && troops > 3 * theirs;
    if (open || over) list.push({ t, pct, troops, left, who: G.names[target], theirs, near: open ? near.name : null, nearBal: open ? near.bal : 0 });
}

// called from the patched game: a boat leaves (target = who holds the landing spot; G.n or more = empty land, -1 = none)
function onBoat(player, troops, target) {
    try {
        if (!G || player !== C.me() || !C.inGame() || G.replay) return;
        const t = nowSec(), left = C.balances()?.[player] || 0, pct = Math.round(100 * troops / Math.max(1, troops + left));
        G.myBoats.push({ t, target, troops, landed: false });
        if (target >= 0 && target < G.n && C.allied(target, player)) return;      // troops for a teammate
        const near = strongestNear(-1), foe = target >= 0 && target < G.n, name = foe ? G.names[target] : "empty land";
        const r = foe ? (C.balances()[target] || 0) / Math.max(1, left + troops) : 0;
        // with nobody next door there is less to guard, so a bigger boat is fine
        const big = pct >= (near ? 30 : 60);
        if (big) G.coach.bigBoats.push({ t, pct, troops, left, name });
        if (r >= 1.3) alert("hitstrong:" + target, "high", `Boat warning: ${name} is ${r.toFixed(1)}× stronger`, 30, `Careful: ${name} is stronger`);
        else if (big) alert("bigboat", "mid", `Big boat: ${pct}% of your troops, ${C.fmt(left)} left at home`, 20);
    } catch (e) { console.error("[fxplus boat]", e); }
}

// your land within r px of a map pixel
function mineAround(px, r) {
    const d = C.pixels(), v = C.view(), me = C.me();
    if (!d || !v) return 0;
    const x0 = px % v.w, y0 = (px / v.w) | 0;
    let n = 0;
    for (let y = Math.max(0, y0 - r); y <= Math.min(v.h - 1, y0 + r); y++) for (let x = Math.max(0, x0 - r); x <= Math.min(v.w - 1, x0 + r); x++) {
        const q = (y * v.w + x) * 4;
        if (C.isOwned(d, q) && C.ownerOf(d, q) === me) n++;
    }
    return n;
}
// a boat lands and starts its attack: 20 s later, see how much land it holds there
function onBoatLand(player, troops, target, px) {
    try {
        if (!G || player !== C.me() || !C.inGame() || G.replay) return;
        const b = G.myBoats.find(x => !x.landed && x.target === target) || G.myBoats.find(x => !x.landed);
        if (b) b.landed = true;
        G.landing = true;                                                         // the attack event that follows is this boat, not a land send
        const game = G, t = nowSec(), foe = target < G.n, bal = C.balances(), land = C.lands();
        const den = foe ? bal[target] / Math.max(1, land[target]) : 0, ratio = foe ? bal[target] / Math.max(1, bal[player] + troops) : 0;
        const r = Math.max(12, Math.min(60, Math.round(Math.sqrt(troops / 2) / 1.5) + 8)), before = mineAround(px, r);
        const expected = Math.min(troops / (2 + den), 0.5 * (2 * r + 1) ** 2);
        setTimeout(() => {
            if (game !== G || !C.inGame() || !C.alive(player)) return;
            const gained = Math.max(0, mineAround(px, r) - before);
            if (troops >= 200 && gained < 0.15 * expected) G.coach.badBoats.push({ t, troops, gained, ratio, name: foe ? G.names[target] : "empty land" });
        }, 20000);
    } catch (e) { console.error("[fxplus boat]", e); }
}

// Water around your coast, out to what a boat covers in about 14 s: the nearest landing spot of every player and every
// piece of empty land you don't touch. Then the best one for E: usually a weak bot.
const BOAT_SECS = 14, BOAT_PX = 130;
let seaSeen = null, seaQ = null, seaDist = null;
function scanShores(me, maxPx = BOAT_PX) {
    const d = C.pixels(), v = C.view(), coast = window.__fxCoast?.(me);
    if (!d || !v || !coast?.length) return null;
    const N = v.w * v.h, off = [-v.w, 1, v.w, -1], found = new Map();
    if (seaSeen?.length !== N) { seaSeen = new Uint8Array(N); seaQ = new Int32Array(N); seaDist = new Uint8Array(N); } else seaSeen.fill(0);
    let head = 0, tail = 0;
    for (let i = 0; i < coast.length; i++) for (const o of off) {
        const q = (coast[i] >> 2) + o;
        if (q >= 0 && q < N && !seaSeen[q] && C.isWater(d, q * 4)) { seaSeen[q] = 1; seaDist[q] = 1; seaQ[tail++] = q; }
    }
    const el = G.emptyLand;
    while (head < tail) {
        const c = seaQ[head++], s = seaDist[c];
        for (const o of off) {
            const q = c + o, f = q * 4;
            if (q < 0 || q >= N) continue;
            if (C.isWater(d, f)) { if (s < maxPx && !seaSeen[q]) { seaSeen[q] = 1; seaDist[q] = s + 1; seaQ[tail++] = q; } continue; }
            let key = null;
            if (C.isOwned(d, f)) { const p = C.ownerOf(d, f); if (p !== me) key = p; }
            else if (C.isNeutral(d, f) && el) { const id = el.cell[((q / v.w / el.k) | 0) * el.gw + (((q % v.w) / el.k) | 0)]; if (id > 0) key = "e" + id; }
            if (key !== null && !found.has(key)) found.set(key, { px: q, steps: s });
        }
    }
    return found;
}
let shoreAt = 0;
function findBoat(me, bal, land) {
    if (C.isZombie() || G.replay || nowSec() < 10 || !window.__fxBoat || !window.__fxCanBoat?.(me)) { G.boat = null; return; }
    const now = performance.now();
    if (now - shoreAt < 2500 && G.boat && boatOk(G.boat)) return;
    if (now - shoreAt < 2500 && !G.boat) return;
    shoreAt = now;
    G.boat = null;
    const found = scanShores(me);
    if (!found) return;
    const lands = C.lands(), bals = C.balances(), myDen = bal / Math.max(1, land), t = Math.max(60, 0.1 * bal);
    const pxPerSec = (250000 + Math.min(20 * t, 300000) + Math.min(t / 8, 50000)) / 65535 / 16 * tps;   // the game's boat speed
    let best = null;
    for (const [key, f] of found) {
        const eta = 0.85 * f.steps / pxPerSec;                                    // steps go square by square, boats cut corners
        if (eta > BOAT_SECS) continue;
        let c;
        if (typeof key === "string") {
            const comp = G.emptyLand.comps.find(x => "e" + x.id === key);
            if (!comp || comp.touchesMe || comp.px < Math.max(300, 0.05 * land)) continue;
            c = { p: -1, name: "empty land", den: C.NEUTRAL_COST, size: comp.px, rank: 1 };
        } else {
            const den = bals[key] / Math.max(1, lands[key]), bot = C.isBot(key);
            if (C.allied(key, me) || C.pact(key) || G.neighbors.some(n => n.p === key && n.border >= 3)) continue;
            if (lands[key] < Math.max(150, 0.03 * land) || bals[key] > (bot ? 0.5 : 0.3) * bal || (!bot && den > 0.5 * myDen)) continue;
            c = { p: key, name: G.names[key], den, size: lands[key], rank: bot ? 1 : 0.4 };
        }
        Object.assign(c, { px: f.px, eta });
        c.score = c.rank * Math.sqrt(Math.min(c.size, land)) / ((1 + c.den) * (1 + eta / 8));
        if (boatOk(c) && (!best || c.score > best.score)) best = c;
    }
    G.boat = best;
}
// Empty islands a boat can reach (about 25 s of sailing), nearest first: [{ px, steps, size, cells }]. For the R key.
const ISLAND_PX = 240, ISLAND_MIN = 60;
function emptyIslands() {
    const me = C.me();
    if (!G || !window.__fxCanBoat?.(me)) return [];
    const el = G.emptyLand = analyzeEmptyLand(me), found = el && scanShores(me, ISLAND_PX);
    if (!found) return [];
    const size = new Map(), mine = new Set(el.touching);
    for (const id of el.cell) if (id > 0) size.set(id, (size.get(id) || 0) + el.k * el.k);
    const W = C.view().w, idAt = px => el.cell[((px / W / el.k) | 0) * el.gw + (((px % W) / el.k) | 0)];
    return [...found].filter(([key]) => typeof key === "string").map(([key, f]) => ({ ...f, id: +key.slice(1) }))
        .filter(x => !mine.has(x.id) && size.get(x.id) >= ISLAND_MIN)
        .map(x => ({ ...x, size: size.get(x.id), has: px => idAt(px) === x.id }))
        .sort((a, b) => a.steps - b.steps);
}
// still held by the same owner, and nothing of yours on the way there already
function boatOk(b) {
    const d = C.pixels(), f = b.px * 4, me = C.me();
    if (b.p < 0 ? !C.isNeutral(d, f) : !(C.isOwned(d, f) && C.ownerOf(d, f) === b.p)) return false;
    const t = nowSec(), key = b.p < 0 ? G.n : b.p;
    if (G.myBoats.some(x => !x.landed && t - x.t < 40 && (x.target >= G.n ? G.n : x.target) === key)) return false;
    return !(b.p >= 0 && alreadyHitting(b.p)) && t - (G.sentTo.get("boat" + key) ?? -9) > 2;
}
/** you already have an attack on p (or just ordered one: the game takes a moment to start it) */
function alreadyHitting(p) { return nowSec() - (G.sentTo.get(p) ?? -9) < 1.5 || C.attackingWith(C.me(), p) > 0; }
const noteSent = key => G?.sentTo.set(key, nowSec());

/** who Space attacks: looked up at the key press. The marked best target if it still touches you, else the best enemy next
 *  to you; one you are not attacking yet comes first, but with nobody else left it is sent more troops. null = no enemy next to you */
function attackTarget() {
    const me = C.me(), nb = G && analyzeBorder(me);
    if (!nb) return null;
    const bals = C.balances(), lands = C.lands(), mine = bals[me];
    const list = [...nb.shared].filter(([p]) => p !== me && C.alive(p) && !C.allied(p, me) && !C.pact(p))
        .map(([p, border]) => ({ p, busy: alreadyHitting(p), sc: border / (1 + bals[p] / Math.max(1, lands[p])) * (bals[p] < mine ? 2 : 0.5) + (p === G.bestTarget ? 1e6 : 0) }))
        .sort((a, b) => a.busy - b.busy || b.sc - a.sc);
    return list[0]?.p ?? null;
}

/** your land touches p's land right now */
const touches = p => !!analyzeBorder(C.me())?.shared.has(p);
/** the empty land at pixel px is connected by land to yours */
function touchesEmpty(px) {
    const d = C.pixels(), v = C.view(), me = C.me();
    if (!d || !v || !C.isNeutral(d, px * 4)) return false;
    const W = v.w, N = W * v.h, off = [1, -1, W, -W], seen = new Uint8Array(N), queue = new Int32Array(N);
    let head = 0, tail = 0;
    seen[px] = 1; queue[tail++] = px;
    while (head < tail) {
        const c = queue[head++];
        for (const o of off) {
            const q = c + o;
            if (q < 0 || q >= N || seen[q]) continue;
            if (C.isOwned(d, q * 4)) { if (C.ownerOf(d, q * 4) === me) return true; }
            else if (C.isNeutral(d, q * 4)) { seen[q] = 1; queue[tail++] = q; }
        }
    }
    return false;
}

// Who E goes for while you are already fighting a player: add to that fight, or open another one?
// 1-1 (23,000 back-to-back sends in your 78 saved games, land 20 s later): adding to the same player beat opening a second
// front on another player (about 9 points more land), most of all in even fights. Two exceptions did better than adding on:
//  - a weak bot next door (handled after this: +26% land in even fights, against -1% for adding on);
//  - when they are already well below you (under 80% of your troops), a player next door who is much thinner (+15% against +8%).
// Bots are the other way round: a second send at the same bot adds little, so E moves on (alreadyHitting).
// A correlation, not proof. Returns the player to hit, or null when you are in no fight.
const FIGHT_SECS = 10;
function mainFight(targets, bal) {
    const t = nowSec(), me = C.me(), at = p => G.myHitAt?.[p] ?? -1e9;
    const cur = targets.filter(n => !C.isBot(n.p) && (t - at(n.p) < FIGHT_SECS || (at(n.p) > 0 && C.attackingWith(me, n.p) > 0)))
        .sort((a, b) => at(b.p) - at(a.p))[0];
    if (!cur) return null;
    if (cur.bal < 0.8 * bal) {
        const thin = targets.filter(n => n.p !== cur.p && !C.isBot(n.p) && n.border >= 3 && n.bal < bal && n.den < 0.7 * cur.den)
            .sort((a, b) => b.border / (1 + b.den) - a.border / (1 + a.den))[0];
        if (thin) return thin.p;
    }
    return cur.p;
}
/** E would add troops to a fight you are already in (the panel says so) */
const addingTo = p => p != null && !C.isBot(p) && alreadyHitting(p);

/** what the expand / attack key would do right now: { kind: "expand" | "attack" | "boat" | "wait" | "none", p, boat } */
function nextMove() {
    if (!G) return { kind: "none" };
    const busy = p => p != null && C.isBot(p) && alreadyHitting(p);
    if (busy(G.bestTarget)) buildRecommendations();                              // that bot is taken care of: pick again now
    const me = C.me(), bals = C.balances(), lands = C.lands(), t = G.bestTarget != null && C.alive(G.bestTarget) && !busy(G.bestTarget) ? G.bestTarget : null;
    if (G.expand && !(t != null && G.preferAttack)) return { kind: "expand" };
    const joining = G.joinTarget?.p === t && nowSec() < G.joinTarget.until;
    const boat = G.boat && boatOk(G.boat) ? G.boat : null, tooBig = attackPct() > 0.305 && !!strongestNear(-1);
    const weakBoat = !boat || boat.p < 0 || C.isBot(boat.p);            // a boat to another player is a second front: not while fighting one
    const better = t == null || (!G.preferAttack && !joining && (t !== G.fight || weakBoat) && !C.isBot(t) && (bals[t] > 0.8 * bals[me] || bals[t] / lands[t] > 2 * (1 + (boat?.den ?? 0))));
    if (boat && better && !tooBig) return { kind: "boat", boat };
    if (t != null) return { kind: "attack", p: t };
    return G.botsBusy || boat ? { kind: "wait", boat } : { kind: "none" };
}

// An enemy player next to you just sent nearly everything: their land is open for a few seconds (12-14: in 44 games,
// players who sent 70%+ lost over a fifth of their land within 25 s 62% of the time, against 8% after small sends;
// all four kills in the 12-14 win came right after one). Runs 0.3 s after the launch, once the troops have left.
const ALLIN_PCT = 0.7, ALLIN_SECS = 8;
function checkAllIn(game, p, troops, target) {
    if (game !== G || !C.inGame()) return;
    const me = C.me(), b = C.balances();
    if (!b || !C.alive(me) || !C.alive(p) || C.pact(p)) return;
    const mine = b[me] || 0, left = b[p] || 0, frac = troops / Math.max(1, troops + left);
    if (frac < ALLIN_PCT || troops < 0.25 * mine || left > 0.5 * mine) return;
    if (target === me && troops > mine) return;                       // too much to answer: the incoming warning covers it
    if (!G.neighbors?.some(n => n.p === p && n.border >= 3)) return;
    const t = nowSec(), pct = Math.round(100 * frac);
    G.allIn = { p, pct, at: t, until: t + ALLIN_SECS, onMe: target === me };
    G.bestTarget = p; G.preferAttack = true;
    alert("allin:" + p, "high", `${G.names[p]} just sent ${pct}%${target === me ? " at you" : ""}: good time to attack them`, 12, `Attack ${G.names[p]} now`);
}
// the all-in to answer right now, if any (gone once you have hit them, or after a few seconds)
function allInNow() {
    const a = G?.allIn;
    if (!a || nowSec() >= a.until || !C.alive(a.p) || (G.myHitAt?.[a.p] ?? -1) >= a.at) return null;
    return a;
}

/* ---------- map analysis ---------- */

// neighbors of player p: shared border length per owner + neutral border count
function analyzeBorder(p) {
    const d = C.pixels(), b = C.borders(p), v = C.view();
    if (!d || !b || !v) return null;
    const W = v.w, off = [-4 * W, 4, 4 * W, -4];
    const shared = new Map();
    let neutral = 0;
    const step = Math.max(1, Math.floor(b.length / 20000));
    for (let i = 0; i < b.length; i += step) {
        const fP = b[i];
        for (let k = 0; k < 4; k++) {
            const q = fP + off[k];
            if (C.isNeutral(d, q)) { neutral += step; break; }
            if (C.isOwned(d, q)) {
                const o = C.ownerOf(d, q);
                if (o !== p) shared.set(o, (shared.get(o) || 0) + step);
            }
        }
    }
    return { shared, neutral, borderLen: b.length };
}

// connected regions of empty land on a coarse grid
function analyzeEmptyLand(me) {
    const d = C.pixels(), v = C.view();
    if (!d || !v) return null;
    const W = v.w, H = v.h;
    const k = Math.max(1, Math.ceil(Math.sqrt(W * H / 200000)));
    const gw = Math.ceil(W / k), gh = Math.ceil(H / k);
    const cell = new Int32Array(gw * gh);           // -1 neutral unlabeled, 0 other, >0 component id
    const mine = new Uint8Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
        const x = Math.min(W - 1, gx * k), y = Math.min(H - 1, gy * k), fP = (y * W + x) * 4;
        const i = gy * gw + gx;
        if (C.isNeutral(d, fP)) cell[i] = -1;
        else if (C.isOwned(d, fP) && C.ownerOf(d, fP) === me) mine[i] = 1;
    }
    const comps = [];
    const stack = new Int32Array(gw * gh);
    for (let i = 0; i < cell.length; i++) {
        if (cell[i] !== -1) continue;
        const id = comps.length + 1;
        let sp = 0, size = 0, sx = 0, sy = 0, touchesMe = false;
        stack[sp++] = i; cell[i] = id;
        while (sp) {
            const c = stack[--sp], cx = c % gw, cy = (c - cx) / gw;
            size++; sx += cx; sy += cy;
            const nb = [cx > 0 ? c - 1 : -1, cx < gw - 1 ? c + 1 : -1, cy > 0 ? c - gw : -1, cy < gh - 1 ? c + gw : -1];
            for (const n of nb) {
                if (n < 0) continue;
                if (mine[n]) touchesMe = true;
                if (cell[n] === -1) { cell[n] = id; stack[sp++] = n; }
            }
        }
        comps.push({ id, px: size * k * k, x: (sx / size) * k, y: (sy / size) * k, touchesMe });
    }
    const total = comps.reduce((s, c) => s + c.px, 0);
    const touching = comps.filter(c => c.touchesMe).map(c => c.id);
    const nextToMe = comps.filter(c => c.touchesMe).reduce((s, c) => s + c.px, 0);
    comps.sort((a, b) => b.px - a.px);
    return { k, gw, gh, cell, mine, comps: comps.filter(c => c.px >= 64 * k * k || c.touchesMe).slice(0, 40), total, nextToMe, touching, at: Date.now() };
}

/* ---------- timers & recommendations ---------- */

// Ticks until your troops reach peak interest, copying the game's own income step by step:
//  - interest on ticks ending in 9: max(1, rate × troops / 10000), where rate = the land-share base rate,
//    raised early on to 100 × (13440 − 6 × tick) / 1920 until tick 1920 (that boost falls every tick);
//  - land income (your land in troops) on ticks ending in 99, after the interest.
// Exact to the tick, so it counts down 1 per tick instead of jumping by 10s.
const gdiv = (a, b) => Math.floor((a + 0.5) / b);
function ticksToCap(p, frac = 1) {
    const bal0 = C.balances()[p], land = C.lands()[p], soft = C.softCap(p) * frac, now = C.tick(), rateNow = C.interestRate(p);
    if (bal0 >= soft) return 0;
    const boost = T => T < 1920 ? gdiv(100 * (13440 - 6 * T), 1920) : 0;
    let base = window.__fxBase?.(p);
    if (!(base >= 0)) base = rateNow;                      // hook missing: assume today's rate holds
    const model = T => Math.min(Math.max(Math.max(boost(T), base), 0), 700);
    const k = model(now) > 0 ? rateNow / model(now) : 1;   // custom-income games scale the rate
    let bal = bal0, T = now + 1 + (19 - ((now + 1) % 10)) % 10;   // next tick ending in 9
    for (; T < now + 40000; T += 10) {
        bal += Math.max(1, Math.floor(Math.min(700, Math.floor(model(T) * k)) * bal / 1e4));
        if (T % 100 === 99) bal += land;
        if (bal >= soft) return T - now;
    }
    return Infinity;
}
function secondsToCap(p, frac) { return ticksToCap(p, frac) / tps; }

// best teammate to send troops to (re-checked every 3 s; border scans only for the 6 biggest teammates)
let mateCache = { t: -1e9, v: null };
function pickTeammate(me) {
    const now = performance.now();
    if (now - mateCache.t < 3000 && mateCache.v && C.alive(mateCache.v.p)) return mateCache.v;
    const lands = C.lands(), bals = C.balances(), d = window.__fxAtkData;
    const mates = C.alivePlayers().filter(p => p !== me && C.allied(p, me)).sort((a, b) => lands[b] - lands[a]);
    if (!mates.length) return null;
    const incoming = new Map(), outgoing = new Map(), outTarget = new Map();
    if (d) for (const p of C.alivePlayers()) {
        const n = d.count(p);
        for (let i = 0; i < n; i++) {
            const t = d.target(p, i), tr = d.troops(p, i);
            if (t >= G.n) continue;                                   // empty land
            if (C.allied(t, me) && !C.allied(p, me)) incoming.set(t, (incoming.get(t) || 0) + tr);
            if (C.allied(p, me) && !C.allied(t, me) && p !== me) { outgoing.set(p, (outgoing.get(p) || 0) + tr); outTarget.set(p, t); }
        }
    }
    let best = null;
    mates.forEach((m, rank) => {
        const bal = Math.max(1, bals[m]), inc = incoming.get(m) || 0, out = outgoing.get(m) || 0;
        let score = 0.3 * (1 - rank / mates.length), why = "strongest teammate";
        const need = inc / bal;
        if (need >= 0.3) { score += 3 + Math.min(need, 2); why = `under attack: ${C.fmt(inc)} troops coming`; }
        else if (out > 0) { score += 1.5; why = `attacking ${C.nameOf(outTarget.get(m))}`; }
        else if (rank < 6) {
            const nb = analyzeBorder(m), myDen = lands[m] ? bals[m] / lands[m] : 0;
            let weak = null;
            if (nb) for (const [o, border] of nb.shared) {
                if (o >= G.n || C.allied(o, me) || border < 3 || !lands[o]) continue;
                if (bals[o] / lands[o] < myDen * 0.7 && (!weak || bals[o] < bals[weak])) weak = o;
            }
            if (weak != null) { score += 1; why = `next to a weak enemy, ${C.nameOf(weak)}`; }
        }
        if (!best || score > best.score) best = { p: m, score, why };
    });
    mateCache = { t: now, v: best };
    return best;
}

// ---------- alliances (non-aggression pacts) ----------
// The game: a pact forms when both ask; it ends the moment either attacks the other. Advice follows your own
// strategy: a pact with a strong neighbor frees troops; one with your easiest target rules out cheap land;
// and the leader gains most from pacts, since in the end the strongest wins.
const fmtR = r => `${r >= 10 ? Math.round(r) : r.toFixed(1)}× ${r < 1 ? "weaker" : "stronger"}`;
function alliances(me, bal, land, nb) {
    const t = nowSec(), lands = C.lands(), bals = C.balances();
    let leader = -1, total = 0;
    for (let p = 0; p < G.n; p++) { total += lands[p] || 0; if (p < G.humans && lands[p] > 0 && (leader < 0 || lands[p] > lands[leader])) leader = p; }
    const near = p => nb.find(n => n.p === p && n.border >= 3), rel = p => (bals[p] || 0) / Math.max(1, bal);
    const now = new Map();
    for (let p = 0; p < G.n; p++) { if (p === me || !(lands[p] > 0)) continue; const s = C.pactState(p); if (s) now.set(p, s); }
    const was = G.pacts || new Map();
    for (const [p, s] of now) {
        if (was.get(p) === s) continue;
        const name = G.names[p], r = rel(p), nx = near(p), where = nx ? ", next door" : "";
        if (s === "pact") {
            (G.pactLog ||= []).push({ t, p, name });
            alert("pact:" + p, "low", `Pact with ${name} (${fmtR(r)}${where}). Attacking them ends it.`, 5);
        } else {
            const adv = p === leader && lands[p] > 1.3 * land ? "they lead the map, and a pact helps the leader most"
                : nx && r >= 1.2 ? "accepting secures that border"
                : nx && G.bestTarget === p ? "they're your best target right now; a pact rules them out"
                : nx && r <= 0.6 ? "they're weaker; a pact rules out easy land"
                : nx ? "a pact frees troops from that border" : "not next to you, so little changes either way";
            alert("offer:" + p, "high", `${name} offers a pact (${fmtR(r)}${where}): ${adv}.`, 30, `${name} offers a pact`);
        }
    }
    for (const [p, s] of was) if (s === "pact" && now.get(p) !== "pact" && lands[p] > 0) {
        const byMe = t - (G.myHitAt?.[p] ?? -99) < 3;
        alert("pactend:" + p, "mid", byMe ? `Pact with ${G.names[p]} ended: attacking them breaks it.` : `Pact with ${G.names[p]} ended.`, 10);
    }
    G.pacts = now;
    // a pact partner pulling ahead
    if (leader >= 0 && now.get(leader) === "pact" && t >= 90 && lands[leader] > 1.5 * land)
        alert("pactlead:" + leader, "mid", `Pact partner ${G.names[leader]} leads the map (${Math.round(100 * lands[leader] / Math.max(1, total))}% of the land). The pact keeps them safe from you.`, 180);
    // "X suggests you attack Y": if Y is next to you, E hits them for the next 10 s
    const asks = C.jointAsks(G.n), seen = G.askSeen ||= new Set();
    for (const q of asks.at) {
        if (seen.has(q) || q === me || C.allied(q, me) || now.get(q) === "pact" || !(lands[q] > 0)) continue;
        seen.add(q);
        const from = asks.from.filter(x => x !== me && x !== q).map(x => G.names[x]).slice(0, 2).join(" and ") || "A player";
        const nx = near(q), r = rel(q);
        if (nx) G.joinTarget = { p: q, until: t + 10, ally: asks.from[0] ?? -1 };
        alert("ask:" + q, nx ? "high" : "mid", `${from} suggests attacking ${G.names[q]} (${fmtR(r)})${nx ? ": next door, E hits them" : ", not next to you"}.`, 30, `Attack ${G.names[q]}: teammate asks`);
    }
    for (const q of [...seen]) if (!asks.at.includes(q)) seen.delete(q);
}

const EXPAND_FILL = 0.5;      // expand from this share of peak troops on
function buildRecommendations() {
    const me = C.me(), bal = C.balances()[me], land = C.lands()[me];
    const soft = C.softCap(me), hard = C.hardCap(me), rate = C.interestRate(me);
    const recs = [];
    G.bestTarget = null;
    G.bestTargetPct = null;
    const nb = G.neighbors;
    const hostile = nb.filter(n => !n.ally);
    const foes = hostile.filter(n => !C.pact(n.p));      // never suggest attacking a pact partner
    const targets = foes.filter(n => !(C.isBot(n.p) && alreadyHitting(n.p)));   // one attack per bot: a second one adds nothing
    G.botsBusy = targets.length < foes.length;
    const biggestThreat = hostile.reduce((m, n) => Math.max(m, C.pact(n.p) ? 0.3 * n.bal : n.bal), 0);   // a pact partner can still break it, but rarely does
    const reserve = Math.min(bal * 0.6, biggestThreat * 0.5);
    const spare = Math.max(0, bal - reserve);
    const fill = soft > 0 ? bal / soft : 0;
    const t2cap = secondsToCap(me);
    G.timer = { fill, soft, hard, rate, secondsToCap: t2cap, ticksToCap: ticksToCap(me), capped: bal >= soft };

    // expansion into empty land
    const el = G.emptyLand, nextToMe0 = el?.nextToMe ?? 0;
    // a few stray pixels of empty land (behind water, inside your border) don't count as room to expand;
    // from 45 s it has to be worth it (8% of your land), else it's time to attack players. The game's own check decides
    // whether there is anything to expand into at all.
    const tNow = nowSec(), minRoom = tNow >= 45 ? Math.max(60, 0.08 * (land || 0)) : Math.max(20, 0.005 * (land || 0));
    const nextToMe = nextToMe0 >= minRoom && C.canExpand(me) !== false ? nextToMe0 : 0;
    G.expand = null;
    if (nextToMe > 0) {
        const cost = nextToMe * C.NEUTRAL_COST;
        const pct = Math.min(100, Math.max(5, Math.round(100 * Math.min(spare, cost) / Math.max(bal, 1))));
        if (fill >= 0.95 || rate < 150) {
            G.expand = { now: true, pct, px: nextToMe, cost };
            recs.push({ level: "go", text: `Expand now: send ~${pct}% at the empty land (${C.fmt(nextToMe)} px next to you, about ${C.fmt(cost)} troops)` });
        } else if (fill >= EXPAND_FILL) {
            G.expand = { now: true, pct, px: nextToMe, cost };
            recs.push({ level: "go", text: `Good time to expand: ~${pct}% at the empty land (${C.fmt(nextToMe)} px). Land raises your cap and income.` });
        } else {
            const wait = secondsToCap(me, EXPAND_FILL);            // the same point the line above turns to "expand now"
            G.expand = { now: false, wait, px: nextToMe, cost };
            recs.push({ level: "wait", text: `Let troops grow ${isFinite(wait) ? C.fmtTime(wait) : "a bit"}, then expand into the ${C.fmt(nextToMe)} px of empty land` });
        }
    } else if (el && el.total > 0) {
        recs.push({ level: "info", text: `No empty land touches you. ${C.fmt(el.total)} px of empty land is left on the map.` });
    }

    // interest
    if (bal >= hard && hard > 0) recs.push({ level: "go", text: `Troops are at the cap (150%, ${C.fmt(hard)}): they can't grow any more. Good time to spend them.` });
    else if (bal >= soft) recs.push({ level: "go", text: `Past peak interest (${Math.round(fill * 100)}%): interest falls above ${C.fmt(soft)}; the cap is ${C.fmt(hard)} (150%). Good time to spend them.` });

    // safe at the back: no enemies and no empty land next to you, troops piling up → send them to the teammate who needs them most:
    // under heavy attack first, then one in the middle of an attack, then one next to a weak enemy, else the strongest
    G.giveTo = null;
    if (C.isTeamGame() && !hostile.length && !nextToMe && fill >= 0.7) {
        const pick = pickTeammate(me);
        if (pick) {
            G.giveTo = pick.p;
            recs.unshift({ level: "go", text: `No enemies next to you and you're at ${Math.round(fill * 100)}% of peak interest: send troops to ${C.nameOf(pick.p)} (${pick.why}).` });
        }
    }

    // attack target
    if (!nextToMe && targets.length) {
        const myDen = land ? bal / land : 0;
        const ranked = targets.map(n => ({ ...n, score: n.border / (1 + n.den) * (n.bal < bal ? 2 : 0.5) })).sort((a, b) => b.score - a.score);
        const best = ranked[0];
        if (best && best.bal < spare * 1.2) {
            G.bestTarget = best.p;
            G.bestTargetPct = Math.min(100, Math.max(5, Math.round(100 * Math.min(spare, best.bal * 1.3 + best.border * best.den * 0.2) / Math.max(bal, 1))));
            const pct = Math.min(100, Math.max(10, Math.round(100 * Math.min(spare, best.bal * 1.3 + best.border * best.den * 0.2) / Math.max(bal, 1))));
            recs.push({ level: "go", text: `Best target: ${best.name}: ${best.den.toFixed(1)} troops/px vs your ${myDen.toFixed(1)}, ${C.fmt(best.border)} px of border. Try ~${pct}%.` });
        } else if (best) {
            recs.push({ level: "wait", text: `Every neighbor is too strong to attack right now. Hold, and let interest work (${isFinite(t2cap) ? C.fmtTime(t2cap) + " to peak interest" : "growing"}).` });
        }
    }

    // always mark a best target among hostile neighbours (weak, long shared border)
    if (G.bestTarget == null && targets.length) {
        // while a bot is being taken, don't move E on to someone stronger
        const ranked = targets.filter(n => n.border >= 3 && (!G.botsBusy || n.bal < 0.8 * bal)).map(n => ({ n, sc: n.border / (1 + n.den) * (n.bal < bal ? 2 : 0.5) })).sort((a, b) => b.sc - a.sc);
        if (ranked[0]) G.bestTarget = ranked[0].n.p;
    }

    // already fighting a player: stay on them (see mainFight)
    G.fight = C.isZombie() ? null : mainFight(targets, bal);
    if (G.fight != null) {
        G.bestTarget = G.fight;
        const at = recs.findIndex(r => r.text.startsWith("Best target:"));
        if (at >= 0) recs.splice(at, 1);
        recs.push({ level: "go", text: `${addingTo(G.fight) ? "Stay on" : "Next"}: ${G.names[G.fight]}. Adding to one fight usually takes more land than opening a second one.` });
    }

    // a weak bot next to you costs about as much per px as empty land (2) and doesn't run out: from 45 s, hit it
    // instead of expanding into what's left (bots take land from you, empty land doesn't, so this also clears a threat)
    G.preferAttack = false;
    if (nowSec() >= 45) {
        const bot = targets.filter(n => C.isBot(n.p) && n.border >= 3 && n.den <= 1.5 * C.NEUTRAL_COST && n.bal < bal)
            .sort((a, b) => a.den - b.den || b.border - a.border)[0];
        if (bot && (!G.expand || (G.emptyLand?.nextToMe || 0) < 0.25 * (land || 1))) { G.bestTarget = bot.p; G.preferAttack = true; }
    }

    if (!G.replay && !C.isZombie()) alliances(me, bal, land, nb);

    // a teammate just opened on an enemy next to you: that's the target for the next few seconds
    if (G.joinTarget && nowSec() < G.joinTarget.until && targets.some(n => n.p === G.joinTarget.p)) G.bestTarget = G.joinTarget.p;

    // someone next to you just went all-in: hit them first
    const open = allInNow();
    if (open && targets.some(n => n.p === open.p)) { G.bestTarget = open.p; G.preferAttack = true; }

    // nothing to expand into: is a boat worth it?
    if (!G.expand) findBoat(me, bal, land); else G.boat = null;
    if (G.boat) recs.push({ level: "info", text: `Boat option: ${G.boat.name}${G.boat.p >= 0 ? ` (${G.boat.den.toFixed(1)} troops/px)` : ""}, about ${Math.max(1, Math.round(G.boat.eta))} s away.` });

    // defense reminder
    const danger = foes.filter(n => n.bal > bal * 1.2 && n.border > 0).sort((a, b) => b.bal - a.bal)[0];
    if (danger) recs.push({ level: "warn", text: `Keep about ${C.fmt(reserve)} back: ${danger.name} has ${(danger.bal / Math.max(bal, 1)).toFixed(1)}× your troops on your border` });

    // 12-10 (your games): big + thin right after the opening is what got you eliminated, not the opening itself.
    // Thin = your troops per px well under your neighbours' (or everyone's) while you are one of the biggest.
    G.thin = false;
    const t = nowSec();
    // end of the opening: slow down for ~20 s so troops catch up with all that new land
    G.slowDown = t >= 60 && t < 80 && !G.replay;
    if (t >= 60 && t < 65 && !G.replay) alert("slow60", "high", "1 minute: a good moment to slow down and let troops build for about 20 s.", 999, "Slow down expansion");
    if (t >= 50 && land > 0 && !G.replay) {
        const lands = C.lands(), bals = C.balances();
        const others = [];
        for (let p = 0; p < G.humans; p++) if (p !== me && lands[p] > 0) others.push(p);
        const bigger = others.filter(p => lands[p] > land).length;
        const near = hostile.filter(n => n.border >= 3 && n.den > 0).map(n => n.den);
        const dens = near.length >= 2 ? near : others.map(p => bals[p] / lands[p]);
        const med = dens.length ? dens.slice().sort((a, b) => a - b)[dens.length >> 1] : 0;
        const myDen = bal / land;
        // 12-13 (18 of your games): the top 3 at 5 min stayed at ~1.0× the median density from 1 to 3 min; you ran at
        // ~0.8× and drew attacks (0.15× your troops in 2:00–3:00 vs 0.01× for them). So until 3 min, 0.8× already counts as thin.
        if (bigger < 5 && med > 0 && myDen < med * (t < 180 ? 0.8 : 0.6)) {
            G.thin = true;
            const msg = `Thin: ${myDen.toFixed(1)} troops/px vs ${med.toFixed(1)} ${near.length >= 2 ? "next door" : "for others"}. Could help to pause expanding and let troops build.`;
            recs.unshift({ level: "warn", text: msg });
            alert("thin", "high", msg, 45, "Slow down expansion");
        }
        // strong neighbours: leave them alone, hit the weaker ones
        for (const n of foes) {
            if (n.border < 3 || n.bal < bal * 1.5) continue;
            const offer = C.pactState(n.p) === "offer";
            alert("strong:" + n.p, "high", `Strong neighbor: ${n.name} has ${(n.bal / Math.max(bal, 1)).toFixed(1)}× your troops.${C.isTeamGame() ? "" : offer ? " They offered a pact: accepting secures that border." : " A pact would secure that border."}`, 120, `Watch ${n.name}: strong neighbor`);
        }
    }

    // zombie mode: wall up while zombies are stronger, break out through a thin one, help humans under attack
    if (C.isZombie()) {
        const z = [];
        const zs = hostile.filter(n => n.border >= 3).sort((a, b) => b.bal - a.bal), big = zs[0];
        const myDen = land ? bal / land : 0;
        if (!zs.length && nextToMe > 0) z.push({ level: "go", text: `No zombies next to you yet: grab the empty land now, while it's free.` });
        if (big && big.bal > bal * 0.8) {
            G.bestTarget = null;
            z.push({ level: "warn", text: `Wall up: ${big.name} has ${C.fmt(big.bal)} on your border. Keep at least ${C.fmt(Math.min(hard || bal, big.bal * 1.1))} home and don't attack zombies yet.` });
        } else {
            const thin = zs.filter(n => n.den < myDen * 0.6).sort((a, b) => b.border - a.border)[0];
            if (thin && fill >= 0.8) {
                G.bestTarget = thin.p;
                z.push({ level: "go", text: `Break out: ${thin.name} is thin (${thin.den.toFixed(1)} vs your ${myDen.toFixed(1)} troops/px). Hit it while you're near peak.` });
            }
        }
        const mate = pickTeammate(me);
        if (mate && /under attack/.test(mate.why) && fill >= 0.5 && !(big && big.bal > bal)) z.push({ level: "go", text: `Help ${C.nameOf(mate.p)}: zombies are hitting them (${mate.why.replace("under attack: ", "")}).` });
        recs.unshift(...z);
    }
    return recs;
}

/* ---------- sampling ---------- */

let lastNeighborAt = 0, lastEmptyAt = 0, lastSampleAt = 0;

function sample() {
    const t = nowSec(), me = C.me();
    const bal = C.balances(), land = C.lands();
    if (!bal || !land) return;
    const n = G.n;

    // tick rate
    const tk = C.tick(), now = performance.now();
    if (tpsRef && tk > tpsRef.tk && now - tpsRef.at > 3000) {
        tps = 0.7 * tps + 0.3 * (1000 * (tk - tpsRef.tk) / (now - tpsRef.at));
        tpsRef = { tk, at: now };
    } else if (!tpsRef || tk < tpsRef.tk) tpsRef = { tk, at: now };

    // a quit / reset zeroes everyone at once: that is not a round of eliminations
    let stillAlive = 0;
    for (let p = 0; p < n; p++) if (land[p] > 0) stillAlive++;
    if (G.aliveCount > 3 && stillAlive < G.aliveCount * 0.3) return;

    // eliminations / peaks
    let aliveNow = 0;
    for (let p = 0; p < n; p++) {
        if (land[p] > G.peakLand[p]) G.peakLand[p] = land[p];
        if (land[p] > 0) aliveNow++;
        else if (G.peakLand[p] > 0 && !G.place[p]) {
            G.place[p] = Math.max(2, stillAlive + 1);
            const killer = (t - G.lastAttackAt[p] < 30) ? G.lastAttacker[p] : -1;
            G.killedBy[p] = killer;
            G.deadAt[p] = t;
            if (killer === me && p !== me && !G.replay) listeners.forEach(fn => fn({ type: "kill", p }));
            if (p === me) {
                G.myDeathAt = t;
                alert("dead", "high", `You were eliminated${killer >= 0 ? " by " + G.names[killer] : ""}`, 999, `You were eliminated${killer >= 0 ? " by " + G.names[killer] : ""}`);
            }
            if (p < G.humans || p === me) pushFeed("elim", `${G.names[p]} was eliminated${killer >= 0 ? " by " + G.names[killer] : ""}`, { a: killer, b: p });
        }
    }
    G.aliveCount = aliveNow;

    // where you started (first sample after the spawn phase)
    if (!G.spawnPos && land[me] > 0 && !G.replay) {
        const v = C.view(), b = C.borders(me);
        if (v && b.length) {
            let sx = 0, sy = 0, k = 0;
            for (let i = 0; i < b.length; i += Math.max(1, b.length >> 9)) { const q = b[i] >> 2; sx += q % v.w; sy += (q / v.w) | 0; k++; }
            G.spawnPos = { x: sx / k / v.w, y: sy / k / v.h };
            G.mapKey = C.mapKey();
        }
    }

    // neighbors (1 Hz)
    if (now - lastNeighborAt > 1000 && land[me] > 0) {
        lastNeighborAt = now;
        const nbr = analyzeBorder(me);
        if (nbr) {
            const prev = new Map(G.neighbors.map(x => [x.p, x]));
            G.neighbors = [...nbr.shared.entries()].map(([p, border]) => {
                const den = land[p] ? bal[p] / land[p] : 0;
                const old = prev.get(p);
                const hist = (old?.hist || []).concat([[t, bal[p]]]).filter(h => t - h[0] <= 25);
                return {
                    p, name: G.names[p], border, bal: bal[p], land: land[p], den,
                    ally: C.allied(p, me), bot: C.isBot(p), ratio: bal[p] / Math.max(1, bal[me]),
                    pressure: den / Math.max(0.1, bal[me] / Math.max(1, land[me])),
                    hist, badge: C.isBot(p) ? null : scouting.badge(G.names[p]),
                };
            }).sort((a, b) => b.border - a.border);
            G.borderNeutral = nbr.neutral;

            // compare against your recent strength, not the dip right after you attack
            const recent = G.samples.slice(-15).map(x => x.bal[me]);
            const myRef = Math.max(bal[me], recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : 0, 0.3 * C.softCap(me), 50);
            for (const nb of G.neighbors) {
                if (nb.ally) continue;
                nb.ratio = nb.bal / myRef;
                if (nb.ratio >= 1.5 && nb.border >= 20 && nb.bal >= 200)
                    alert("big" + nb.p, nb.ratio >= 3 ? "high" : "mid", `${nb.name} has ${nb.ratio.toFixed(1)}× your troops on your border`, 45, `Watch ${nb.name}: troops on your border`);
                const h0 = nb.hist[0];
                if (h0 && t - h0[0] >= 15 && nb.bal > h0[1] * 1.6 && nb.bal - h0[1] > 0.3 * myRef && nb.bal > myRef * 0.7)
                    alert("save" + nb.p, "mid", `${nb.name} is building up troops fast (${C.fmt(h0[1])} → ${C.fmt(nb.bal)})`, 40);
            }
        }
    }

    // empty land (every 2.5 s; heavier)
    if (now - lastEmptyAt > (nowSec() < 90 ? 1000 : 2500)) {   // every second in the opening
        lastEmptyAt = now;
        G.emptyLand = analyzeEmptyLand(me);
    }

    // per-second samples + coach bookkeeping
    if (now - lastSampleAt >= 1000) {
        lastSampleAt = now;
        const soft = C.softCap(me), rate = C.interestRate(me);
        const attacking = t - G.myLastAttackAt < 4;
        G.samples.push({ t, bal: Int32Array.from(bal.slice(0, n)), land: Int32Array.from(land.slice(0, n)), rate, soft, attacking });
        if (land[me] > 0 && !G.replay) {
            const c = G.coach;
            if (bal[me] >= soft && !attacking) {
                c.idleCap++;
                const last = c.idleSpans[c.idleSpans.length - 1];
                if (last && last.end >= t - 1.5) last.end = t; else c.idleSpans.push({ start: t, end: t });
            }
            if ((G.emptyLand?.nextToMe ?? 0) > 0 && bal[me] >= 0.5 * soft && !attacking) c.unusedLand++;
            if (G.giveTo != null && !attacking) { if (c.safeAt < 0) c.safeAt = t; c.safeIdle++; c.giveTo = G.names[G.giveTo]; }
            const s10 = G.samples[G.samples.length - 11];
            if (s10 && s10.land[me] > 50 && land[me] < s10.land[me] * 0.85) {
                const lost = s10.land[me] - land[me];
                const lastLoss = c.losses[c.losses.length - 1];
                const by = G.lastAttacker[me];
                if (!lastLoss || t - lastLoss.t > 10) c.losses.push({ t, lost, pct: lost / s10.land[me], by: by >= 0 ? G.names[by] : "?" });
            }
            if (attacking && G.neighbors.length && t > G.jointUntil) {   // not while joining forces with a teammate
                const threat = G.neighbors.filter(x => !x.ally).sort((a, b) => b.bal - a.bal)[0];
                const lastO = c.overcommits[c.overcommits.length - 1];
                if (threat && threat.bal > Math.max(500, 0.3 * C.softCap(me)) && bal[me] < threat.bal * 0.25 && (!lastO || t - lastO.t > 20))
                    c.overcommits.push({ t, left: bal[me], who: threat.name, theirs: threat.bal });
            }
        }
        snapLand(G, t);
        if (!G.opening && t >= OPENING_SEC) G.opening = computeOpening();
        G.recs = buildRecommendations();
    }
    listeners.forEach(fn => fn({ type: "tick" }));
}

/* ---------- opening (first 60 s) ---------- */
// everyone's opening, compared with the other humans in this lobby: land reached, troops kept, expansions
export const OPENING_SEC = 60;
function computeOpening() {
    const S = G.samples, last = S[S.length - 1];
    if (!last) return null;
    const at = last.t, me = G.me, c = G.coach;
    const hum = [];
    for (let p = 0; p < Math.min(G.n, G.humans); p++) if (G.peakLand[p] > 0) hum.push(p);
    const med = a => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1] || 1; };
    const mLand = Math.max(1, med(hum.map(p => last.land[p]))), mBal = Math.max(1, med(hum.map(p => last.bal[p])));
    const order = hum.slice().sort((a, b) => last.land[b] - last.land[a]);
    const list = new Map();
    order.forEach((p, i) => {
        const pct = order.length > 1 ? (order.length - 1 - i) / (order.length - 1) : 0.5;
        const lg = 50 + 22 * Math.log2(Math.max(1, last.land[p]) / mLand) + 6 * Math.log2(Math.max(1, last.bal[p]) / mBal);
        const score = Math.round(Math.max(3, Math.min(97, 50 * pct + 0.5 * Math.max(0, Math.min(100, lg)))));
        list.set(p, { land: last.land[p], bal: last.bal[p], rank: i + 1, score, attacks: G.attacksBy[p], first: G.firstAttackAt[p] });
    });
    return { at, n: order.length, medLand: mLand, best: order[0], list, mine: { idle: c.idleCap, unused: c.unusedLand } };
}

// how each human opened: first expansion, number, size (% of troops) and timing (% of cap)
// your first minute next to the 3 biggest openers in this game, 10 s at a time: sends, typical %, sends at players
function openingCard(me) {
    const o = G.opening;
    if (!o || o.n < 3 || !o.list.has(me)) return null;
    const tops = [...o.list.entries()].filter(([p]) => p !== me).sort((a, b) => b[1].land - a[1].land).slice(0, 3).map(([p]) => p);
    if (!tops.length) return null;
    const med = a => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
    const by = (p, a, b) => G.log.filter(e => e[1] === p && e[0] >= a * 10 && e[0] < b * 10);
    const first = p => { const e = G.log.find(e => e[1] === p); return e ? e[0] / 10 : null; };
    const rows = [[0, 10], [10, 20], [20, 30], [30, 40], [40, 50], [50, 60]].map(([a, b]) => {
        const m = by(me, a, b), tl = tops.map(p => by(p, a, b)), all = tl.flat();
        return { w: `${a}–${b} s`, me: { n: m.length, pct: med(m.map(e => e[4])), pl: m.filter(e => e[2] >= 0).length },
            top: { n: all.length / tops.length, pct: med(all.map(e => e[4])), pl: all.filter(e => e[2] >= 0).length / tops.length } };
    });
    const fts = tops.map(first).filter(x => x != null);
    return { tops: tops.map(p => G.names[p]), rows, myFirst: first(me), topFirst: fts.length ? fts.reduce((s, x) => s + x, 0) / fts.length : null,
        myLand: o.list.get(me).land, topLand: Math.round(tops.reduce((s, p) => s + (o.list.get(p)?.land || 0), 0) / tops.length) };
}

function openingFeatures(o) {
    const per = new Map();
    for (const e of G.log) {
        const t = e[0] / 10;
        if (t > o.at) break;
        if (e[1] >= G.humans || !o.list.has(e[1])) continue;
        const x = per.get(e[1]) || { first: t, k: 0, nk: 0, pct: 0, fill: 0 };
        x.k++; if (e[2] < 0) x.nk++; x.pct += e[4]; x.fill += e[5];
        per.set(e[1], x);
    }
    return [...o.list.entries()].map(([p, v]) => {
        const x = per.get(p) || { first: -1, k: 0, nk: 0, pct: 0, fill: 0 };
        return { p, me: p === G.me, name: G.names[p], first: +x.first.toFixed(1), k: x.k, nk: x.nk, pct: x.k ? Math.round(x.pct / x.k) : 0, fill: x.k ? Math.round(x.fill / x.k) : 0, score: v.score, rank: v.rank, land: v.land };
    });
}

function openingNotes(o, feats) {
    const me = G.me, m = o?.list.get(me);
    if (!o || !m || o.n < 3) return [];
    const notes = [], secs = Math.round(o.at);
    const top = m.rank <= Math.ceil(o.n / 4), low = m.rank > Math.ceil(o.n / 2);
    notes.push({ level: top ? "go" : low ? "warn" : "info", t: 0, text: `Opening (first ${secs} s): ${C.fmt(m.land)} px, #${m.rank} of ${o.n} players (middle: ${C.fmt(o.medLand)} px). Opening score ${m.score}.` });
    if (o.best !== me) {
        const b = o.list.get(o.best);
        notes.push({ level: "info", t: 0, text: `Best opening: ${G.names[o.best]} with ${C.fmt(b.land)} px (${(b.land / Math.max(1, m.land)).toFixed(1)}× yours) and ${b.attacks} expansions; you made ${m.attacks}.` });
    }
    const mf = feats.find(f => f.me), tops = feats.filter(f => !f.me && f.k > 0).sort((a, b) => b.score - a.score).slice(0, 3);
    if (mf && tops.length) {
        const av = k => tops.reduce((s, f) => s + f[k], 0) / tops.length;
        notes.push({ level: "info", t: 0, text: `Top ${tops.length} openers here: first expansion at ${av("first").toFixed(1)} s, ${Math.round(av("k"))} expansions, ~${Math.round(av("pct"))}% of troops each, sent at ~${Math.round(av("fill"))}% of cap. You: ${mf.k ? mf.first.toFixed(1) + " s" : "none"}, ${mf.k}, ~${mf.pct}%, ~${mf.fill}%.` });
    }
    // the coach itself cues the first send at 3 s; only a clearly late start is worth a note
    if (m.first > 7) notes.push({ level: "warn", t: m.first, text: `Could improve by starting sooner: the first expansion was at ${m.first.toFixed(1)} s; the best openers start at about 3–5 s.` });
    if (o.mine.idle >= 5) notes.push({ level: "warn", t: 0, text: `Could improve by putting opening troops into empty land: they sat past peak interest for ${C.fmtTime(o.mine.idle)}.` });
    if (o.mine.unused >= 5) notes.push({ level: "warn", t: 0, text: `Could improve by claiming empty land sooner in the opening: it waited ${C.fmtTime(o.mine.unused)} while troops were spare.` });
    return notes;
}

/* ---------- end of game ---------- */

function finishGame(reason) {
    if (!G || G.samples.length < 5) { G = null; return; }
    const me = G.me, n = G.n;
    let li = G.samples.length - 1;
    while (li > 0 && G.samples[li].land.reduce((a, b) => a + b, 0) === 0) li--;
    const last = G.samples[li];
    const startPlayers = G.peakLand.filter(x => x > 0).length;
    const totalLand = Math.max(1, last.land.reduce((s, x) => s + x, 0) + (G.emptyLand?.total ?? 0));
    // final placement for players still alive: by land
    const aliveList = [];
    for (let p = 0; p < n; p++) if (last.land[p] > 0) aliveList.push(p);
    aliveList.sort((a, b) => last.land[b] - last.land[a]);
    aliveList.forEach((p, i) => G.place[p] = i + 1);
    const winner = aliveList[0];
    const won = !G.single && !G.replay && (winner === me || (G.team && winner !== undefined && C.allied(winner, me)) );
    const duration = last.t;
    const myPeakLand = G.peakLand[me];
    const myPeakBal = Math.max(...G.samples.map(s => s.bal[me]));
    const kills = [];
    for (let p = 0; p < n; p++) if (G.killedBy[p] === me && p !== me) kills.push(G.names[p]);

    // coach notes
    if (!G.opening && duration >= 30) G.opening = computeOpening();
    const feats = G.opening ? openingFeatures(G.opening) : [];
    const c = G.coach, notes = [];
    if (c.idleCap >= 10) {
        const longest = c.idleSpans.reduce((m, s) => (s.end - s.start > m.end - m.start ? s : m), { start: 0, end: 0 });
        notes.push({ level: "warn", t: longest.start, text: `Could improve by spending troops past peak interest when no one is attacking: they sat above it for ${C.fmtTime(c.idleCap)} in total (longest ${C.fmtTime(longest.start)}–${C.fmtTime(longest.end)}), where interest falls.` });
    }
    if (c.safeIdle >= 15) notes.push({ level: "warn", t: c.safeAt, text: `Could improve by sending spare troops to a teammate who is under attack or attacking${c.giveTo ? " (like " + c.giveTo + ")" : ""}: there were no enemies next door and 70%+ troops for ${C.fmtTime(c.safeIdle)} (first at ${C.fmtTime(c.safeAt)}).` });
    if (c.unusedLand >= 8) notes.push({ level: "warn", text: `Could improve by expanding sooner: empty land next door stayed unclaimed for ${C.fmtTime(c.unusedLand)} while troops were spare (it costs only ${C.NEUTRAL_COST} troops per px).` });
    c.losses.forEach(l => notes.push({ level: "high", t: l.t, text: `${C.fmtTime(l.t)}: lost ${Math.round(l.pct * 100)}% of the land (${C.fmt(l.lost)} px) to ${l.by}.` }));
    const some = (list, n = 4) => list.length <= n ? list : list.slice().sort((a, b) => b.troops - a.troops).slice(0, n).sort((a, b) => a.t - b.t);
    some(c.oversends).forEach(o => notes.push({ level: "mid", t: o.t, text: `${C.fmtTime(o.t)}: could improve by sending fewer troops: ${o.pct}% (${C.fmt(o.troops)}) went at ${o.who}${o.near ? `, leaving ${C.fmt(o.left)} at home next to ${o.near} with ${C.fmt(o.nearBal)}` : `, who had ${C.fmt(o.theirs)}`}.` }));
    some(c.bigBoats).forEach(o => notes.push({ level: "warn", t: o.t, text: `${C.fmtTime(o.t)}: could improve with a smaller boat: it carried ${o.pct}% of the troops (${C.fmt(o.troops)}) to ${o.name}, leaving ${C.fmt(o.left)} at home while it sailed.` }));
    some(c.badBoats).forEach(o => notes.push({ level: "warn", t: o.t, text: `${C.fmtTime(o.t)}: could improve by landing somewhere else: a boat of ${C.fmt(o.troops)} at ${o.name}${o.ratio >= 1.3 ? ` (${o.ratio.toFixed(1)}× stronger)` : ""} held only ${C.fmt(o.gained)} px there 20 s later.` }));
    c.overcommits.filter(o => ![...c.oversends, ...c.bigBoats].some(x => Math.abs(x.t - o.t) < 8)).forEach(o => notes.push({ level: "mid", t: o.t, text: `${C.fmtTime(o.t)}: could improve by keeping a bigger reserve; an attack left ${C.fmt(o.left)} troops at home while ${o.who} had ${C.fmt(o.theirs)} next door.` }));
    if (!notes.length) notes.push({ level: "go", text: "No major mistakes found: troops kept working and land held." });
    notes.unshift(...openingNotes(G.opening, feats));
    if (c.joint.length) {
        const e = c.joint[0];
        notes.push({ level: "go", t: e.t, text: `Joined forces with teammates ${c.joint.length === 1 ? "once" : c.joint.length + " times"} (first: with ${e.ally} on ${e.target} at ${C.fmtTime(e.t)}). Hitting the same enemy together is usually a strong move.` });
    }

    // 1:30 density, and send size/rate after 3 min, against what the top 3 at 5 min did in your games
    {
        const s90 = G.samples.find(x => x.t >= 90);
        if (s90 && s90.land[me] > 0) {
            const ds = []; for (let p = 0; p < Math.min(n, G.humans); p++) if (s90.land[p] > 0) ds.push(s90.bal[p] / s90.land[p]);
            ds.sort((a, b) => a - b);
            const r = (s90.bal[me] / s90.land[me]) / Math.max(1e-9, ds[ds.length >> 1] || 1);
            const hit = G.log.filter(e => e[2] === me && e[0] >= 900 && e[0] < 1800).reduce((a, e) => a + e[3], 0);
            if (r < 0.7) notes.push({ level: "warn", t: 90, text: `Could improve by letting troops catch up after the land grab: at 1:30 troops per px were ${r.toFixed(1)}× the middle player's (the top players stay near 1×)${hit > 0 ? `, and ${C.fmt(hit)} troops came at you in 1:30–3:00` : ""}.` });
        }
        const end = Math.min(duration, 600), mins = (end - 180) / 60;
        const mine = G.log.filter(e => e[1] === me && e[0] >= 1800 && e[0] < end * 10 && e[4] > 0);
        if (mins >= 1.5 && mine.length >= 3) {
            const pcts = mine.map(e => e[4]).sort((a, b) => a - b), pm = pcts[pcts.length >> 1], rate = mine.length / mins;
            if (pm >= 16 && rate < 6) notes.push({ level: "info", t: 180, text: `Could improve by sending smaller and more often after 3:00: the top players sent ~10% about 8 times a minute; this game, ~${pm}% about ${Math.round(rate)} times a minute.` });
        }
    }
    if (G.pactLog?.length) {
        const names = [...new Set(G.pactLog.map(x => x.name))];
        notes.push({ level: "info", t: G.pactLog[0].t, text: `Pacts: ${names.join(", ")} (first at ${C.fmtTime(G.pactLog[0].t)}).` });
    }

    // compact series for charts: me + top 5 by peak land
    const top = [...Array(n).keys()].filter(p => p !== me && G.peakLand[p] > 0).sort((a, b) => G.peakLand[b] - G.peakLand[a]).slice(0, 5);
    const stride = Math.max(1, Math.ceil(G.samples.length / 300));
    const pick = G.samples.filter((_, i) => i % stride === 0);
    const series = [me, ...top].map(p => ({ p, name: G.names[p], me: p === me, t: pick.map(s => Math.round(s.t)), bal: pick.map(s => s.bal[p]), land: pick.map(s => s.land[p]) }));

    const report = {
        id: G.startedAt, date: new Date(G.startedAt).toISOString(), reason,
        mode: G.team ? "team" : G.single ? "single" : "ffa", replay: G.replay,
        map: (() => { try { return __fx.customLobby?.isActive?.() ? "custom" : (window[dictionary.mapHolder]?.[dictionary.mapInfo]?.name ?? ""); } catch { return ""; } })(),
        players: startPlayers, humans: G.humans, name: G.names[me], pacts: (G.pactLog || []).map(x => [Math.round(x.t), x.p]),
        place: G.place[me] || aliveList.indexOf(me) + 1, won, duration,
        peakLand: myPeakLand, peakShare: myPeakLand / totalLand, peakTroops: myPeakBal,
        kills, killedBy: G.killedBy[me] >= 0 ? G.names[G.killedBy[me]] : null, diedAt: G.myDeathAt,
        attacks: G.attacksBy[me], idleCap: c.idleCap, coach: notes, series,
        opening: (o => o ? { score: o.score, rank: o.rank, of: G.opening.n, land: o.land } : null)(G.opening?.list.get(me)),
        openingCard: openingCard(me),
    };

    // scouting records (humans only, not replays/singleplayer)
    if (!G.replay && !G.single) {
        const mins = Math.max(1, duration / 60);
        for (let p = 0; p < Math.min(G.humans, n); p++) {
            if (p === me || !G.peakLand[p]) continue;
            scouting.recordGame(G.names[p], {
                place: G.place[p] || n, won: p === winner, peakShare: G.peakLand[p] / totalLand,
                attacksOnMe: G.attacksOnMe[p], troopsOnMe: G.troopsOnMe[p], killedMe: G.killedBy[me] === p,
                iKilled: G.killedBy[p] === me, attacksPerMin: G.attacksBy[p] / mins,
                opening: G.opening && G.opening.n >= 3 ? G.opening.list.get(p)?.score : undefined,
            });
        }
    }
    if (!G.replay) saveHistory(report);
    if (!G.replay) {
        const span = Math.max(1, startPlayers - 1);
        for (const f of feats) { f.placePct = +((Math.max(1, G.place[f.p] || n) - 1) / span).toFixed(3); f.won = f.p === winner || (G.team && winner !== undefined && C.allied(winner, f.p)); }
        if (feats.length >= 3) gamelog.saveOpenings({ id: G.startedAt, map: report.map, mode: report.mode, at: Math.round(G.opening.at), players: feats.map(({ p, ...f }) => f) });
        // full log: every attack + land/troops of every player (1 s for the first 2 min, then 5 s)
        const ids = [...Array(n).keys()].filter(p => G.peakLand[p] > 0);
        const keep = G.samples.filter((x, i) => x.t <= 120 || i % 5 === 0);
        const frames = new Int32Array(keep.length * ids.length * 2);
        keep.forEach((x, i) => ids.forEach((p, j) => { const o = (i * ids.length + j) * 2; frames[o] = x.land[p]; frames[o + 1] = x.bal[p]; }));
        gamelog.saveGame({
            id: G.startedAt, date: report.date, map: report.map, mapKey: G.mapKey || "", mode: report.mode, reason, duration,
            me, humans: G.humans, ids, names: ids.map(p => G.names[p]), bot: ids.map(p => p >= G.humans),
            place: ids.map(p => G.place[p] || 0), killedBy: ids.map(p => G.killedBy[p]), winner: winner ?? -1,
            spawn: G.spawnPos || null, times: keep.map(x => Math.round(x.t * 10)), frames,
            attacks: G.log, opening: feats, report: { place: report.place, players: report.players, won: report.won, peakShare: report.peakShare, pacts: report.pacts },
        });
    }
    if (!G.replay && G.spawnPos && G.mapKey && duration >= 30)
        saveSpawn(G.mapKey, { x: +G.spawnPos.x.toFixed(4), y: +G.spawnPos.y.toFixed(4), place: report.place, players: startPlayers, share: +report.peakShare.toFixed(4), won: !!won, t: G.startedAt });
    lastReport = report;
    try { lastStory = G.replay ? null : buildStory(G, { last: li, totalLand, winner, won, report }); } catch (e) { lastStory = null; console.error("[crimson story]", e); }
    listeners.forEach(fn => fn({ type: "report", report }));
    G = null;
}

// closing or reloading the tab mid-game still records it (players, your report, spawn memory)
window.addEventListener("pagehide", () => {
    try { if (G && C.inGame() && !C.isSpawnPhase()) { finishGame("left"); scouting.flush(); } } catch (e) { console.error("[fxplus]", e); }
});

/* ---------- main loop ---------- */

setInterval(() => {
    try {
        const s = C.state();
        if (s === 1 && lastState !== 1) { newGame(); listeners.forEach(fn => fn({ type: "start" })); }
        if (s === 1 && G) {
            if (C.isSpawnPhase()) { G.spawnSeen = true; G.startedAt = Date.now(); G.samples.length = 0; }
            else sample();
            if (G && G.myDeathAt !== null && nowSec() - G.myDeathAt > 3 && !G.team) { /* keep watching until game ends */ }
        }
        if (s !== 1 && lastState === 1 && G) finishGame(s === 2 ? "ended" : "left");
        lastState = s;
    } catch (e) { console.error("[fxplus]", e); }
}, 250);

export const tracker = { onAttack, onBoat, onBoatLand, nextMove, attackTarget, touches, touchesEmpty, emptyIslands, addingTo, story, alreadyHitting: p => !!G && alreadyHitting(p), noteSent, allInNow, onUpdate, current, history, lastGameReport, spawnMemory, tps: () => tps };
export default tracker;
