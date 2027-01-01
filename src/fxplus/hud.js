// FX Plus HUD: compact in-game panel, alert toasts, end-of-game report, dashboard link.
import * as C from "./core.js";
import tracker from "./tracker.js";
import scouting from "./scouting.js";
import gamelog from "./gamelog.js";
import { prefs, setPref, prefLabels } from "./prefs.js";
import { escapeHtml as esc } from "../utils.js";
import { renderStory } from "./storyUI.js";
import { narrate, hush } from "./sounds.js";

const css = `
#fxp-hud{position:fixed;right:10px;top:10px;width:154px;pointer-events:auto;z-index:20;font:12px Lexend,"Trebuchet MS",sans-serif;color:#eef;
 background:rgba(8,12,28,.74);border:1px solid rgba(255,255,255,.25);border-radius:8px;padding:8px 9px;display:none;user-select:none}
#fxp-hud .row{display:flex;justify-content:space-between;align-items:center;gap:6px;margin:2px 0}
#fxp-hud .bar{height:9px;background:rgba(255,255,255,.12);border-radius:5px;overflow:hidden;margin:3px 0 5px}
#fxp-hud .bar>div{height:100%;background:linear-gradient(90deg,#8E0E24,#E0475F 70%,#ffd35c);transition:width .3s}
#fxp-hud .big{font-weight:bold;font-size:13px}
#fxp-hud{font-family:Lexend,"Trebuchet MS",sans-serif!important;background:linear-gradient(180deg,rgba(36,10,18,.88),rgba(18,6,11,.9))!important;border:1px solid rgba(179,18,46,.5)!important;border-radius:12px!important;padding:7px 8px!important;box-shadow:0 6px 20px rgba(0,0,0,.45)}
#fxp-hud .lab{color:#c9b3b8;font-size:11px}#fxp-hud b{font-size:13px;color:#fff}
#fxp-hud .sub{font-size:11.5px;color:#c9b3b8;margin-top:-2px}
#fxp-hud b.tr{font-size:15px;font-variant-numeric:tabular-nums}#fxp-hud b.tr.cap{color:#ffd35c}
#fxp-hud .ticks{display:grid;grid-template-columns:repeat(10,1fr);gap:2px;margin:3px 0 7px}
#fxp-hud .ticks i{height:9px;border-radius:3px;background:rgba(255,255,255,.12)}
#fxp-hud .ticks i.on{background:linear-gradient(90deg,#8E0E24,#E0475F)}#fxp-hud .ticks.pay i{background:#ffd35c}
#fxp-hud #fxp-tfill{height:100%;background:linear-gradient(90deg,#8E0E24,#E0475F 70%,#ffd35c);transition:width .2s}
#fxp-hud .xp{margin-top:5px;padding:4px 5px;border-radius:8px;text-align:center;font-weight:600;font-size:11.5px;background:rgba(255,255,255,.06)}
#fxp-hud .xp.go{background:rgba(40,160,90,.25);color:#8dffb6;border:1px solid rgba(80,220,130,.45)}
#fxp-hud .peace{all:unset;box-sizing:border-box;display:block;width:100%;margin-top:6px;padding:4px 5px;border-radius:8px;text-align:center;cursor:pointer;font:600 11.5px Lexend,sans-serif;color:#fff;background:linear-gradient(180deg,#4f8fd9,#2a5fa8);border:1px solid #8fbaf0}#fxp-hud .peace:hover{filter:brightness(1.15)}
#fxp-hud .tgt{all:unset;box-sizing:border-box;display:block;width:100%;margin-top:5px;padding:4px 6px;border-radius:8px;cursor:pointer;font:500 11px Lexend,sans-serif;color:#ffe9a8;background:rgba(150,12,36,.45);border:1px solid rgba(255,214,64,.55);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#fxp-hud .tgt:hover{background:rgba(196,18,46,.7)}
#fxp-hud .icons{display:flex;gap:4px;margin-top:6px}#fxp-hud .icons button{all:unset;flex:1;text-align:center;cursor:pointer;padding:3px 0;border-radius:7px;font-size:14px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)}#fxp-hud .icons button:hover{background:rgba(179,18,46,.45)}
#fxp-hud .xp.wait{color:#ffd35c}#fxp-hud .xp.info{color:#c9b3b8}#fxp-hud .xp.warn{color:#ff8a80}
#fxp-hud .go{color:#7dff9a}#fxp-hud .wait{color:#ffd35c}#fxp-hud .warn,#fxp-hud .high{color:#ff7a6e}#fxp-hud .info{color:#aac4ff}
#fxp-hud ul{margin:4px 0 0;padding-left:15px}#fxp-hud li{margin:2px 0}
#fxp-hud button{font:inherit;color:#eef;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.25);border-radius:5px;padding:2px 7px;cursor:pointer}
#fxp-hud button:hover{background:rgba(255,255,255,.22)}
#fxp-hud .prefs{display:none;margin-top:5px;border-top:1px solid rgba(255,255,255,.2);padding-top:5px}
#fxp-hud .prefs label{display:block;cursor:pointer}
#fxp-toasts{position:fixed;top:56px;left:50%;transform:translateX(-50%);z-index:21;display:flex;flex-direction:column;gap:5px;align-items:center;pointer-events:none}
.fxp-toast{font:600 13.5px Lexend,"Trebuchet MS",sans-serif;color:#fff;padding:7px 16px;border-radius:999px;background:linear-gradient(180deg,rgba(40,12,20,.94),rgba(18,6,11,.95));border:1px solid #ffd35c;
 box-shadow:0 2px 10px rgba(0,0,0,.5);transition:opacity .5s}
.fxp-toast.high{border-color:#ff4b3e;background:linear-gradient(180deg,rgba(120,12,24,.95),rgba(60,6,12,.95))}.fxp-toast.low{border-color:rgba(224,71,95,.5)}
#fxp-report .cols{display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:start}#fxp-report .cols>div>h3:first-child{margin-top:0}#fxp-report ul{margin:0;padding-left:18px}@media(max-width:760px){#fxp-report .cols{grid-template-columns:1fr}}
#fxp-report{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:30;width:min(1040px,calc(96vw / var(--pc-zoom,1)));max-height:calc(92vh / var(--pc-zoom,1));overflow:auto;box-sizing:border-box;
 background:linear-gradient(180deg,rgba(40,12,20,.97),rgba(18,6,11,.98));color:#f3e6e8;border:1px solid rgba(224,71,95,.5);border-radius:18px;padding:18px 22px;font:13px Lexend,"Trebuchet MS",sans-serif;display:none;box-shadow:0 24px 70px rgba(0,0,0,.6)}
#fxp-report h2{margin:0 0 10px;font-size:20px;font-weight:700;color:#fff}#fxp-report .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:8px 0}
#fxp-report .stat{background:rgba(255,255,255,.05);border:1px solid rgba(224,71,95,.2);border-radius:10px;padding:8px 10px;color:#c9b3b8;font-size:11.5px}#fxp-report .stat b{color:#fff}#fxp-report .stat b{display:block;font-size:16px}
#fxp-report li{margin:4px 0}#fxp-report .go{color:#7dff9a}#fxp-report .warn,#fxp-report .mid{color:#ffd35c}#fxp-report .high{color:#ff7a6e}
#fxp-report button{font:500 13px Lexend,sans-serif;color:#fff;background:linear-gradient(180deg,#E0475F,#8E0E24);border:1px solid #F28A9A;border-radius:10px;padding:6px 14px;cursor:pointer;margin-right:6px}#fxp-report button+button{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.2)}#fxp-report h3{color:#ff8fa1;font-size:13.5px;font-weight:600;margin:12px 0 6px}
#fxp-report section[hidden]{display:none}#fxp-report .top{display:flex;justify-content:space-between;align-items:center;gap:14px;margin-bottom:12px}#fxp-report .top h2{margin:0}
#fxp-report .tabs{display:flex;gap:2px;padding:3px;border-radius:11px;background:rgba(0,0,0,.3)}#fxp-report .tabs button{all:unset;box-sizing:border-box;cursor:pointer;padding:4px 14px;border-radius:8px;font-size:12.5px;font-weight:500;color:#c9b3b8}
#fxp-report .tabs button:hover{color:#fff}#fxp-report .tabs button.on{background:#a5142f;color:#fff}#fxp-report button:focus-visible{outline:2px solid #ffd640;outline-offset:2px}
#fxp-report .coach{list-style:none;padding:0;max-height:330px;overflow:auto}#fxp-report .coach li{color:#f3e6e8;line-height:1.4;padding-left:16px;position:relative;margin:7px 0}#fxp-report .coach li:before{content:"";position:absolute;left:0;top:.45em;width:7px;height:7px;border-radius:50%;background:#aac4ff}
#fxp-report .coach li.go:before{background:#7dff9a}#fxp-report .coach li.warn:before,#fxp-report .coach li.mid:before{background:#ffd35c}#fxp-report .coach li.high:before{background:#ff7a6e}
#fxp-report .foot{margin-top:12px;display:flex;justify-content:flex-end;gap:6px}#fxp-report .foot button{margin:0;background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.2)}#fxp-report .foot #fxp-rep-close{background:linear-gradient(180deg,#E0475F,#8E0E24);border-color:#F28A9A}
`;
const style = document.createElement("style");
style.textContent = css;
document.head.appendChild(style);

const hud = document.createElement("div");
hud.id = "fxp-hud";
hud.innerHTML = `
 <div class="row"><span class="lab">Troops</span><b id="fxp-troops" class="tr"></b></div>
 <div class="bar"><div id="fxp-tfill" style="width:0"></div></div>
 <div class="row"><span class="lab">Land income in</span><b id="fxp-tick"></b></div>
 <div class="ticks" id="fxp-ticks">${"<i></i>".repeat(10)}</div>
 <div class="row"><span class="lab">Interest</span><b id="fxp-rate"></b></div>
 <div class="bar"><div id="fxp-fill" style="width:0"></div></div>
 <div class="row sub"><span id="fxp-cap"></span></div>
 <div class="row"><span class="lab">Income</span><b id="fxp-income"></b></div>
 <div class="row"><span class="lab">Players</span><b id="fxp-players"></b></div>
 <div class="xp" id="fxp-expand"></div>
 <button class="tgt" id="fxp-target" style="display:none"></button>
 <div class="icons"><button id="fxp-i-dash" title="Dashboard">📊</button><button id="fxp-i-set" title="Settings">⚙️</button><button id="fxp-i-keys" title="Keys (?)">⌨️</button></div>
 <button class="peace" id="fxp-peace" style="display:none"><span>🕊️ Peace</span><i class="pv"><b></b></i></button>
 <ul id="fxp-recs" style="display:none"></ul>
 <button id="fxp-dash" style="display:none"></button><button id="fxp-gear" style="display:none"></button><div class="prefs" id="fxp-prefs"></div>`;
document.body.appendChild(hud);
const $ = id => hud.querySelector("#" + id) || report.querySelector("#" + id) || document.getElementById(id);

const prefsBox = $("fxp-prefs");
for (const [k, label] of Object.entries(prefLabels)) {
    const l = document.createElement("label");
    l.innerHTML = `<input type="checkbox" ${prefs[k] ? "checked" : ""}> ${label}`;
    l.querySelector("input").addEventListener("change", e => setPref(k, e.target.checked));
    prefsBox.appendChild(l);
}
$("fxp-gear").onclick = () => prefsBox.style.display = prefsBox.style.display === "block" ? "none" : "block";

const toasts = document.createElement("div");
toasts.id = "fxp-toasts";
document.body.appendChild(toasts);

const report = document.createElement("div");
report.id = "fxp-report";
document.body.appendChild(report);

function toast(a) {
    const el = document.createElement("div");
    el.className = "fxp-toast " + a.level;
    el.textContent = (a.level === "high" ? "⚠ " : "") + a.text;
    toasts.prepend(el);
    while (toasts.children.length > 4) toasts.lastChild.remove();
    setTimeout(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 600); }, a.level === "high" ? 6000 : 4000);
}

/* ---------- dashboard on the left monitor ---------- */
let dash = null;
export async function openDashboard() {
    const url = location.hostname !== "veered-org.github.io" ? "https://veered-org.github.io/crimson/dashboard.html" : "dashboard.html";
    // open within the click (popup blockers), then move it to the left-most screen
    dash = window.open(url, "fxplus-dashboard", "width=1280,height=860,popup=yes");
    try { dash?.focus(); } catch { }
    try {
        if (dash && "getScreenDetails" in window) {
            const sd = await window.getScreenDetails();
            const left = sd.screens.reduce((a, b) => (b.left < a.left ? b : a));
            if (sd.screens.length > 1) { dash.moveTo(left.availLeft, left.availTop); dash.resizeTo(left.availWidth, left.availHeight); }
        }
    } catch (e) { console.warn("[crimson] screen details unavailable", e); }
}
$("fxp-dash").onclick = openDashboard;
document.head.appendChild(Object.assign(document.createElement("style"), { textContent: `
#fxp-hud .peace .pv{display:none;height:5px;margin:3px 2px 0;border-radius:3px;background:rgba(0,0,0,.35);overflow:hidden}
#fxp-hud .peace .pv b{display:block;height:100%;width:0;border-radius:3px;background:linear-gradient(90deg,#8dffb6,#fff);transition:width .3s}
#fxp-hud .peace.voting .pv{display:block}
#fxp-hud .peace.voted{cursor:default;filter:saturate(.8)}` }));
$("fxp-peace").onclick = e => { e.stopPropagation(); window.__fxPeace?.act?.(); };
$("fxp-target").onclick = e => { e.stopPropagation(); window.__crimsonAttackBest?.(); };
$("fxp-i-dash").onclick = e => { e.stopPropagation(); openDashboard(); };
$("fxp-i-set").onclick = e => { e.stopPropagation(); window.__fx?.WindowManager?.openWindow("settings"); };
$("fxp-i-keys").onclick = e => { e.stopPropagation(); window.__crimsonKeys?.(); };

const channel = new BroadcastChannel("fxplus");
function onDashMessage(m) {
    if (!m || typeof m !== "object") return;
    if (m.type === "hello") { sendStore(); pushSnapshot(true); }
    if (m.type === "notesChanged") scouting.reload?.();
    if (m.type === "setPlayer" && m.name) { if ("tag" in m) scouting.setTag(m.name, m.tag); if ("note" in m) scouting.setNote(m.name, m.note); sendStore(); }
}
channel.onmessage = e => onDashMessage(e.data);
// the dashboard may live on another site (extension mode): talk through window.postMessage too
window.addEventListener("message", e => {
    if (e.origin === "https://veered-org.github.io" && e.data?.type === "hello" && e.source && e.source !== window) dash = e.source;
    if (dash && e.source === dash) onDashMessage(e.data);
});
function post(msg) {
    try { channel.postMessage(msg); } catch { }
    try { if (dash && !dash.closed) dash.postMessage(msg, "*"); } catch { }
}
function sendStore() {
    post({ type: "store", history: localStorage.getItem("fxp_history") || "[]", players: localStorage.getItem("fxp_players") || "{}" });
}

function snapshot() {
    const G = tracker.current(), me = C.me();
    if (!G || !C.inGame()) return { live: false, t: Date.now() };
    const bal = C.balances(), land = C.lands();
    const alive = C.alivePlayers();
    const lb = alive.slice().sort((a, b) => land[b] - land[a]);
    const tail = G.samples.slice(-600);
    const topNow = lb.filter(p => p !== me).slice(0, 5);
    const nbIds = new Set(G.neighbors.filter(n => !n.ally).slice(0, 4).map(n => n.p));
    const chartIds = [...new Set([...topNow, ...nbIds])].slice(0, 7);
    return {
        live: true, t: Date.now(), spawn: C.isSpawnPhase(), elapsed: tail.length ? tail[tail.length - 1].t : 0,
        team: G.team, alive: alive.length, rank: lb.indexOf(me) + 1,
        me: { name: G.names[me], bal: bal[me], land: land[me], den: C.density(me), ...(G.timer || {}) },
        expand: G.expand, emptyTotal: G.emptyLand?.total ?? 0,
        recs: G.recs, alerts: G.alerts.slice(0, 20), feed: G.feed.slice(0, 40),
        neighbors: G.neighbors.slice(0, 14).map(({ hist, ...n }) => n),
        leaderboard: lb.slice(0, 20).map(p => ({ p, name: G.names[p], land: land[p], bal: bal[p], me: p === me, ally: C.allied(p, me), bot: C.isBot(p), badge: C.isBot(p) ? null : scouting.badge(G.names[p]) })),
        humans: alive.filter(p => !C.isBot(p) && p !== me).map(p => ({ name: G.names[p], land: land[p], badge: scouting.badge(G.names[p]) })),
        series: {
            t: tail.map(s => Math.round(s.t)),
            lines: [me, ...chartIds].map(p => ({ name: G.names[p], me: p === me, ally: p !== me && C.allied(p, me), land: tail.map(s => s.land[p]), bal: tail.map(s => s.bal[p]) })),
            rate: tail.map(s => s.rate / 100), soft: tail.map(s => s.soft),
        },
        coach: { idleCap: G.coach.idleCap, unusedLand: G.coach.unusedLand },
    };
}
let lastPush = 0;
function pushSnapshot(force) {
    const now = Date.now();
    if (!force && now - lastPush < 700) return;
    lastPush = now;
    try { post({ type: "snapshot", data: snapshot() }); } catch (e) { console.error(e); }
}

/* ---------- HUD refresh ---------- */
// the game drops foreign nodes from <body> during start-up: re-attach ours when that happens
function ensureAttached() {
    if (!style.isConnected) document.head.appendChild(style);
    for (const el of [hud, toasts, report]) if (!el.isConnected) document.body.appendChild(el);
}
function updateHud() {
    ensureAttached();
    const G = tracker.current();
    // visible for the whole game (also when dead, spectating or on the end screen) except spawn selection
    const show = prefs.enabled && prefs.hud && C.state() !== 0 && !C.isSpawnPhase() && !!window.__fxHooks?.includes("hideStats");
    hud.style.display = show ? "block" : "none";
    window.__fxHideStats = show;
    if (!show || !G || !G.timer) return;
    const t = G.timer;
    $("fxp-rate").textContent = (t.rate / 100).toFixed(2) + "%";
    $("fxp-fill").style.width = Math.min(100, t.fill * 100).toFixed(1) + "%";
    // 100% of the soft cap = peak interest (it falls above); the real cap is the hard cap (150%)
    const atHard = t.hard > 0 && t.fill * t.soft >= t.hard * 0.995;
    $("fxp-cap").innerHTML = atHard ? `<span class="warn">At cap (150%)</span>` : t.capped ? `<span class="warn">Interest falling</span>` : `Peak in ${isFinite(t.ticksToCap) ? t.ticksToCap.toLocaleString() + " ticks" : "–"}`;
    const gain = window.__fxInc?.().gain?.() ?? 0;
    $("fxp-income").textContent = "+" + C.fmt(gain);
    $("fxp-players").textContent = String(C.alivePlayers().length);
    const ex = G.expand, el = $("fxp-expand"), key = (prefs.expandKey || "").toUpperCase();
    const peace = window.__fxPeace?.state?.() || 0, pb = $("fxp-peace");
    const vote = window.__fxVote?.(), open = !!vote?.[4];
    pb.style.display = peace || open ? "block" : "none";
    el.style.display = peace || open ? "none" : "block";
    pb.classList.toggle("voting", open);
    pb.classList.toggle("voted", open && peace !== 2);
    if (peace || open) {
        const pct = open ? Math.min(100, Math.round(100 * vote[0] / Math.max(1, vote[1]))) : 0;
        const st = !!window.__fxStalemate?.(), word = st ? "Stalemate" : "Peace";   // the game ends a peace vote in a stalemate until someone holds half the land
        const txt = !open ? (st ? "🤝 Call Stalemate" : "🕊️ Peace") : `${st ? "🤝" : "🕊️"} ${peace === 2 ? "Vote " + word.toLowerCase() + " · " : word + " "}${pct}%`;
        const sp = pb.firstElementChild;
        if (sp.textContent !== txt) sp.textContent = txt;
        pb.title = open ? `${vote[0].toLocaleString()} of ${vote[1].toLocaleString()} needed` : "";
        pb.querySelector(".pv b").style.width = pct + "%";
    }
    const tb = $("fxp-target"), bt = G.bestTarget;
    tb.style.display = bt != null && C.alive(bt) ? "block" : "none";
    const joining = G.joinTarget && G.joinTarget.p === bt && (Date.now() - G.startedAt) / 1000 < G.joinTarget.until;
    if (bt != null) tb.textContent = `${joining ? "🤝 Join: " : "🎯 "}${C.nameOf(bt)}${prefs.attackKey ? " · " + prefs.attackKey.toUpperCase() : ""}`;
    if (el.dataset.flash) { /* keep the hotkey feedback visible */ }
    else if (el.dataset.cue) { el.className = "xp go"; el.textContent = el.dataset.cue; }   // opening coach
    else if (el.dataset.cuewait) { el.className = "xp wait"; el.textContent = el.dataset.cuewait; }
    else if (G.slowDown) { el.className = "xp wait"; el.textContent = "Slow down: let troops build"; }
    else if (G.thin) { el.className = "xp warn"; el.textContent = "Too thin: let troops build"; }
    else if (!ex) {
        const m = tracker.nextMove(), k = key ? key + " to " : "";
        el.className = "xp " + (m.kind === "attack" || m.kind === "boat" ? "go" : m.kind === "wait" ? "wait" : "info");
        el.textContent = m.kind === "boat" ? `${k}boat to ${m.boat.name}` : m.kind === "attack" ? (tracker.addingTo(m.p) ? `${k}add troops` : `${k}attack target`) : m.kind === "wait" ? (m.boat ? "Boat: 30% or less" : "Attacking…") : "No empty land";
    }
    else if (ex.now && !G.preferAttack && C.expanding(C.me())) { el.className = "xp wait"; el.textContent = `Expanding… ${C.fmt(C.expandingTroops(C.me()))} still out`; }
    else if (ex.now && G.preferAttack && bt != null) { el.className = "xp go"; el.textContent = `${key ? key + " to attack " : "Attack "}${C.nameOf(bt)}`; }
    else if (ex.now) { el.className = "xp go"; el.textContent = key ? `${key} to expand now` : "Expand now"; }
    else { el.className = "xp wait"; el.textContent = `Expand in ${isFinite(ex.wait) ? C.fmtTime(ex.wait) : "a bit"}`; }
}

tracker.onUpdate(ev => {
    if (ev.type === "alert" && prefs.alertsOnMap && prefs.alertLevel !== "off" && (prefs.alertLevel === "all" || ev.alert.level === "high")) toast(ev.alert);
    if (ev.type === "tick") { updateHud(); pushSnapshot(false); }
    if (ev.type === "start") closeReport();
    if (ev.type === "report") { showReport(ev.report); post({ type: "report", data: ev.report }); sendStore(); updateHud(); pushSnapshot(true); }
});
setInterval(() => { if (!tracker.current()) { updateHud(); pushSnapshot(false); } }, 1500);

/* ---------- end-of-game report ---------- */
// this game vs your previous 10 (same kind of game)
function trendHtml(r) {
    const prev = tracker.history().filter(g => g.id !== r.id && !g.replay && g.mode === r.mode && g.duration >= 20).slice(0, 10);
    if (prev.length < 3) return "";
    const avg = f => prev.reduce((s, g) => s + f(g), 0) / prev.length;
    const row = (label, now, before, fmt, lowerBetter) => {
        const better = lowerBetter ? now < before : now > before, same = Math.abs(now - before) < 1e-9;
        return `<div class="stat">${label}<b>${fmt(now)} <span style="color:${same ? "#c9b3b8" : better ? "#8dffb6" : "#ff8a80"}">${same ? "=" : better ? "▲" : "▼"}</span></b><small style="opacity:.7">avg ${fmt(before)}</small></div>`;
    };
    const wins = prev.filter(g => g.won).length;
    return `<h3>vs your last ${prev.length}</h3><div class="stats">
        ${row("Place", r.place / Math.max(1, r.players), avg(g => g.place / Math.max(1, g.players)), x => "top " + Math.max(1, Math.round(100 * x)) + "%", true)}
        ${row("Peak share", r.peakShare, avg(g => g.peakShare || 0), x => (100 * x).toFixed(1) + "%")}
        ${row("Idle past peak", r.idleCap || 0, avg(g => g.idleCap || 0), x => C.fmtTime(x), true)}
        ${(() => { const po = prev.filter(g => g.opening); return r.opening && po.length >= 3 ? row("Opening", r.opening.score, po.reduce((s, g) => s + g.opening.score, 0) / po.length, x => String(Math.round(x))) : ""; })()}
        <div class="stat">Wins<b>${wins} of ${prev.length}</b></div></div>`;
}
// what wins: first-minute habits vs opening score, over every opening logged
// your first minute vs the 3 biggest openers: sends · typical % (sends at players)
function openingCardHtml(c) {
    if (!c) return "";
    const cell = x => x.n ? `${Math.round(x.n * 10) / 10} · ${x.pct}%${x.pl >= 0.5 ? ` <small style="opacity:.7">(${Math.round(x.pl * 10) / 10} at players)</small>` : ""}` : "–";
    const diff = (m, t) => (t.n - m.n >= 1.5 ? ' style="color:#ffd35c"' : "");
    return `<h3>Opening vs the top 3 <small style="opacity:.6;font-weight:400">${esc(c.tops.join(", "))}</small></h3>
    <table style="width:100%;border-collapse:collapse;font-size:.92em"><tr style="opacity:.7"><td></td><td>You</td><td>Top 3</td></tr>
    <tr><td>First send</td><td>${c.myFirst != null ? c.myFirst.toFixed(1) + " s" : "–"}</td><td>${c.topFirst != null ? c.topFirst.toFixed(1) + " s" : "–"}</td></tr>
    ${c.rows.map(r => `<tr><td>${r.w}</td><td${diff(r.me, r.top)}>${cell(r.me)}</td><td>${cell(r.top)}</td></tr>`).join("")}
    <tr><td>Land at 60 s</td><td><b>${C.fmt(c.myLand)}</b></td><td><b>${C.fmt(c.topLand)}</b></td></tr></table>`;
}

function whatWinsHtml() {
    const w = gamelog.whatWins();
    if (w.openings < 10) return `<h3>What wins</h3><p style="opacity:.75">${w.openings} openings logged so far; the table fills in after a few games.</p>`;
    const f = x => x == null ? "–" : String(Math.round(x));
    return `<h3>What wins <small style="opacity:.6;font-weight:400">${w.openings} openings · ${w.games} games</small></h3>
      <table style="width:100%;border-collapse:collapse;font-size:12px;table-layout:fixed">${w.features.map(ft => `
        <tr><td colspan="4" style="padding:6px 0 2px;color:#e9c46a">${ft.label}</td></tr>
        <tr>${ft.buckets.map(b => `<td style="padding:3px 4px;border-radius:6px;${b.label === ft.best ? "background:rgba(141,255,182,.16);" : ""}${b.label === ft.you ? "outline:1px dashed #e9c46a;" : ""}">${b.label}<br><b>${f(b.score)}</b> <small style="opacity:.6">n${b.n}</small></td>`).join("")}</tr>`).join("")}
      </table><p style="opacity:.6;font-size:11px;margin:4px 0 0">Number = average opening score. Green = best. Dashed = you, most often.</p>`;
}
export function showWhatWins() {
    ensureAttached();
    report.innerHTML = `${whatWinsHtml()}<div style="margin-top:10px"><button id="fxp-rep-close">Close</button></div>`;
    report.style.display = "block";
    $("fxp-rep-close").onclick = () => report.style.display = "none";
}
let playing = null;
function closeReport() { playing?.stop(); playing = null; hush(); report.style.display = "none"; }
function showReport(r) {
    if (r.replay || r.duration < 20) return;
    ensureAttached();
    playing?.stop(); playing = null;
    const s = tracker.story(), stat = (label, v) => `<div class="stat">${label}<b>${v}</b></div>`;
    const tabs = [...(s ? [["story", "Story"]] : []), ["coach", "Coach"], ["stats", "Numbers"]];
    report.innerHTML = `
      <div class="top"><h2>${r.won ? "🏆 You won" : (r.reason === "left" ? "You left: place " : "Game over: place ") + r.place + " of " + r.players}</h2>
        <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-tab="${k}">${l}</button>`).join("")}</div></div>
      ${s ? `<section data-tab="story"></section>` : ""}
      <section data-tab="coach"><div class="cols"><div><h3>Coach</h3><ul class="coach">${r.coach.map(n => `<li class="${n.level}">${esc(n.text)}</li>`).join("")}</ul></div>
        <div>${openingCardHtml(r.openingCard) || "<h3>Opening</h3><p>Shown for games with at least 3 players.</p>"}</div></div></section>
      <section data-tab="stats"><div class="cols"><div><h3>This game</h3><div class="stats">
        ${stat("Time", C.fmtTime(r.duration))}${stat("Peak land", C.fmt(r.peakLand) + " px")}${stat("Peak share", (r.peakShare * 100).toFixed(1) + "%")}
        ${stat("Peak troops", C.fmt(r.peakTroops))}${r.opening ? stat("Opening", `#${r.opening.rank} of ${r.opening.of}`) : ""}${stat("Kills", r.kills.length)}
        ${stat(r.killedBy ? "Killed by" : "Attacks", esc(r.killedBy ?? String(r.attacks)))}</div>${trendHtml(r)}</div><div>${whatWinsHtml()}</div></div></section>
      <div class="foot">${s ? `<button id="fxp-rep-say">Read aloud</button>` : ""}<button id="fxp-rep-dash">Full report on dashboard</button><button id="fxp-rep-close">Close</button></div>`;
    report.style.display = "block";
    const open = k => {
        report.querySelectorAll(".tabs button").forEach(b => { b.classList.toggle("on", b.dataset.tab === k); b.setAttribute("aria-selected", b.dataset.tab === k); });
        report.querySelectorAll("section").forEach(x => x.hidden = x.dataset.tab !== k);
        if (k !== "story") playing?.stop();
        else if (!playing) playing = renderStory(report.querySelector('section[data-tab="story"]'), s);
    };
    report.querySelectorAll(".tabs button").forEach(b => b.onclick = () => open(b.dataset.tab));
    open(tabs[0][0]);
    const say = $("fxp-rep-say");
    let talking = false;
    const quiet = () => { talking = false; say.textContent = "Read aloud"; };
    if (say) say.onclick = () => {
        if (talking) { hush(); return quiet(); }
        talking = narrate([s.headline, ...s.lines.map(l => l.text)], quiet);
        say.textContent = talking ? "Stop reading" : "No voice in this browser";
    };
    $("fxp-rep-close").onclick = closeReport;
    $("fxp-rep-dash").onclick = () => { closeReport(); openDashboard(); };
}

export default { openDashboard, showWhatWins, showReport };
