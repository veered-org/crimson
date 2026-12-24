import gamelog from "./gamelog.js";
// FX Plus entry
import "./gfx.js";
import "./uiscale.js";
import "./menu.js";
import "./controls.js";
import "./hotkeys.js";
import "./autoboat.js";
import "./emojibar.js";
import "./topbar.js";
import "./msgbox.js";
import "./leaderboard.js";
import "./attackbar.js";
import "./sounds.js";
import "./opening.js";
import "./gamedraw.js";
import "./teamcolors.js";
import "./keyhelp.js";
import "./tips.js";
import "./settingsUI.js";
import tracker from "./tracker.js";
import scouting from "./scouting.js";
import overlay from "./overlay.js";
import hud from "./hud.js";
import { prefs, setPref } from "./prefs.js";

window.__fx = window.__fx || {};
window.__fx.plus = { onAttack: tracker.onAttack, onBoat: tracker.onBoat, onBoatLand: tracker.onBoatLand, tracker, scouting, overlay, hud, prefs, setPref, gamelog };
console.log("Crimson loaded; hooks:", (window.__fxHooks || []).join(", "));
