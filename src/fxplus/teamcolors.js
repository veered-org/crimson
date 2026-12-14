// Bright team colours on the map (team games). The game calls these while it sets up player colours
// (hook "teamColors"): fill = a darker shade of the team colour, border = the full bright colour,
// your own team's border = gold (white if a Yellow team is playing). Player-id bits (low 2 bits) are kept.
import * as C from "./core.js";
import { prefs } from "./prefs.js";

// by the game's team colour index: Neutral, Red, Green, Blue, Yellow, Magenta, Cyan, White, Black
const PAL = [[150, 150, 150], [252, 44, 44], [44, 220, 72], [44, 124, 252], [252, 224, 44], [252, 60, 184], [32, 224, 224], [244, 244, 244], [120, 120, 132]];
const FILL = [0.8, 0.82, 0.8, 0.82, 0.84, 0.82, 0.8, 0.86, 0.3];
const GOLD = [252, 212, 64], WHITE = [252, 252, 252];
const q4 = v => Math.max(0, Math.min(252, Math.round(v))) & ~3;

Object.defineProperty(window, "__fxTeamOn", { get: () => !!(prefs.enabled && prefs.teamColors), configurable: true });

let teamIdx = new Uint8Array(0);
// fill / edge = the game's [r, g, b] arrays (one value per player). Any slip here is caught: it must never stop a game from starting.
window.__fxTeamRGB = (ev, m4, p, fill) => {
    try {
        const n = fill[0].length;
        if (teamIdx.length !== n) teamIdx = new Uint8Array(n);
        teamIdx[p] = ev;
        if (!window.__fxTeamOn || !PAL[ev]) return;
        // small per-player shade so teammates stay apart (m4 is the game's own random pick, no extra random calls)
        const f = FILL[ev] + 0.03 * ((m4 % 5) - 2);
        for (let k = 0; k < 3; k++) fill[k][p] = q4(PAL[ev][k] * f);
    } catch (e) { console.error("[crimson team colours]", e); }
};
window.__fxTeamEdge = (fill, edge) => {
    if (!window.__fxTeamOn) return;
    try {
        const n = fill[0].length, used = new Set(), me = C.me();
        for (let p = 0; p < n; p++) used.add(teamIdx[p]);
        const mine = me >= 0 && me < n ? teamIdx[me] : -1;
        const myEdge = !used.has(4) ? GOLD : !used.has(7) ? WHITE : null;
        for (let p = 0; p < n; p++) {
            const ev = teamIdx[p], c = (myEdge && ev === mine && ev !== 0) ? myEdge : PAL[ev];
            if (!c) continue;
            // keep the 2 low bits the game stores in each channel
            for (let k = 0; k < 3; k++) edge[k][p] = q4(c[k]) | (fill[k][p] & 3);
        }
    } catch (e) { console.error("[crimson team colours]", e); }
};
// a player's team colour for Crimson's lists (leaderboard / attack dots): Black shows as near-black
export const teamColorOf = p => {
    if (!window.__fxTeamOn || !C.isTeamGame() || p >= teamIdx.length) return null;
    const ev = teamIdx[p];
    return ev === 8 ? "rgb(40,40,48)" : PAL[ev] && ev ? `rgb(${PAL[ev].join(",")})` : null;
};
// same colours for Crimson's own drawings (pie chart)
export const teamCss = ev => window.__fxTeamOn && PAL[ev] ? `rgb(${PAL[ev].join(",")})` : null;
