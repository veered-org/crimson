// Crimson attack-% key editor: one card per key, plain-language modes, sliders. Saves instantly.
const MODES = [
    { type: "absolute", label: "Set to", min: 1, max: 100, step: 1, toUi: v => Math.round(v * 100), fromUi: n => n / 100, show: n => n + "%" },
    { type: "add", label: "Change by", min: -25, max: 25, step: 1, toUi: v => Math.round(v * 100), fromUi: n => n / 100, show: n => (n > 0 ? "+" : n < 0 ? "−" : "±") + Math.abs(n) + "%" },
    { type: "relative", label: "Multiply", min: 0.25, max: 4, step: 0.05, toUi: v => +v.toFixed(2), fromUi: n => n, show: n => "×" + (+n).toFixed(n % 1 ? 2 : 0).replace(/0$/, "") },
];
const DEFAULT = { absolute: 0.25, add: 0.03, relative: 2 };

const css = `
.pc-keys { grid-column: 1 / -1; }
.pc-keys h4 { margin: 2px 0 8px; font: 600 13px Lexend, sans-serif; color: #E0475F; letter-spacing: .04em; }
.pc-keys .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(235px, 1fr)); gap: 10px; }
.pc-kcard { position: relative; display: grid; grid-template-columns: 52px 1fr; gap: 8px 10px; align-items: center; padding: 10px 12px;
  border-radius: 12px; background: linear-gradient(180deg, rgba(48,14,24,.9), rgba(24,8,14,.95)); border: 1px solid rgba(179,18,46,.4); }
.pc-kcard .cap { grid-row: 1 / 3; all: unset; box-sizing: border-box; width: 52px; height: 52px; display: flex; align-items: center; justify-content: center;
  font: 700 20px Lexend, sans-serif; color: #fff; cursor: pointer; border-radius: 10px;
  background: linear-gradient(180deg, #3a1420, #1c0910); border: 1px solid rgba(224,71,95,.6); box-shadow: 0 3px 0 #0a0306, inset 0 1px 0 rgba(255,255,255,.12); }
.pc-kcard .cap.listen { font-size: 10px; color: #f28a9a; animation: pcBlink 1s infinite; }
@keyframes pcBlink { 50% { border-color: #fff; } }
.pc-kcard .modes { display: flex; gap: 3px; padding-right: 18px; }
.pc-kcard .modes button { all: unset; flex: 1; text-align: center; font: 500 11px Lexend, sans-serif; padding: 3px 0; border-radius: 6px; cursor: pointer;
  color: #d9c3c7; background: rgba(255,255,255,.05); border: 1px solid transparent; }
.pc-kcard .modes button.on { color: #fff; background: rgba(179,18,46,.55); border-color: #E0475F; }
.pc-kcard .row { display: flex; align-items: center; gap: 8px; }
.pc-kcard input[type=range] { flex: 1; accent-color: #E0475F; margin: 0 !important; width: auto !important; padding: 0 !important; background: none !important; border: 0 !important; }
.pc-kcard .val { min-width: 48px; text-align: right; font: 700 16px Lexend, sans-serif; color: #fff; }
.pc-kcard .del { all: unset; position: absolute; top: 4px; right: 9px; cursor: pointer; color: #b08a91; font-size: 18px; line-height: 1; }
.pc-kcard .del:hover { color: #fff; }
.pc-kadd { all: unset; background: rgba(36,10,18,.6); display: flex; align-items: center; justify-content: center; min-height: 74px; border-radius: 12px; cursor: pointer;
  border: 1px dashed rgba(224,71,95,.5); color: #f28a9a; font: 500 13px Lexend, sans-serif; }
.pc-kadd:hover { background: rgba(179,18,46,.15); }
`;

function persist() {
    try { localStorage.setItem("fx_settings", JSON.stringify(window.__fx.settings)); } catch { }
}

export function buildKeyEditor(fxContainer) {
    const s = window.__fx?.settings;
    if (!s) return null;
    if (!document.getElementById("pc-key-css")) document.head.appendChild(Object.assign(document.createElement("style"), { id: "pc-key-css", textContent: css }));
    const list = s.attackPercentageKeybinds ||= [];
    const root = Object.assign(document.createElement("div"), { className: "pc-keys" });
    root.append(Object.assign(document.createElement("h4"), { textContent: "Attack % keys" }));
    const grid = Object.assign(document.createElement("div"), { className: "grid" });
    root.append(grid);

    const render = () => {
        grid.innerHTML = "";
        list.forEach((k, i) => grid.append(card(k, i)));
        const add = Object.assign(document.createElement("button"), { className: "pc-kadd", type: "button", textContent: "＋ Add key" });
        add.onclick = () => { list.push({ key: "", type: "absolute", value: DEFAULT.absolute }); persist(); render(); grid.children[list.length - 1]?.querySelector(".cap")?.click(); };
        grid.append(add);
        fxContainer?.__fxUpdate?.();
    };

    function card(k, i) {
        const c = Object.assign(document.createElement("div"), { className: "pc-kcard" });
        const cap = Object.assign(document.createElement("button"), { className: "cap", type: "button", textContent: k.key ? k.key.toUpperCase() : "?" });
        cap.title = "Click, then press a key";
        cap.onclick = () => {
            cap.classList.add("listen"); cap.textContent = "PRESS";
            window.__crimsonKeyListening = true;
            const on = e => {
                e.preventDefault(); e.stopPropagation();
                window.__crimsonKeyListening = false;
                document.removeEventListener("keydown", on, true);
                cap.classList.remove("listen");
                if (e.key !== "Escape") { k.key = e.key.length === 1 ? e.key.toLowerCase() : e.key; persist(); }
                cap.textContent = k.key ? k.key.toUpperCase() : "?";
            };
            document.addEventListener("keydown", on, true);
        };
        const modes = Object.assign(document.createElement("div"), { className: "modes" });
        const row = Object.assign(document.createElement("div"), { className: "row" });
        const range = Object.assign(document.createElement("input"), { type: "range" });
        const val = Object.assign(document.createElement("span"), { className: "val" });
        const sync = () => {
            const m = MODES.find(m => m.type === k.type) || MODES[0];
            [...modes.children].forEach(b => b.classList.toggle("on", b.dataset.t === m.type));
            Object.assign(range, { min: m.min, max: m.max, step: m.step });
            range.value = m.toUi(k.value);
            val.textContent = m.show(+range.value);
        };
        for (const m of MODES) {
            const b = Object.assign(document.createElement("button"), { type: "button", textContent: m.label });
            b.dataset.t = m.type;
            b.onclick = () => { if (k.type !== m.type) { k.type = m.type; k.value = DEFAULT[m.type]; persist(); sync(); } };
            modes.append(b);
        }
        range.oninput = () => { const m = MODES.find(m => m.type === k.type) || MODES[0]; k.value = m.fromUi(+range.value); val.textContent = m.show(+range.value); persist(); };
        const del = Object.assign(document.createElement("button"), { className: "del", type: "button", textContent: "×", title: "Remove" });
        del.onclick = () => { list.splice(i, 1); persist(); render(); };
        row.append(range, val);
        c.append(cap, modes, row, del);
        sync();
        return c;
    }
    render();
    return root;
}
