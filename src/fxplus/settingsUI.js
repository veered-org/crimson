// Crimson settings: tabbed, multi-column, compact — no scrolling for normal sections.
import { prefs, setPref, prefLabels, prefGroups } from "./prefs.js";
import { SUGGESTED_START, countryCode, flagEmoji } from "./controls.js";
import { buildKeyEditor } from "./keyEditor.js";

const css = `
.window.settings.pc-settings { width: min(1800px, 96vw) !important; height: min(1100px, 92vh) !important; max-height: none !important;
  top: 50% !important; left: 50% !important; transform: translate(-50%, -50%); margin: 0 !important;
  display: flex; flex-direction: column; padding: 14px 18px !important; box-sizing: border-box;
  font: 13px/1.35 Lexend, "Trebuchet MS", sans-serif !important; color: #f3e6e8;
  background: linear-gradient(180deg, rgba(34,12,20,.97), rgba(16,6,10,.98)) !important;
  border: 1px solid rgba(179,18,46,.5) !important; border-radius: 14px !important; box-shadow: 0 24px 70px rgba(0,0,0,.6); }
.window.settings.pc-settings { animation: pcExpand .34s cubic-bezier(.2,.9,.25,1); transform-origin: var(--pc-ox, 50%) var(--pc-oy, 50%); }
@keyframes pcExpand { from { opacity: 0; transform: translate(-50%, -50%) scale(.2); } to { opacity: 1; transform: translate(-50%, -50%) scale(1); } }
.pc-settings .pc-x { all: unset; position: absolute; top: 10px; right: 14px; width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; cursor: pointer; font: 400 26px Lexend, sans-serif; color: #d9c3c7; border-radius: 10px; }
.pc-settings .pc-x:hover { background: rgba(179,18,46,.45); color: #fff; }
.pc-settings > h1, .pc-settings > .pc-body, .pc-settings > footer, .pc-settings > .pc-x { zoom: var(--pc-zoom, 1); }
.pc-settings > h1 { font-size: 18px !important; margin: 0 0 10px !important; color: #E0475F; font-weight: 600; letter-spacing: .04em; }
.pc-settings .pc-body { flex: 1; min-height: 0; display: grid; grid-template-columns: 170px 1fr; gap: 14px; }
.pc-settings .pc-tabs { display: flex; flex-direction: column; gap: 2px; overflow: auto; border-right: 1px solid rgba(179,18,46,.25); padding-right: 12px; }
.pc-settings .pc-tabs .pc-sec { font-size: 10.5px; letter-spacing: .12em; text-transform: uppercase; color: #E0475F; opacity: .85; margin: 10px 0 2px 10px; }
.pc-settings .pc-tabs .pc-sec:first-child { margin-top: 0; }
.pc-settings .pc-tabs button { text-align: left; font: 13px Lexend, sans-serif !important; padding: 5px 10px !important; border-radius: 8px !important;
  background: transparent !important; border: 1px solid transparent !important; color: #d9c3c7 !important; cursor: pointer; }
.pc-settings .pc-tabs button:hover { background: rgba(255,255,255,.06) !important; }
.pc-settings .pc-tabs button.on { background: rgba(179,18,46,.16) !important; border-color: rgba(179,18,46,.5) !important; color: #fff !important; }
.pc-settings .pc-pane { display: none; min-height: 0; overflow: auto; align-content: start;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px 14px; }
.pc-settings .pc-pane.on { display: grid; }
.pc-settings .pc-pane > * { margin: 0 !important; }
.pc-settings .pc-pane > div, .pc-settings .pc-pane > .pc-wide { grid-column: 1 / -1; }
.pc-settings .pc-pane label { display: block; padding: 7px 9px 7px 34px !important; border-radius: 8px; background: rgba(255,255,255,.04);
  border: 1px solid rgba(255,255,255,.06); position: relative; min-height: 20px; font-size: 13px; }
.pc-settings .pc-pane label:not(.checkbox) { padding-left: 9px !important; }
.pc-settings .pc-pane label:hover { border-color: rgba(179,18,46,.35); }
.pc-settings .pc-pane input[type=text], .pc-settings .pc-pane input[type=number], .pc-settings .pc-pane select { width: 100%; box-sizing: border-box; margin-top: 4px !important; font-size: 13px !important; padding: 4px 6px !important; }
.pc-settings .pc-pane button { font-size: 12.5px !important; padding: 5px 10px !important; }
.pc-settings .pc-info { display: inline-block; margin-left: 5px; width: 15px; height: 15px; line-height: 15px; text-align: center; font-size: 10px;
  border-radius: 50%; background: rgba(179,18,46,.25); color: #E0475F; cursor: help; }
.pc-settings .settings-section-title { display: none; }
.pc-settings footer { display: flex; gap: 8px; justify-content: flex-end; padding-top: 10px; border-top: 1px solid rgba(179,18,46,.25); margin-top: 10px; }
.pc-settings footer button { font: 13px Lexend, sans-serif !important; padding: 6px 14px !important; border-radius: 8px !important; }
.pc-settings footer button:last-of-type { }
.pc-settings > hr { display: none; }
.pc-settings .pc-pane h3 { grid-column: 1 / -1; margin: 6px 0 0 !important; font-size: 13px; color: #E0475F; font-weight: 500; }
.pc-settings .pc-gm { display: flex !important; flex-direction: row; align-items: center; gap: 12px; min-height: 58px; padding: 8px 14px !important; text-align: left;
  font: 500 14px Lexend, sans-serif !important; color: #f3e6e8 !important; cursor: pointer;
  background: linear-gradient(180deg, rgba(48,14,24,.95), rgba(24,8,14,.97)) !important; border: 1px solid rgba(179,18,46,.4) !important; border-radius: 14px !important;
  transition: transform .12s, border-color .12s, box-shadow .12s; }
.pc-settings .pc-gm:hover { border-color: #E0475F !important; box-shadow: 0 6px 18px rgba(0,0,0,.4), 0 0 16px rgba(179,18,46,.3); transform: translateY(-1px); }
.pc-settings .pc-gm .ico { flex: 0 0 38px; height: 38px; display: flex; align-items: center; justify-content: center; font-size: 19px; line-height: 1;
  border-radius: 50%; background: radial-gradient(circle at 35% 30%, rgba(224,71,95,.55), rgba(110,10,28,.7)); box-shadow: inset 0 1px 0 rgba(255,255,255,.15); }
.pc-settings .pc-gm .lbl { flex: 1; }
.pc-settings:not(.pc-all) .pc-adv { display: none !important; }
.pc-settings .pc-tabs .pc-allopt { margin-top: auto; padding: 8px 10px 0 !important; font-size: 12px; color: #d9c3c7; border-top: 1px solid rgba(179,18,46,.25); }
.pc-settings .pc-note { grid-column: 1 / -1; color: #d9c3c7; font-size: 12.5px; margin: 0 0 2px !important; }
.pc-settings .pc-row { grid-column: 1 / -1; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.pc-settings .pc-row input { width: 160px !important; margin: 0 !important; }
.pc-settings .pc-suggest { grid-column: 1 / -1; padding: 10px 12px; border-radius: 10px; background: rgba(179,18,46,.12); border: 1px solid rgba(179,18,46,.4); }
.pc-settings input[type=number] { width: 110px !important; }
.pc-settings .pc-key { grid-column: 1 / -1; display: flex; align-items: center; gap: 14px; flex-wrap: wrap; padding: 8px 12px; border-radius: 10px;
  background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.06); }
.pc-settings .pc-key input[type=text] { width: 54px !important; margin: 0 !important; text-align: center; font-weight: 700; }
.pc-settings .pc-key label.checkbox { all: unset; position: relative; padding-left: 30px; cursor: pointer; font-size: 13px; }
.pc-settings .pc-tabs { height: 100%; }
.pc-settings .pc-pane.pc-gmpane { grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); }
`;

// Game menu, grouped (account items live in the Account tab)
const GAME_MENU = [
    ["Play", [["▶️", "Replay", "Watch a replay"], ["🚪", "Join Lobby 2", "Second lobby"]]],
    ["Rankings", [["🏆", "Leaderboards", "Leaderboards"], ["📈", "Clan Charts", "Clan charts"]]],
    ["Community", [["📢", "Propaganda", "Propaganda"], ["🔗", "Links", "Links"]]],
    ["Game", [["⚙️", "Settings", "Game settings"], ["📜", "Logs", "Logs"], ["ℹ️", "Game Version", "Version"]]],
];
// left-hand navigation: section heading -> tab names (any tab not listed goes under "More")
const SECTIONS = [["Crimson", ["Map & alerts"]], ["Game", ["Account", "Game menu", "Custom lobby", "Replays"]], ["Display", ["Display"]], ["Input", ["Controls"]], ["Info", ["About"]]];
// rarely needed options: shown only with "Show all options"
const ADVANCED = ["Custom main menu background", "Smoother UI style", "Display tick number", "Smooth ship movement", "Recommended territorial settings",
    "Highlight clan spawnpoints", "Detailed team pie chart", "Open donation history", "Density value display style", "Realistic Bot Names",
    "Inappropriate name hider", "Keybind buttons", "Replay timebar", "Reset win counter", "Colored density"];
const STABLE_LOBBIES = "https://fxclient.github.io/custom-lobbies/";
const tile = (ico, text, onclick) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "pc-gm";
    b.append(Object.assign(document.createElement("span"), { className: "ico", textContent: ico }), Object.assign(document.createElement("span"), { className: "lbl", textContent: text }));
    b.onclick = onclick;
    return b;
};
const openGame = label => () => { window.__fx?.WindowManager?.closeWindow("settings"); window.__crimsonOpenGameMenuItem?.(label); };

function build() {
    const win = document.querySelector(".window.settings");
    const box = win?.querySelector(".scrollable");
    if (!win || !box || win.classList.contains("pc-settings")) return !!win?.classList.contains("pc-settings");
    if (!box.querySelector(".settings-section-title")) return false;     // not built yet
    const style = document.createElement("style");
    style.textContent = css;
    document.head.appendChild(style);
    win.classList.add("pc-settings");

    // group children by section header
    const groups = [];
    let cur = null;
    for (const node of [...box.childNodes]) {
        const title = node.querySelector?.(".settings-section-title");
        if (title) { cur = { name: title.textContent.trim(), nodes: [] }; groups.push(cur); }
        if (node.nodeName === "BR") { node.remove(); continue; }
        (cur ??= (groups.push({ name: "General", nodes: [] }), groups[0])).nodes.push(node);
    }
    // notes → hover tooltips
    box.querySelectorAll("label").forEach(l => {
        const small = l.querySelector("small");
        if (!small) return;
        l.title = small.innerText;
        small.previousElementSibling?.nodeName === "BR" && small.previousElementSibling.remove();
        small.remove();
        const i = Object.assign(document.createElement("span"), { className: "pc-info", textContent: "i", title: l.title });
        const firstText = [...l.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
        firstText ? firstText.after(i) : l.prepend(i);
    });

    // one simple Display tab instead of four
    const DISPLAY = ["General", "In-game display", "Density", "Names"];
    const disp = { name: "Display", nodes: [] };
    for (const g of groups.filter(g => DISPLAY.includes(g.name))) disp.nodes.push(...g.nodes);
    const firstDisp = groups.findIndex(g => DISPLAY.includes(g.name));
    for (let i = groups.length - 1; i >= 0; i--) if (DISPLAY.includes(groups[i].name)) groups.splice(i, 1);
    groups.splice(Math.max(0, firstDisp), 0, disp);
    const lobby = groups.find(g => g.name === "Lobby");
    if (lobby) lobby.adv = true;
    for (const g of groups) for (const n of g.nodes) {
        const t = (n.textContent || "").trim();
        if (ADVANCED.some(a => t.startsWith(a))) n.classList?.add("pc-adv");
    }

    // Controls: one-click suggested setup
    const controls = groups.find(g => g.name === "Controls");
    if (controls) {
        const box2 = Object.assign(document.createElement("div"), { className: "pc-suggest" });
        const cc = countryCode();
        box2.append(Object.assign(document.createElement("b"), { textContent: "Suggested: " }),
            `A = 9%, F = 20%, S −3, D +3 · 1–5 = 10 / 25 / 50 / 75 / 100% · Q halves, E doubles · start at ${SUGGESTED_START}% · quick emojis start with ${flagEmoji(cc)} `);
        const use = Object.assign(document.createElement("button"), { type: "button", textContent: "Use suggested" });
        use.style.marginLeft = "8px";
        use.onclick = () => { if (window.__crimsonControls?.applySuggested(true)) { if (location.hostname === "veered-org.github.io") location.reload(); else use.textContent = "Saved ✓ (full effect next game)"; } };
        box2.append(use);
        controls.nodes.unshift(box2);
        // expand hotkey
        const ek = Object.assign(document.createElement("div"), { className: "pc-key" });
        ek.append(Object.assign(document.createElement("b"), { textContent: "Expand (no empty land: attack target or boat)" }), " key ");
        const keyIn = Object.assign(document.createElement("input"), { type: "text", readOnly: true, value: (prefs.expandKey || "").toUpperCase(), placeholder: "none" });
        keyIn.style.width = "60px"; keyIn.style.textAlign = "center";
        keyIn.title = "Click, then press a key (Backspace = no key)";
        keyIn.addEventListener("keydown", e => {
            e.preventDefault(); e.stopPropagation();
            const k = e.key === "Backspace" || e.key === "Delete" ? "" : e.key.length === 1 ? e.key.toLowerCase() : null;
            if (k === null) return;
            setPref("expandKey", k); keyIn.value = k.toUpperCase();
        });
        ek.append(keyIn);
        const sm = document.createElement("label");
        sm.className = "checkbox";
        const smIn = Object.assign(document.createElement("input"), { type: "checkbox", checked: !!prefs.expandSmart });
        smIn.onchange = () => setPref("expandSmart", smIn.checked);
        sm.append("Recommended %", smIn, Object.assign(document.createElement("span"), { className: "checkmark" }));
        const op = document.createElement("label");
        op.className = "checkbox";
        const opIn = Object.assign(document.createElement("input"), { type: "checkbox", checked: !!prefs.expandOnPayout });
        opIn.onchange = () => setPref("expandOnPayout", opIn.checked);
        op.title = "Below peak interest it waits for the tick after the payout; past the peak it sends at once";
        op.append("Best tick", opIn, Object.assign(document.createElement("span"), { className: "checkmark" }));
        ek.append(op);
        // attack-best-target key
        const ak = Object.assign(document.createElement("div"), { className: "pc-key" });
        ak.append(Object.assign(document.createElement("b"), { textContent: "Attack best target" }), " key ");
        const akIn = Object.assign(document.createElement("input"), { type: "text", readOnly: true, value: (prefs.attackKey || "").toUpperCase(), placeholder: "none" });
        akIn.title = "Click, then press a key (Backspace = no key)";
        akIn.addEventListener("keydown", e => {
            e.preventDefault(); e.stopPropagation();
            const k = e.key === "Backspace" || e.key === "Delete" ? "" : e.key.length === 1 ? e.key.toLowerCase() : null;
            if (k === null) return;
            setPref("attackKey", k); akIn.value = k.toUpperCase();
        });
        ak.append(akIn);
        // your flag (first quick emoji)
        const fl = Object.assign(document.createElement("div"), { className: "pc-key" });
        fl.append(Object.assign(document.createElement("b"), { textContent: "Your flag" }), " ");
        const flIn = Object.assign(document.createElement("input"), { type: "text", maxLength: 2, value: (prefs.flag || "").toUpperCase(), placeholder: "auto" });
        flIn.style.width = "48px"; flIn.style.textAlign = "center"; flIn.title = "Empty = from your IP address. Or a two-letter country code (IL, US, GB…)";
        const flShow = Object.assign(document.createElement("span"), { textContent: flagEmoji(countryCode()) });
        flShow.style.fontSize = "18px"; flShow.style.marginLeft = "6px";
        flIn.addEventListener("keydown", e => e.stopPropagation());
        flIn.addEventListener("input", () => {
            const v = flIn.value.toUpperCase().replace(/[^A-Z]/g, "");
            flIn.value = v;
            if (v.length === 2 || !v) { setPref("flag", v); flShow.textContent = flagEmoji(countryCode()); }
        });
        fl.append(flIn, flShow);
        controls.nodes.splice(1, 0, fl);
        controls.nodes.splice(1, 0, ak);
        controls.nodes.splice(1, 0, ek);
        // friendlier key editor replaces the FX table (same settings array, saved instantly)
        const fxKeys = controls.nodes.find(n => n.classList?.contains("keybinds-input"));
        if (fxKeys) {
            const ed = buildKeyEditor(fxKeys);
            if (ed) { fxKeys.classList.add("pc-hidden"); controls.nodes.splice(controls.nodes.indexOf(fxKeys), 0, ed); }
        }
    }

    // Crimson tab with the analysis / graphics layers
    const pendant = { name: "Map & alerts", nodes: [] };
    const h = Object.assign(document.createElement("h3"), { textContent: "Map layers, alerts and graphics (saved instantly)" });
    pendant.nodes.push(h);
    pendant.nodes.length = 0;
    for (const [title, keys] of prefGroups) {
        pendant.nodes.push(Object.assign(document.createElement("h3"), { textContent: title }));
        for (const k of keys) {
            const l = document.createElement("label");
            l.className = "checkbox";
            const inp = Object.assign(document.createElement("input"), { type: "checkbox", checked: !!prefs[k] });
            inp.addEventListener("change", () => setPref(k, inp.checked));
            const mark = Object.assign(document.createElement("span"), { className: "checkmark" });
            l.append(prefLabels[k] + " ", inp, mark);
            pendant.nodes.push(l);
        }
        if (title === "Interface") {
            const l = document.createElement("label");
            l.append("Panel size ");
            const sel = document.createElement("select");
            for (const [v, t] of [["small", "Small"], ["normal", "Normal"], ["large", "Large"], ["xlarge", "Extra large"]]) sel.append(Object.assign(document.createElement("option"), { value: v, textContent: t, selected: (prefs.uiSize || "normal") === v }));
            sel.onchange = () => setPref("uiSize", sel.value);
            l.append(sel);
            pendant.nodes.push(l);
            const g = document.createElement("label");
            g.className = "checkbox";
            const gi = Object.assign(document.createElement("input"), { type: "checkbox", checked: localStorage.getItem("crimson_bigui") !== "0" });
            gi.onchange = () => localStorage.setItem("crimson_bigui", gi.checked ? "1" : "0");
            g.append("Large game text (next reload) ", gi, Object.assign(document.createElement("span"), { className: "checkmark" }));
            pendant.nodes.push(g);
        }
        if (title === "Alerts") {
            const l = document.createElement("label");
            l.append("Pop-up alerts ");
            const sel = document.createElement("select");
            for (const [v, t] of [["important", "Important only"], ["all", "All"], ["off", "Off"]]) sel.append(Object.assign(document.createElement("option"), { value: v, textContent: t, selected: prefs.alertLevel === v }));
            sel.onchange = () => setPref("alertLevel", sel.value);
            l.append(sel);
            pendant.nodes.push(l);
            const sv = document.createElement("label");
            sv.append("Sound volume ");
            const rng = Object.assign(document.createElement("input"), { type: "range", min: 0, max: 100, step: 5, value: prefs.soundVol ?? 60 });
            rng.oninput = () => setPref("soundVol", +rng.value);
            rng.onchange = () => window.__crimsonSfx?.("kill", 0, "Attack Bob with 15 percent", true);
            sv.append(rng);
            pendant.nodes.push(sv);
        }
    }
    const dashBtn = Object.assign(document.createElement("button"), { textContent: "📊 Open dashboard" });
    dashBtn.onclick = () => window.__fx?.plus?.hud?.openDashboard?.();
    const winsBtn = Object.assign(document.createElement("button"), { textContent: "📈 What wins" });
    winsBtn.onclick = () => window.__fx?.plus?.hud?.showWhatWins?.();
    const expBtn = Object.assign(document.createElement("button"), { textContent: "⬇ Export games" });
    expBtn.onclick = async () => { expBtn.disabled = true; try { const n = await window.__fx?.plus?.gamelog?.exportAll?.(); expBtn.textContent = `⬇ Exported ${n ?? 0} games`; } finally { expBtn.disabled = false; } };
    const wrap = document.createElement("div"); wrap.style.cssText = "display:flex;gap:6px;flex-wrap:wrap"; wrap.append(dashBtn, winsBtn, expBtn);
    const gl = window.__fx?.plus?.gamelog;
    const keyIn = Object.assign(document.createElement("input"), { type: "password", placeholder: "Auto-export key", value: gl?.uploadKey?.() || "", autocomplete: "off" });
    keyIn.style.cssText = "width:190px";
    const keySt = document.createElement("small");
    const showSt = () => { const st = gl?.uploadStats || {}; keySt.textContent = keyIn.value ? ` ✓ auto export on${st.sent ? " · " + st.sent + " sent" : ""}` : " off"; };
    keyIn.onchange = () => { gl?.setUploadKey?.(keyIn.value); showSt(); };
    showSt();
    wrap.append(keyIn, keySt);
    pendant.nodes.push(wrap);
    groups.unshift(pendant);
    const gmGroup = { name: "Game menu", cls: "pc-gmpane", nodes: GAME_MENU.flatMap(([title, items]) => [
        Object.assign(document.createElement("h3"), { textContent: title }),
        ...items.map(([ico, label, shown]) => tile(ico, shown || label, openGame(label)))]) };
    groups.splice(1, 0, gmGroup);
    groups.push({ name: "Account", cls: "pc-gmpane", nodes: [tile("🔑", "My account", openGame("My Account")), tile("💰", "Gold transfer", openGame("Gold Transfer")), tile("🛟", "Account recovery", openGame("Account Recovery")), tile("🔒", "Privacy", openGame("Privacy Settings")), tile("🗑️", "Delete data", openGame("Delete Data"))] });
    // custom lobbies: the FX lobby server only supports FX's stable game build, so open that
    const code = Object.assign(document.createElement("input"), { type: "text", placeholder: "Lobby code" });
    const join = Object.assign(document.createElement("button"), { type: "button", textContent: "Join" });
    join.onclick = () => { const c = code.value.trim(); if (c) window.open(STABLE_LOBBIES + "#lobby=" + encodeURIComponent(c), "_blank"); };
    const row = Object.assign(document.createElement("div"), { className: "pc-row" });
    row.append(code, join);
    groups.push({ name: "Custom lobby", nodes: [
        Object.assign(document.createElement("p"), { className: "pc-note", textContent: "Private games with friends open in a new tab (FX lobby server)." }),
        tile("➕", "Create lobby", () => window.open(STABLE_LOBBIES, "_blank")), row] });

    // layout
    const body = Object.assign(document.createElement("div"), { className: "pc-body" });
    const tabs = Object.assign(document.createElement("div"), { className: "pc-tabs" });
    const panes = document.createElement("div");
    panes.style.cssText = "min-height:0;display:flex;flex-direction:column";
    const order = [];
    for (const [sec, names] of SECTIONS) {
        const gs = names.map(n => groups.find(g => g.name === n)).filter(Boolean);
        if (gs.length) order.push({ sec, gs });
    }
    const rest = groups.filter(g => !order.some(o => o.gs.includes(g)));
    if (rest.length) order.push({ sec: "More", gs: rest });
    groups.length = 0;
    for (const o of order) { o.gs[0].sec = o.sec; o.gs[0].secAdv = o.gs.every(x => x.adv); groups.push(...o.gs); }
    groups.forEach((g, i) => {
        if (g.sec) tabs.appendChild(Object.assign(document.createElement("div"), { className: "pc-sec" + (g.secAdv ? " pc-adv" : ""), textContent: g.sec }));
        const pane = Object.assign(document.createElement("div"), { className: "pc-pane" + (g.cls ? " " + g.cls : "") + (i === 0 ? " on" : "") });
        pane.style.flex = "1";
        g.nodes.forEach(n => pane.appendChild(n));
        panes.appendChild(pane);
        if (g.adv) pane.classList.add("pc-adv");
        const b = Object.assign(document.createElement("button"), { textContent: g.name, className: (i === 0 ? "on" : "") + (g.adv ? " pc-adv" : "") });
        b.type = "button";
        b.onclick = () => {
            tabs.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
            panes.querySelectorAll(".pc-pane").forEach(p => p.classList.toggle("on", p === pane));
        };
        tabs.appendChild(b);
    });
    const all = document.createElement("label");
    all.className = "pc-allopt";
    const allBox = Object.assign(document.createElement("input"), { type: "checkbox" });
    allBox.style.marginRight = "6px";
    allBox.onchange = () => win.classList.toggle("pc-all", allBox.checked);
    all.append(allBox, "Show all options");
    tabs.appendChild(all);
    body.append(tabs, panes);
    box.replaceWith(body);
    win.querySelector("h1").textContent = "Settings";
    // obvious ways out: ✕ in the corner and ← Back in the footer
    const close = () => window.__fx?.WindowManager?.closeWindow("settings");
    const x = Object.assign(document.createElement("button"), { type: "button", className: "pc-x", title: "Close", textContent: "×" });
    x.onclick = close;
    win.appendChild(x);
    const foot = win.querySelector("footer");
    if (foot) {
        const back = Object.assign(document.createElement("button"), { type: "button", textContent: "← Back" });
        back.style.marginRight = "auto";
        back.onclick = close;
        foot.prepend(back);
    }
    return true;
}

// settings grows out of the button you clicked
document.addEventListener("pointerdown", e => {
    const b = e.target.closest?.("body > button.fx-box");
    if (!b || b.dataset.pcRole !== "settings") return;
    const win = document.querySelector(".window.settings");
    if (!win) return;
    const r = b.getBoundingClientRect();
    const w = Math.min(1800, innerWidth * 0.96), h = Math.min(1100, innerHeight * 0.92);
    win.style.setProperty("--pc-ox", (r.left + r.width / 2 - (innerWidth - w) / 2) + "px");
    win.style.setProperty("--pc-oy", (r.top + r.height / 2 - (innerHeight - h) / 2) + "px");
}, true);

const timer = setInterval(() => { try { if (build()) clearInterval(timer); } catch (e) { console.error("[crimson settings]", e); clearInterval(timer); } }, 300);
