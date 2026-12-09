// Scouting: remembers every human player you meet, how they played, and your own notes.
const KEY = "fxp_players";
let db = {};
try { db = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { db = {}; }
let saveTimer = null;
const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => localStorage.setItem(KEY, JSON.stringify(db)), 500);
};

export const keyOf = name => String(name || "").trim().replace(/\s+/g, " ");

function rec(name) {
    const k = keyOf(name);
    if (!k) return null;
    return db[k] ??= {
        name: k, games: 0, wins: 0, placeSum: 0, peakShareSum: 0, bestShare: 0,
        attacksOnMe: 0, troopsOnMe: 0, killedMe: 0, iKilled: 0, attacksPerMin: 0,
        firstSeen: Date.now(), lastSeen: 0, tag: "", note: ""
    };
}

export function reload() { try { db = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { } }
window.addEventListener("storage", e => { if (e.key === KEY) reload(); });

export function get(name) { return db[keyOf(name)] || null; }
export function all() { return Object.values(db); }

/** skill estimate 0..100 from results; null when too little data */
export function skill(r) {
    if (!r || r.games < 2) return null;
    return skillAny(r);
}
/** same estimate from a single game (less certain) */
export function skillAny(r) {
    if (!r || r.games < 1) return null;
    const winRate = r.wins / r.games;
    const avgPeak = r.peakShareSum / r.games;           // 0..1 of the map
    const avgPlace = r.placeSum / r.games;              // 1 = first
    const placeScore = Math.max(0, 1 - (avgPlace - 1) / 10);
    const res = 100 * Math.min(1, 0.45 * Math.min(1, winRate * 3) + 0.35 * Math.min(1, avgPeak * 4) + 0.2 * placeScore);
    // how well they open (first 60 s vs the lobby) counts for a quarter once known
    return Math.round(r.openN ? 0.75 * res + 0.25 * (r.openSum / r.openN) : res);
}

/** short badge shown on the map / lists */
export function badge(name) {
    const r = get(name);
    if (!r) return null;
    const s = skill(r);
    const parts = [];
    if (r.tag === "good") parts.push("★ good");
    else if (r.tag === "bad") parts.push("✗ bad");
    const level = s === null ? null : s >= 60 ? "strong" : s <= 20 ? "weak" : "avg";
    if (r.tag !== "good" && r.tag !== "bad" && level) parts.push((level === "strong" ? "★ strong " : level + " ") + s);
    const extra = [];
    if (r.killedMe) extra.push("killed you " + r.killedMe + "×");
    else if (r.attacksOnMe >= 3) extra.push("hit you " + r.attacksOnMe + "×");
    if (r.note) extra.push(r.note.slice(0, 24));
    if (r.killedMe) parts.push("killed you " + r.killedMe + "×");
    else if (r.attacksOnMe >= 3) parts.push("hit you " + r.attacksOnMe + "×");
    if (r.note) parts.push(r.note.slice(0, 24));
    const danger = r.tag === "bad" ? false : (r.tag === "good" || (s ?? 0) >= 60 || r.killedMe > 0);
    return { text: parts.join(" · "), danger, games: r.games, skill: s, tag: r.tag, level, extra };
}

export function setTag(name, tag) { const r = rec(name); if (r) { r.tag = tag; save(); } }
export function setNote(name, note) { const r = rec(name); if (r) { r.note = String(note).slice(0, 200); save(); } }

/** record one finished game for a player */
export function recordGame(name, { place, won, peakShare, attacksOnMe, troopsOnMe, killedMe, iKilled, attacksPerMin, opening }) {
    const r = rec(name);
    if (!r) return;
    r.games++;
    r.wins += won ? 1 : 0;
    r.placeSum += place;
    r.peakShareSum += peakShare;
    r.bestShare = Math.max(r.bestShare, peakShare);
    r.attacksOnMe += attacksOnMe;
    r.troopsOnMe += troopsOnMe;
    r.killedMe += killedMe ? 1 : 0;
    r.iKilled += iKilled ? 1 : 0;
    r.attacksPerMin = r.games === 1 ? attacksPerMin : 0.7 * r.attacksPerMin + 0.3 * attacksPerMin;
    if (opening != null) { r.openSum = (r.openSum || 0) + opening; r.openN = (r.openN || 0) + 1; }
    r.lastSeen = Date.now();
    save();
}

export function exportJSON() { return JSON.stringify(db); }
export function importJSON(text) { Object.assign(db, JSON.parse(text)); save(); }

export function flush() { clearTimeout(saveTimer); try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { } }

export default { reload, get, all, skill, skillAny, flush, badge, setTag, setNote, recordGame, keyOf, exportJSON, importJSON };
