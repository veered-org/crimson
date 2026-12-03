// FX Plus preferences (localStorage)
const KEY = "fxp_prefs";
const defaults = {
    enabled: true, borderPressure: true, emptyLand: true, spawnRating: true, badges: true,
    hud: true, sounds: true, alertsOnMap: true, smoothMap: true, relief: true, vignette: true, hqMap: true, bestTarget: true, expandKey: "g", expandSmart: true, expandOnPayout: true,
};
export const prefs = Object.assign({}, defaults, (() => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } })());
export function setPref(k, v) { prefs[k] = v; localStorage.setItem(KEY, JSON.stringify(prefs)); }
export const prefLabels = {
    borderPressure: "Border pressure", emptyLand: "Empty land", spawnRating: "Spawn rating",
    badges: "Player notes on map", sounds: "Alert sounds",
    smoothMap: "Smooth map", relief: "Terrain relief", vignette: "Vignette", hqMap: "High-quality map", bestTarget: "Highlight best target",
};
