// FX Plus preferences (localStorage)
const KEY = "fxp_prefs";
const defaults = {
    enabled: true, borderPressure: true, emptyLand: true, spawnRating: true, badges: true,
    hud: true, sounds: true, alertsOnMap: true, smoothMap: true, relief: true, vignette: true, hqMap: true, bestTarget: true, expandKey: "e", expandSmart: true, expandOnPayout: true,
    attackKey: "", arrows: true, alertLevel: "important",
    uiSize: "normal", uiMenu: true, uiLeaderboard: true, uiBar: true, uiMsgs: true, uiEmojiBar: true, flag: "", uiPie: true, uiAttacks: true, teamColors: true,
    soundVol: 60, voice: true, bigPanels: true, hoverStrength: true, openingCoach: true,
};
export const prefs = Object.assign({}, defaults, (() => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } })());
// 12-05: B goes back to the game (boat); G now expands or attacks
if (!prefs.keysV2) { if (prefs.attackKey === "b") prefs.attackKey = ""; prefs.keysV2 = 1; try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { } }
// 12-05: the expand / attack key moved from G to E
if (!prefs.keysV3) { if (prefs.expandKey === "g") prefs.expandKey = "e"; prefs.keysV3 = 1; try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { } }
// 12-05: flag is now found from your IP address; the interim "IL" default goes back to automatic
if (!prefs.flagV2) { if (prefs.flag === "IL") prefs.flag = ""; prefs.flagV2 = 1; try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { } }
export function setPref(k, v) { prefs[k] = v; localStorage.setItem(KEY, JSON.stringify(prefs)); }
export const prefLabels = {
    borderPressure: "Border pressure", emptyLand: "Empty land", spawnRating: "Spawn rating",
    badges: "Player notes on map", sounds: "Sound effects", voice: "Speak alerts aloud (off = beeps)", bigPanels: "Large leaderboard, attack bar and troops panel", hoverStrength: "Hover: troops vs. you", openingCoach: "Opening coach (first minute: sets attack %, flashes Expand)",
    smoothMap: "Smooth map", relief: "Terrain relief", vignette: "Vignette", hqMap: "High-quality map", bestTarget: "Highlight best target",
    arrows: "Attack arrows (yours + incoming)", hud: "Top-right panel", uiMenu: "Crimson main menu", uiLeaderboard: "Crimson leaderboard",
    uiBar: "Crimson attack bar", uiMsgs: "Message box", uiEmojiBar: "Emoji bar",
    uiPie: "Circle charts (land, troops, growth: teams, or top 4 + you)", uiAttacks: "Crimson attack boxes", teamColors: "Bright team colours",
};
// how the Map & alerts tab groups them (turn an interface piece off to get the game's own back)
export const prefGroups = [
    ["Map layers", ["hoverStrength", "bestTarget", "borderPressure", "emptyLand", "spawnRating", "badges", "arrows"]],
    ["Interface", ["openingCoach", "bigPanels", "hud", "uiLeaderboard", "uiPie", "uiAttacks", "uiBar", "uiMsgs", "uiEmojiBar", "uiMenu"]],
    ["Alerts", ["sounds", "voice"]],
    ["Graphics", ["teamColors", "hqMap", "smoothMap", "relief", "vignette"]],
];
