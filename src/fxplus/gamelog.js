// Game log: every attack by every player + land/troops over time, kept for every game.
//   full logs  -> IndexedDB "crimson_games" (last 300 games, exportable)
//   openings   -> localStorage "crimson_openings": per-player first-minute features, for "what wins"
const DB = "crimson_games", STORE = "games", KEEP = 300;
const OPEN_KEY = "crimson_openings", OPEN_KEEP = 600;

function db() {
    return new Promise((res, rej) => {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
    });
}

export async function saveGame(log) {
    try {
        const d = await db();
        const tx = d.transaction(STORE, "readwrite"), st = tx.objectStore(STORE);
        st.put(log);
        const keys = await new Promise(r => { const q = st.getAllKeys(); q.onsuccess = () => r(q.result); });
        keys.sort((a, b) => a - b).slice(0, Math.max(0, keys.length - KEEP)).forEach(k => st.delete(k));
    } catch (e) { console.error("[crimson] game log", e); }
}

export async function allGames() {
    const d = await db();
    return new Promise((res, rej) => {
        const q = d.transaction(STORE).objectStore(STORE).getAll();
        q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
    });
}

export function openings() { try { return JSON.parse(localStorage.getItem(OPEN_KEY) || "[]"); } catch { return []; } }
export function saveOpenings(game) {
    const all = openings();
    all.unshift(game);
    try { localStorage.setItem(OPEN_KEY, JSON.stringify(all.slice(0, OPEN_KEEP))); } catch { }
}

/** download everything as one JSON file */
export async function exportAll() {
    const games = await allGames().catch(() => []);
    const plain = games.map(g => ({ ...g, frames: g.frames ? Array.from(g.frames) : null }));
    const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), openings: openings(), games: plain })], { type: "application/json" });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `crimson-games-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return games.length;
}

/* ---------- what wins: first-minute habits vs results, over every logged opening ---------- */
const FEATURES = [
    { key: "first", label: "First expansion", unit: "s", buckets: [[0, 2, "0–2 s"], [2, 5, "2–5 s"], [5, 10, "5–10 s"], [10, 1e9, "10 s+"]] },
    { key: "k", label: "Expansions in 1st min", buckets: [[0, 4, "1–3"], [4, 7, "4–6"], [7, 11, "7–10"], [11, 1e9, "11+"]] },
    { key: "pct", label: "Troops per expansion", buckets: [[0, 25, "under 25%"], [25, 50, "25–50%"], [50, 75, "50–75%"], [75, 1e9, "75%+"]] },
    { key: "fill", label: "Sent at % of cap", buckets: [[0, 50, "under 50%"], [50, 80, "50–80%"], [80, 100, "80–100%"], [100, 1e9, "past cap"]] },
];
export function whatWins(list = openings()) {
    const rows = list.flatMap(g => g.players.filter(p => p.k > 0));
    const mine = list.flatMap(g => g.players.filter(p => p.me && p.k > 0));
    return {
        games: list.length, openings: rows.length,
        features: FEATURES.map(f => {
            const bs = f.buckets.map(([lo, hi, label]) => {
                const inB = r => r[f.key] >= lo && r[f.key] < hi;
                const xs = rows.filter(inB);
                const avg = fn => xs.length ? xs.reduce((s, r) => s + fn(r), 0) / xs.length : null;
                return { label, n: xs.length, score: avg(r => r.score), top: avg(r => r.placePct <= 0.25 ? 1 : 0), mine: mine.filter(inB).length };
            });
            const ok = bs.filter(b => b.n >= 5);
            const best = ok.length ? ok.reduce((a, b) => (b.score > a.score ? b : a)) : null;
            const you = mine.length ? bs.reduce((a, b) => (b.mine > a.mine ? b : a)) : null;
            return { label: f.label, buckets: bs, best: best?.label ?? null, you: you?.label ?? null };
        }),
    };
}

export default { saveGame, allGames, openings, saveOpenings, exportAll, whatWins };
