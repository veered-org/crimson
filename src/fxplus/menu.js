// Crimson main screen: dark crimson styling, no clan box, glass card behind the menu, dashboard button.
import { getVar } from "../gameInterface.js";
import { prefs } from "./prefs.js";
import tracker from "./tracker.js";

const CLAN_LABELS = ["Top Clan", "Best Clan Member", "Top Admin", "Best 1v1 Player", "Best Battle Royale Player", "Richest Player", "Top Patreon", "Best Zombie Player"];

const css = `
body > button.fx-box:not(.pc-swatch), body > input.fx-box {
  font-family: Lexend, "Trebuchet MS", system-ui, sans-serif !important;
  font-size: 14px !important; letter-spacing: .02em;
  background: linear-gradient(180deg, rgba(40,14,24,.92), rgba(20,8,14,.94)) !important;
  border: 1px solid rgba(179,18,46,.55) !important; border-radius: 10px !important;
  box-shadow: 0 4px 14px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.08) !important;
  color: #fbecee !important; transition: transform .12s, box-shadow .12s, border-color .12s !important;
}
body > button.fx-box:not(.pc-swatch):hover {
  border-color: #E0475F !important; transform: translateY(-1px);
  box-shadow: 0 6px 18px rgba(0,0,0,.5), 0 0 0 1px rgba(224,71,95,.35), 0 0 18px rgba(179,18,46,.25) !important;
}
body > button.fx-box.pc-primary {
  background: linear-gradient(180deg, #E0475F, #8E0E24) !important; color: #ffffff !important;
  font-weight: 600 !important; border-color: #F28A9A !important;
}
body > input.fx-box { font-size: 16px !important; }
body > button.fx-box:not(.pc-swatch) { display: flex !important; align-items: center; justify-content: center; gap: 10px; }
body > button.fx-box .pc-mico { font-size: 1.25em; line-height: 1; }
body > button.fx-box.pc-big { font-size: 19px !important; font-weight: 600 !important; letter-spacing: .05em; }
body > button.fx-box.pc-swatch { border: 1px solid rgba(179,18,46,.7) !important; border-radius: 10px !important; }
.pc-hidden, body > button.fx-box.pc-hidden, body > div.fx-box.pc-hidden { display: none !important; }
#pc-dim { position: fixed; inset: 0; z-index: 0; pointer-events: none; display: none;
  backdrop-filter: blur(7px) saturate(1.2) brightness(.62); -webkit-backdrop-filter: blur(7px) saturate(1.2) brightness(.62);
  background: radial-gradient(ellipse 70% 60% at 50% 42%, rgba(120,14,36,.18), rgba(16,4,9,.62) 75%),
              linear-gradient(180deg, rgba(10,3,6,.15), rgba(10,3,6,.55)); }
#pc-card { position: fixed; z-index: 0; pointer-events: none; display: none; border-radius: 22px;
  background: linear-gradient(180deg, rgba(36,10,18,.78), rgba(18,6,11,.86));
  border: 1px solid rgba(224,71,95,.28); box-shadow: 0 30px 80px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.06); }
#pc-card::before { content: ""; position: absolute; left: 22px; right: 22px; top: 0; height: 2px; border-radius: 2px;
  background: linear-gradient(90deg, transparent, #E0475F, transparent); }
#pc-logo { position: fixed; z-index: 1; display: none; pointer-events: none; height: auto;
  filter: drop-shadow(0 10px 30px rgba(179,18,46,.35)); animation: pcLogoIn .6s cubic-bezier(.2,.8,.2,1); }
@keyframes pcLogoIn { from { opacity: 0; transform: translateY(-10px) scale(.97); } to { opacity: 1; transform: none; } }
#pc-foot { position: fixed; z-index: 2; display: none; flex-direction: column; align-items: center; gap: 8px;
  font: 13px Lexend, "Trebuchet MS", sans-serif; color: #c9b3b8; text-shadow: 0 1px 3px rgba(0,0,0,.8); }
#pc-foot .pc-more { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: center; }
#pc-foot .pc-more span { opacity: .8; margin-right: 2px; }
#pc-foot a { color: #fbe3e6; text-decoration: none; padding: 4px 12px; border-radius: 999px; font-weight: 500;
  background: rgba(36,10,18,.7); border: 1px solid rgba(224,71,95,.35); transition: background .12s, border-color .12s; }
#pc-foot a:hover { background: rgba(140,16,40,.85); border-color: #E0475F; }
#pc-foot .pc-meta { font-size: 12px; opacity: .7; }
#canvasA.pc-ken { animation: pcKen 50s ease-in-out infinite alternate; transform-origin: 50% 50%; }
@keyframes pcKen { from { transform: scale(1.02); } to { transform: scale(1.1) translate(-1%, -1%); } }
body > button.fx-box.pc-mid { font-size: 16px !important; font-weight: 500 !important; }
body > input.fx-box { font-size: 17px !important; text-align: center; }
#pc-dash-btn { position: fixed; z-index: 2; display: none; cursor: pointer;
  font: 500 13px Lexend, "Trebuchet MS", sans-serif; color: #E0475F; background: rgba(20,8,14,.9);
  border: 1px solid rgba(179,18,46,.55); border-radius: 10px; padding: 0; }
/* ---------- game pages (Game Menu, Custom Scenario, Leaderboards, ...) ---------- */
div.fx-page { background: radial-gradient(ellipse at 50% 0%, rgba(90,16,32,.35), rgba(10,3,6,.55) 70%) !important; }
div.fx-page > div:not(.fx-line) { background: rgba(14,5,9,.86) !important; backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px);
  font-family: Lexend, "Trebuchet MS", system-ui, sans-serif !important; font-size: 14px !important; }
div.fx-page > div:not(.fx-line) > div { max-width: 1180px; margin: 0 auto; box-sizing: border-box; padding: 22px 20px !important; gap: 12px !important;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)) !important; grid-auto-rows: minmax(88px, auto) !important; }
div.fx-page > div.fx-line:first-of-type, div.fx-page > div.fx-line { background: linear-gradient(180deg, rgba(40,10,18,.95), rgba(20,6,11,.95)) !important;
  border-color: rgba(179,18,46,.55) !important; border-width: 1px !important; }
div.fx-page h1 { font-family: Lexend, "Trebuchet MS", sans-serif !important; font-weight: 600 !important; font-size: 26px !important;
  letter-spacing: .06em; color: #fbecee !important; text-shadow: 0 2px 12px rgba(179,18,46,.45); }
div.fx-page h1::after { content: ""; display: block; width: 64px; height: 2px; margin: 8px auto 0; border-radius: 2px;
  background: linear-gradient(90deg, transparent, #E0475F, transparent); }
div.fx-page button, div.fx-page input, div.fx-page select, div.fx-page textarea {
  font-family: Lexend, "Trebuchet MS", system-ui, sans-serif !important; }
div.fx-page > div:not(.fx-line) button.fx-box {
  font-size: 14px !important; font-weight: 500 !important; color: #f3e6e8 !important; letter-spacing: .02em;
  background: linear-gradient(180deg, rgba(48,14,24,.95), rgba(24,8,14,.97)) !important;
  border: 1px solid rgba(179,18,46,.45) !important; border-radius: 12px !important;
  box-shadow: 0 4px 14px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.06) !important;
  display: flex !important; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 10px 8px !important;
  transition: transform .12s, border-color .12s, box-shadow .12s !important; cursor: pointer; }
div.fx-page > div:not(.fx-line) button.fx-box:hover { transform: translateY(-2px); border-color: #E0475F !important;
  box-shadow: 0 8px 22px rgba(0,0,0,.5), 0 0 18px rgba(179,18,46,.35) !important; }
div.fx-page button.fx-box.pc-hl { border-color: #E0475F !important; color: #ffd4da !important;
  background: linear-gradient(180deg, rgba(120,18,40,.9), rgba(60,10,22,.95)) !important; }
div.fx-page .pc-ico { font-size: 26px; line-height: 1; filter: drop-shadow(0 2px 4px rgba(0,0,0,.5)); }
div.fx-page .pc-lbl { line-height: 1.25; text-align: center; }
/* cards inside pages (e.g. Custom Scenario sections) */
div.fx-page > div:not(.fx-line) div.fx-box { background: rgba(30,10,16,.9) !important; border: 1px solid rgba(179,18,46,.35) !important; border-radius: 12px !important; }
/* footer: Back etc. as pills */
div.fx-page > div.fx-line:last-of-type > div { display: flex; justify-content: center; align-items: center; gap: 12px; }
div.fx-page > div.fx-line:last-of-type button { font-size: 15px !important; font-weight: 500 !important; color: #fbecee !important;
  background: rgba(60,14,26,.9) !important; border: 1px solid rgba(179,18,46,.6) !important; border-radius: 999px !important;
  height: 46px !important; max-height: 60% !important; margin: auto 0 !important; padding: 0 28px !important; min-width: 160px; width: auto !important; flex: 0 0 auto; }
div.fx-page > div.fx-line:last-of-type button:hover { background: rgba(120,18,40,.95) !important; border-color: #E0475F !important; }
#pc-links { position: fixed; z-index: 2; display: none; justify-content: center; align-items: center; gap: 8px; flex-wrap: wrap;
  font: 13px Lexend, "Trebuchet MS", sans-serif; color: #d9c3c7; text-shadow: 0 1px 3px rgba(0,0,0,.8); }
#pc-links a { color: #f28a9a; text-decoration: none; font-weight: 500; }
#pc-links a:hover { color: #fff; text-decoration: underline; }
#pc-links i { font-style: normal; opacity: .6; }
#pc-dash-btn:hover { border-color: #E0475F; box-shadow: 0 0 16px rgba(179,18,46,.3); }
`;
const style = document.createElement("style");
style.textContent = css;
const dim = Object.assign(document.createElement("div"), { id: "pc-dim" });
const card = Object.assign(document.createElement("div"), { id: "pc-card" });
const dash = Object.assign(document.createElement("button"), { id: "pc-dash-btn", textContent: "📊 Dashboard" });
const logo = Object.assign(document.createElement("img"), { id: "pc-logo", src: "assets/logo_title.png", alt: "Crimson Client" });
const foot = Object.assign(document.createElement("div"), { id: "pc-foot" });
dash.onclick = () => window.__fx?.plus?.hud?.openDashboard?.();


// main-page words in the player's language (the game itself already starts in the browser language)
const WORDS = {
    single: { en: "Single player", es: "Un jugador", pt: "Um jogador", fr: "Solo", de: "Einzelspieler", it: "Giocatore singolo", nl: "Singleplayer",
        pl: "Jeden gracz", ru: "Одиночная игра", uk: "Одиночна гра", tr: "Tek oyunculu", ja: "シングルプレイ", ko: "싱글 플레이", zh: "单人游戏",
        "zh-TW": "單人遊戲", he: "שחקן יחיד", ar: "لاعب واحد", id: "Pemain tunggal", vi: "Chơi đơn", sv: "Enspelare", cs: "Jeden hráč",
        ro: "Un jucător", hu: "Egyjátékos", el: "Ένας παίκτης", th: "ผู้เล่นคนเดียว" },
    more: { en: "More games", es: "Más juegos", pt: "Mais jogos", fr: "Plus de jeux", de: "Mehr Spiele", it: "Altri giochi", nl: "Meer games",
        pl: "Więcej gier", ru: "Ещё игры", uk: "Більше ігор", tr: "Daha fazla oyun", ja: "他のゲーム", ko: "더 많은 게임", zh: "更多游戏",
        "zh-TW": "更多遊戲", he: "עוד משחקים", ar: "المزيد من الألعاب", id: "Game lainnya", vi: "Thêm trò chơi", sv: "Fler spel", cs: "Další hry",
        ro: "Mai multe jocuri", hu: "További játékok", el: "Περισσότερα παιχνίδια", th: "เกมอื่น ๆ" },
};
function lang() {
    const l = (navigator.languages?.[0] || navigator.language || "en");
    if (/^zh-(TW|HK|MO|Hant)/i.test(l)) return "zh-TW";
    return l.split("-")[0].toLowerCase();
}
const word = k => WORDS[k][lang()] || WORDS[k].en;
// the game's own translated strings (Multiplayer / Settings), falling back to English
const gameWord = (k, en) => { try { const n = window.__fxWords?.[k], t = n != null && typeof window.L === "function" ? window.L(n) : ""; return t && typeof t === "string" ? t : en; } catch { return en; } };

const links = document.createElement("div");
links.id = "pc-links";
const LINKS = [["Musket", "https://musket.veered.org"], ["Merlot", "https://merlot.vee.red"], ["veered.org", "https://veered.org"]];

// in game: the same links, small, in the bottom-right corner
const more = Object.assign(document.createElement("div"), { id: "pc-more" });
more.innerHTML = `<span>More games</span>` + LINKS.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join("");
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: `
#pc-more { position: fixed; right: 8px; bottom: 5px; z-index: 5; display: none; gap: 7px; align-items: center; font: 500 10px Lexend, "Trebuchet MS", sans-serif;
  color: rgba(243,230,232,.55); opacity: .7; transition: opacity .15s; }
#pc-more:hover { opacity: 1; }
#pc-more a { color: #f28a9a; text-decoration: none; padding: 1px 6px; border-radius: 6px; background: rgba(18,6,11,.7); border: 1px solid rgba(179,18,46,.35); }
#pc-more a:hover { color: #fff; background: rgba(140,16,40,.85); }` }));
setInterval(() => {
    if (!more.isConnected) document.body.appendChild(more);
    const on = (getVar("gameState") ?? 0) === 1;
    if ((more.style.display === "flex") !== on) more.style.display = on ? "flex" : "none";
}, 500);

function attach() {
    if (!style.isConnected) document.head.appendChild(style);
    const canvas = document.getElementById("canvasA");
    if (!dim.isConnected && canvas) canvas.insertAdjacentElement("afterend", dim);
    if (!card.isConnected && canvas) dim.insertAdjacentElement("afterend", card);
    if (!logo.isConnected && canvas) card.insertAdjacentElement("afterend", logo);
    if (!foot.isConnected) document.body.appendChild(foot);
    if (!dash.isConnected) document.body.appendChild(dash);
    if (!links.isConnected) document.body.appendChild(links);
}

// split "🔑 My Account" into a big icon + label on game-page buttons
const ICON_RE = /^\s*([^\p{L}\p{N}\s]+|ℹ️?|i(?=\s))\s+([\s\S]+)$/u;
function decoratePages() {
    document.querySelectorAll("div.fx-page > div:not(.fx-line) button.fx-box").forEach(b => {
        const col = b.style.color.replace(/\s/g, "");
        b.classList.toggle("pc-hl", !!col && col !== "rgb(255,255,255)" && col !== "white");
        if (b.dataset.pcDone === b.textContent) return;
        if (b.children.length) { b.dataset.pcDone = b.textContent; return; }
        const m = ICON_RE.exec(b.textContent);
        if (m) {
            b.textContent = "";
            const ico = Object.assign(document.createElement("span"), { className: "pc-ico", textContent: /^(i|\u2139)/.test(m[1]) ? "ℹ️" : m[1] });
            const lbl = Object.assign(document.createElement("span"), { className: "pc-lbl", textContent: m[2].trim() });
            b.append(ico, lbl);
        }
        b.dataset.pcDone = b.textContent;
    });
}

// ---------- Crimson main menu: our own DOM; the game's menu stays hidden and is driven by clicks ----------
const menu = document.createElement("div");
menu.id = "pc-menu";
menu.innerHTML = `
  <img class="logo" src="assets/logo_title.png" alt="Crimson Client">
  <div class="card">
    <div class="who"><input class="nm" type="text" maxlength="24" spellcheck="false" autocomplete="off"><button class="sw" type="button" title="Color"></button></div>
    <button class="b big" data-go="multi"><span class="ico">⚔️</span><span class="t"></span></button>
    <button class="b mid" data-go="single"><span class="ico">🗡️</span><span class="t"></span></button>
    <button class="b" data-go="settings"><span class="ico">⚙️</span><span class="t"></span></button>
    <div class="last"></div>
  </div>
  <a class="login" href="play.html" style="display:none">🔑 To log in, play from territorial.io — set it up</a>
  <div class="foot"></div>`;
const mcss = document.createElement("style");
mcss.textContent = `
body > .pc-gone, body > button.fx-box.pc-gone:not(.pc-keep), body > input.fx-box.pc-gone:not(.pc-keep), body > div.fx-box.pc-gone:not(.pc-keep) { display: none !important; }
#pc-menu { position: fixed; inset: 0; z-index: 2; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 30px;
  font-family: Lexend, "Trebuchet MS", sans-serif; pointer-events: none; padding-bottom: 3vh; }
#pc-menu > * { pointer-events: auto; }
#pc-menu .logo { width: min(640px, 62vw); height: auto; pointer-events: none; filter: drop-shadow(0 10px 30px rgba(179,18,46,.35)); animation: pcLogoIn .6s cubic-bezier(.2,.8,.2,1); }
#pc-menu .card { position: relative; width: min(400px, 86vw); display: flex; flex-direction: column; gap: 12px; padding: 24px; border-radius: 22px;
  background: linear-gradient(180deg, rgba(36,10,18,.82), rgba(18,6,11,.9)); border: 1px solid rgba(224,71,95,.28);
  box-shadow: 0 30px 80px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.06); animation: pcLogoIn .5s cubic-bezier(.2,.8,.2,1); }
#pc-menu .card::before { content: ""; position: absolute; left: 22px; right: 22px; top: 0; height: 2px; border-radius: 2px; background: linear-gradient(90deg, transparent, #E0475F, transparent); }
#pc-menu .who { display: flex; gap: 10px; margin-bottom: 4px; }
#pc-menu .nm { flex: 1; min-width: 0; height: 50px; box-sizing: border-box; padding: 0 14px; text-align: center; font: 500 17px Lexend, sans-serif; color: #fbecee;
  background: rgba(10,3,6,.55); border: 1px solid rgba(224,71,95,.35); border-radius: 12px; outline: none; }
#pc-menu .nm:focus { border-color: #E0475F; box-shadow: 0 0 0 3px rgba(224,71,95,.18); }
#pc-menu .sw { width: 50px; height: 50px; border-radius: 12px; cursor: pointer; border: 2px solid rgba(255,255,255,.25); box-shadow: inset 0 0 0 2px rgba(0,0,0,.25); }
#pc-menu .b { display: flex; align-items: center; justify-content: center; gap: 10px; height: 46px; cursor: pointer; font: 500 15px Lexend, sans-serif; color: #fbecee;
  background: linear-gradient(180deg, rgba(48,14,24,.95), rgba(24,8,14,.97)); border: 1px solid rgba(179,18,46,.55); border-radius: 12px;
  box-shadow: 0 4px 14px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.06); transition: transform .12s, box-shadow .12s, border-color .12s; }
#pc-menu .b:hover { transform: translateY(-1px); border-color: #E0475F; box-shadow: 0 8px 22px rgba(0,0,0,.5), 0 0 18px rgba(179,18,46,.3); }
#pc-menu .b .ico { font-size: 1.2em; line-height: 1; }
#pc-menu .b.big { height: 72px; font-size: 20px; font-weight: 600; letter-spacing: .05em; color: #fff; background: linear-gradient(180deg, #E0475F, #8E0E24); border-color: #F28A9A; }
#pc-menu .b.mid { height: 54px; font-size: 16px; }
#pc-menu .foot { display: flex; flex-direction: column; align-items: center; gap: 8px; font-size: 13px; color: #c9b3b8; text-shadow: 0 1px 3px rgba(0,0,0,.8); }
#pc-menu .more { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: center; }
#pc-menu .more span { opacity: .8; margin-right: 2px; }
#pc-menu .foot a { color: #fbe3e6; text-decoration: none; padding: 4px 12px; border-radius: 999px; font-weight: 500; background: rgba(36,10,18,.7); border: 1px solid rgba(224,71,95,.35); }
#pc-menu .foot a:hover { background: rgba(140,16,40,.85); border-color: #E0475F; }
#pc-menu .meta { font-size: 12px; opacity: .7; }
#pc-menu .last { font-size: 12px; color: #c9b3b8; text-align: center; min-height: 0; }
#pc-menu .last b { color: #fff; font-weight: 600; }
#pc-menu .login { font-size: 13px; color: #ffe9a8; text-decoration: none; padding: 8px 16px; border-radius: 999px; background: rgba(150,12,36,.6); border: 1px solid rgba(255,214,64,.5); }
#pc-menu .login:hover { background: rgba(196,18,46,.85); }
`;
const nm = menu.querySelector(".nm"), sw = menu.querySelector(".sw");
const ROLES = ["multi", "single", "account", "gamemenu", "swatch", "settings", "lobby"];
let game = {};                                    // role -> the game's (hidden) element
function pushName() {
    const gi = game.name;
    if (!gi) return;
    gi.value = nm.value;
    for (const t of ["input", "change", "keyup"]) gi.dispatchEvent(new Event(t, { bubbles: true }));
}
nm.addEventListener("input", pushName);
nm.addEventListener("blur", pushName);
nm.addEventListener("keydown", e => { if (e.key === "Enter") { pushName(); nm.blur(); } });
sw.onclick = () => game.swatch?.click();
menu.querySelectorAll(".b").forEach(b => b.onclick = () => {
    pushName();
    const target = game[b.dataset.go];
    if (b.dataset.go === "settings") {              // settings grows out of this button
        const win = document.querySelector(".window.settings"), r = b.getBoundingClientRect();
        if (win) {
            const w = Math.min(1800, innerWidth * 0.96), h = Math.min(1100, innerHeight * 0.92);
            win.style.setProperty("--pc-ox", (r.left + r.width / 2 - (innerWidth - w) / 2) + "px");
            win.style.setProperty("--pc-oy", (r.top + r.height / 2 - (innerHeight - h) / 2) + "px");
        }
    }
    target?.click();
});

function tick() {
    attach();
    if (!mcss.isConnected) document.head.appendChild(mcss);
    if (!menu.isConnected) document.body.appendChild(menu);
    decoratePages();
    for (const el of [card, logo, foot, links, dash]) el.style.display = "none";
    // the game's main-menu elements: clan box, name input, the 7 buttons — hidden for good
    document.querySelectorAll("body > div.fx-box").forEach(div => {
        if (div.querySelector("canvas") && CLAN_LABELS.some(l => div.textContent.includes(l))) div.classList.add("pc-gone");
    });
    const buttons = [...document.querySelectorAll("body > button.fx-box")];
    // (re)assign roles whenever the game builds a fresh set of menu buttons (e.g. after leaving a game)
    const fresh = buttons.filter(b => !b.dataset.pcRole);
    if (fresh.length >= 7) {
        fresh.slice(0, 7).forEach((b, i) => b.dataset.pcRole = ROLES[i]);
        // sanity check: if the game's own "Multiplayer" word sits on another button, fix the roles by text
        const mw = gameWord("multi", "Multiplayer");
        const byText = fresh.find(b => b.innerText.includes(mw));
        if (byText && byText.dataset.pcRole !== "multi") {
            const i0 = fresh.indexOf(byText);
            fresh.forEach(b => delete b.dataset.pcRole);
            fresh.slice(i0, i0 + 7).forEach((b, i) => b.dataset.pcRole = ROLES[i]);
        }
    }
    game = {};
    const own = prefs.uiMenu !== false;
    for (const b of buttons) if (b.dataset.pcRole && b.isConnected) { game[b.dataset.pcRole] = b; b.classList.toggle("pc-gone", own); }
    game.name = document.querySelector("body > input.fx-box");
    game.name?.classList.toggle("pc-gone", own);
    const atMenu = own && (getVar("gameState") ?? 0) === 0 && !document.querySelector("div.fx-page");
    if (atMenu) {
        // any menu button the game (re)creates is hidden here — ours are the only ones you see
        for (const b of buttons) b.classList.add("pc-gone");
        document.querySelectorAll("body > input.fx-box").forEach(i => i.classList.add("pc-gone"));
        if (!game.multi) { const mw = gameWord("multi", "Multiplayer"); game.multi = buttons.find(b => b.innerText.includes(mw)); }
        if (!game.name) game.name = document.querySelector("body > input.fx-box");
    } else {
        // outside the main menu, only the known menu buttons stay hidden
        for (const b of buttons) if (!b.dataset.pcRole) b.classList.remove("pc-gone");
    }
    const inMenu = atMenu && !!game.name && !!game.multi;
    menu.style.display = inMenu ? "flex" : "none";
    document.body.classList.toggle("pc-main", own && (getVar("gameState") ?? 0) === 0 && !document.querySelector("div.fx-page"));
    dim.style.display = inMenu ? "block" : "none";
    document.getElementById("canvasA")?.classList.toggle("pc-ken", inMenu);
    document.body.classList.add("pc-ready");
    if (!inMenu) return;
    if (document.activeElement !== nm && nm.value !== game.name.value) nm.value = game.name.value;
    if (game.swatch) sw.style.background = getComputedStyle(game.swatch).backgroundColor;
    const set = (k, txt) => { const t = menu.querySelector(`[data-go="${k}"] .t`); if (t.textContent !== txt) t.textContent = txt; };
    set("multi", gameWord("multi", "Multiplayer")); set("single", word("single")); set("settings", gameWord("settings", "Settings"));
    menu.querySelector(".login").style.display = location.hostname === "veered-org.github.io" ? "inline-block" : "none";
    const lastEl = menu.querySelector(".last"), h = tracker.history();
    const lk = h.length + ":" + (h[0]?.id || "");
    if (lastEl.dataset.k !== lk) {
        lastEl.dataset.k = lk;
        const g = h.find(x => !x.replay), mp = h.filter(x => !x.replay && x.mode !== "single"), w = mp.filter(x => x.won).length;
        const t = s => Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0");
        lastEl.innerHTML = g ? `Last game: <b>${g.won ? "🏆 won" : "#" + g.place}</b> of ${g.players} · ${t(g.duration)}${g.kills?.length ? " · " + g.kills.length + " kills" : ""}`
            + (mp.length ? `<br>${mp.length} games · ${w} wins` : "") : "";
    }
    const wins = String(window.__fx?.wins?.count ?? 0), foot2 = menu.querySelector(".foot");
    if (foot2.dataset.k !== lang() + wins) {
        foot2.dataset.k = lang() + wins;
        foot2.innerHTML = `<div class="more"><span>${word("more")}</span>` + LINKS.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`).join("") + `</div>`
            + `<div class="meta">🏆 ${wins} · Crimson Client</div>`;
    }
}
const safeTick = () => { try { tick(); } catch (e) { console.error("[crimson menu]", e); document.body.classList.add("pc-ready"); } };
setInterval(safeTick, 250);
new MutationObserver(safeTick).observe(document.body, { childList: true });   // hide the game's menu the moment it appears
setTimeout(() => document.body.classList.add("pc-ready"), 4000);


// open an entry of the game's own "Game Menu" page (used by the Settings > Game menu tab)
const GM_ORDER = ["My Account", "Leaderboards", "Logs", "Clan Charts", "Replay", "Gold Transfer", "Propaganda", "Join Lobby 2", "Settings",
    "Account Recovery", "Links", "Game Version", "Delete Data", "Privacy Settings"];
export function openGameMenuItem(label) {
    const all = [...document.querySelectorAll("body > button")];
    const gm = all.find(b => b.dataset.pcRole === "gamemenu") || all.find(b => /Game Menu/i.test(b.innerText));
    if (!gm) return;
    gm.click();
    let tries = 0;
    const t = setInterval(() => {
        const grid = [...document.querySelectorAll("div.fx-page > div:not(.fx-line) button")];
        const btn = grid.find(b => b.textContent.replace(/\s+/g, " ").includes(label)) || (grid.length >= GM_ORDER.length ? grid[GM_ORDER.indexOf(label)] : null);
        if (btn || ++tries > 20) { clearInterval(t); btn?.click(); }
    }, 80);
}
window.__crimsonOpenGameMenuItem = openGameMenuItem;
