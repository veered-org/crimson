// FX Plus core: safe accessors over the live game state exposed by patches/fxplus.js
import { getVar } from "../gameInterface.js";

const hooks = () => window.__fxHooks || [];
export const has = name => hooks().includes(name);

export const game = () => window[dictionary.game];
export const state = () => getVar("gameState") ?? 0;          // 0 menu, 1 playing, 2 ended
export const inGame = () => state() === 1;
export const me = () => getVar("playerId") ?? 0;
export const maxPlayers = () => game()?.[dictionary.gMaxPlayers] ?? 0;
export const humans = () => getVar("gHumans") ?? 0;
export const isReplay = () => !!getVar("gIsReplay");
export const isSingle = () => !!getVar("gIsSingleplayer");
export const isTeamGame = () => !!getVar("gIsTeamGame");
export const isZombie = () => getVar("gGameType") === 9;
export const isSpawnPhase = () => !!getVar("gSelectableSpawn");
// one key per map + size + mode (used for spawn memory)
export function mapKey() {
    let n = "";
    try { n = window[dictionary.mapHolder]?.[dictionary.mapInfo]?.name ?? ""; } catch { }
    const v = window.__fxView?.();
    return (n || "map") + "|" + (v ? v.w + "x" + v.h : "?") + "|" + (isZombie() ? "z" : isTeamGame() ? "t" : "f");
}
export const balances = () => getVar("playerBalances");
export const lands = () => getVar("playerTerritories");
export const names = () => getVar("rawPlayerNames") || [];
export const nameOf = p => String(names()[p] ?? ("#" + p));
export const isBot = p => p >= humans();
export const teamOf = p => isTeamGame() ? getVar("playerTeamColors")?.[p] : p;
export const allied = (a, b) => a === b || (isTeamGame() && teamOf(a) === teamOf(b));
export const alive = p => (lands()?.[p] ?? 0) > 0;
/** troops p still has in attacks on empty land (they earn no interest while they're out) */
export const expandingTroops = p => {
    try {
        const d = window.__fxAtkData, n = d?.count(p) || 0, np = maxPlayers();
        let s = 0;
        for (let i = 0; i < n; i++) if (d.target(p, i) >= np) s += d.troops(p, i);
        return s;
    } catch { return 0; }
};
/** p's last expansion is still going (the last 2% of a send doesn't count: it is gone within moments) */
export const expanding = p => expandingTroops(p) > 0.02 * (balances()?.[p] || 0);
/** troops p has in a land attack on t right now (0 = not attacking them) */
export const attackingWith = (p, t) => {
    try {
        const d = window.__fxAtkData, n = d?.count(p) || 0;
        let s = 0;
        for (let i = 0; i < n; i++) if (d.target(p, i) === t) s += Math.max(1, d.troops(p, i));
        return s;
    } catch { return 0; }
};
/** the game's own check: is there empty land p can expand into right now? (null if unknown) */
export const canExpand = p => { try { return window.__fxCanExpand ? !!window.__fxCanExpand(p) : null; } catch { return null; } };
// the game's name-tag slots: 2 = pact with you (255) or their pending pact request (1–254, counts down);
// 3 = this player suggested you attack someone, 4 = the player they named (both count down)
const slot = (p, s) => { try { return window.__fxSlot ? window.__fxSlot(p, s) | 0 : 0; } catch { return 0; } };
/** "pact" (in force), "offer" (p asked you for one and is waiting), or "" */
export const pactState = p => { const v = slot(p, 2); return v === 255 ? "pact" : v > 0 ? "offer" : ""; };
/** open "attack X together" suggestions: who suggested (from) and who they named (at) */
export const jointAsks = n => { const from = [], at = []; for (let p = 0; p < n; p++) { if (slot(p, 3) > 0) from.push(p); if (slot(p, 4) > 0) at.push(p); } return { from, at }; };
/** you have a non-aggression pact with p */
export const pact = p => { try { return !!window.__fxPact?.(p); } catch { return false; } };

export function alivePlayers() {
    const n = maxPlayers(), t = lands(), out = [];
    if (!t) return out;
    for (let p = 0; p < n; p++) if (t[p] > 0) out.push(p);
    return out;
}

export const density = p => {
    const t = lands()?.[p] ?? 0;
    return t > 0 ? balances()[p] / t : 0;
};

// Income model (exact game functions when the hook is present)
const inc = () => has("income") ? window.__fxInc() : null;
export const interestRate = p => inc()?.rate(p) ?? 0;          // basis points per 10 ticks (700 = 7%)
export const softCap = p => inc()?.soft(p) ?? (lands()?.[p] ?? 0) * 100;  // interest starts falling here
export const hardCap = p => inc()?.hard(p) ?? (lands()?.[p] ?? 0) * 150;  // troops cannot exceed this
export const tick = () => inc()?.tick() ?? 0;
export const NEUTRAL_COST = 2;                                  // troops per neutral pixel

// Map access
export const view = () => has("view") ? window.__fxView() : null;
export const pixels = () => has("pixels") ? window.__fxPx() : null;
export const borders = p => has("borders") ? (window.__fxBorders(p) || []) : [];

// pixel helpers; fP = pixelIndex * 4
export const isOwned = (d, fP) => d[fP + 3] >= 208;
export const isNeutral = (d, fP) => d[fP + 3] === 0 && d[fP + 2] === 1;
export const isWater = (d, fP) => d[fP + 3] === 0 && d[fP + 2] === 2;
export const ownerOf = (d, fP) => ((3 & d[fP]) << 7) + ((3 & d[fP + 1]) << 5) + ((3 & d[fP + 2]) << 3) + (7 & d[fP + 3]);

export const fmt = n => {
    n = Math.round(n);
    const a = Math.abs(n);
    if (a >= 1e9) return (n / 1e9).toFixed(1) + "B";
    if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 0 : 1) + "M";
    if (a >= 1e3) return (n / 1e3).toFixed(a >= 1e4 ? 0 : 1) + "k";
    return String(n);
};
export const fmtTime = sec => {
    sec = Math.max(0, Math.round(sec));
    return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
};
/** troop counts the way you'd say them: 12 thousand, 1.2 million */
export function sayNum(n) {
    n = Math.round(n || 0);
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + " million";
    if (n >= 1e4) return Math.round(n / 1e3) + " thousand";
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + " thousand";
    return String(n);
}
