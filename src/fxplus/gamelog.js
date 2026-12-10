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
        await new Promise(r => { tx.oncomplete = tx.onerror = tx.onabort = r; });
    } catch (e) { console.error("[crimson] game log", e); }
    uploadPending();
}

/* ---------- auto export: each saved game goes to your private store (key-protected) ---------- */
const UPLOAD = "https://crimson-api.patentlawnj.workers.dev/api/crimson/game";
const KEY_LS = "crimson_upload_key";
export const uploadKey = () => { try { return localStorage.getItem(KEY_LS) || ""; } catch { return ""; } };
export const setUploadKey = k => { localStorage.setItem(KEY_LS, String(k || "").trim()); if (k) uploadPending(); };
// one-time setup link: ...#crimsonkey=KEY
try {
    const m = /[#&]crimsonkey=([0-9a-f]{16,64})/i.exec(location.hash);
    if (m) { localStorage.setItem(KEY_LS, m[1]); history.replaceState(null, "", location.pathname + location.search); }
} catch { }

async function gzip(obj) {
    const st = new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream("gzip"));
    return new Response(st).arrayBuffer();
}
let uploading = false;
export const uploadStats = { sent: 0, failed: 0, last: 0 };
export async function uploadPending() {
    const key = uploadKey();
    if (!key || uploading) return;
    uploading = true;
    try {
        const d = await db();
        const games = (await allGames()).filter(g => !g.up).sort((a, b) => a.id - b.id);
        for (const g of games) {
            const body = await gzip({ v: 1, ...g, frames: g.frames ? Array.from(g.frames) : null });
            const r = await fetch(UPLOAD + "?id=" + g.id, { method: "POST", headers: { "X-Crimson-Key": key, "Content-Type": "application/octet-stream" }, body });
            if (r.status === 403) { uploadStats.failed++; break; }
            if (!r.ok && r.status !== 413) { uploadStats.failed++; continue; }
            g.up = r.ok ? Date.now() : -1;   // -1: too big to store, don't retry
            await new Promise(res => { const tx = d.transaction(STORE, "readwrite"); tx.objectStore(STORE).put(g); tx.oncomplete = tx.onerror = res; });
            uploadStats.sent++; uploadStats.last = Date.now();
        }
    } catch (e) { uploadStats.failed++; console.warn("[crimson] upload", e); }
    finally { uploading = false; }
}
// catch up on games saved while offline / before the key was set
setTimeout(uploadPending, 15000);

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

export default { saveGame, allGames, openings, saveOpenings, exportAll, whatWins, uploadKey, setUploadKey, uploadPending, uploadStats };
