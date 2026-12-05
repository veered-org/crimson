// Crimson suggested controls: attack % keybinds, starting %, quick emojis led by your country's flag.

export const SUGGESTED_KEYBINDS = [
    { key: "a", type: "absolute", value: 0.09 },
    { key: "f", type: "absolute", value: 0.2 },
    { key: "s", type: "add", value: -0.03 },
    { key: "d", type: "add", value: 0.03 },
    { key: "1", type: "absolute", value: 0.1 },
    { key: "2", type: "absolute", value: 0.25 },
    { key: "3", type: "absolute", value: 0.5 },
    { key: "4", type: "absolute", value: 0.75 },
    { key: "5", type: "absolute", value: 1 },
    { key: "q", type: "relative", value: 0.5 },
    { key: "w", type: "relative", value: 2 },
];
export const SUGGESTED_START = 9;
const SUGGESTED_EMOJIS = ["👍", "🤝", "😂", "😡", "🙏", "👋", "❤️", "💀"];

const TZ_COUNTRY = {
    "Asia/Jerusalem": "IL", "Asia/Tel_Aviv": "IL", "Europe/London": "GB", "Europe/Paris": "FR", "Europe/Berlin": "DE",
    "Europe/Madrid": "ES", "Europe/Rome": "IT", "Europe/Amsterdam": "NL", "Europe/Warsaw": "PL", "Europe/Moscow": "RU",
    "Europe/Kiev": "UA", "Europe/Kyiv": "UA", "Europe/Istanbul": "TR", "America/Toronto": "CA", "America/Vancouver": "CA",
    "America/Mexico_City": "MX", "America/Sao_Paulo": "BR", "America/Argentina/Buenos_Aires": "AR", "Australia/Sydney": "AU",
    "Asia/Tokyo": "JP", "Asia/Seoul": "KR", "Asia/Shanghai": "CN", "Asia/Kolkata": "IN", "Asia/Manila": "PH",
};

// country from your IP address (looked up once a day, cached)
const IP_KEY = "crimson_ip_country";
function ipCountry() {
    try { const c = JSON.parse(localStorage.getItem(IP_KEY) || "null"); return c && /^[A-Z]{2}$/.test(c.cc) ? c.cc : null; } catch { return null; }
}
(function lookupCountry() {
    let c = null;
    try { c = JSON.parse(localStorage.getItem(IP_KEY) || "null"); } catch { }
    if (c && Date.now() - c.at < 864e5) return;
    const save = cc => { if (/^[A-Z]{2}$/.test(cc || "")) localStorage.setItem(IP_KEY, JSON.stringify({ cc: cc.toUpperCase(), at: Date.now() })); };
    fetch("https://api.country.is/").then(r => r.json()).then(j => save(j.country))
        .catch(() => fetch("https://ipapi.co/country/").then(r => r.text()).then(t => save(t.trim())).catch(() => { }));
})();

/** two-letter country code for where you are (time zone first, then browser language) */
export function countryCode() {
    const f = (window.__fx?.plus?.prefs?.flag || "").toUpperCase();
    if (/^[A-Z]{2}$/.test(f)) return f;                 // your chosen flag (Settings → Controls)
    const ip = ipCountry();
    if (ip) return ip;                                   // from your IP address
    let tz = "";
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { }
    if (TZ_COUNTRY[tz]) return TZ_COUNTRY[tz];
    if (/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Indiana|Kentucky|Boise)/.test(tz) || tz === "Pacific/Honolulu") return "US";
    for (const l of navigator.languages || [navigator.language]) {
        const m = /-([A-Z]{2})$/i.exec(l || "");
        if (m) return m[1].toUpperCase();
    }
    return "US";
}
export const flagEmoji = cc => String.fromCodePoint(...[...cc].map(c => 0x1f1e6 + c.charCodeAt(0) - 65));
const flagCode = cc => (cc.charCodeAt(0) - 65) * 26 + (cc.charCodeAt(1) - 65);

function quickEmojiCodes() {
    const q = window.__fx?.quickEmojis;
    if (!q?.emojiList?.length) return null;
    const base = q.emojiBaseCode ?? 676;
    const codes = [flagCode(countryCode())];
    for (const e of SUGGESTED_EMOJIS) {
        const i = q.emojiList.findIndex(x => x === e || x === e.replace("️", ""));
        if (i >= 0) codes.push(base + i);
    }
    for (let i = 0; codes.length < 9; i++) codes.push(base + i);
    return codes.slice(0, 9);
}

/** write the suggested controls into the FX settings and reload. force = overwrite your own choices */
export function applySuggested(force) {
    const s = window.__fx?.settings;
    if (!s) return false;
    const emojis = quickEmojiCodes();
    if (force || !s.attackPercentageKeybinds?.length) s.attackPercentageKeybinds = SUGGESTED_KEYBINDS.map(k => ({ ...k }));
    if (force || !s.startingPercentageEnabled) { s.startingPercentageEnabled = true; s.startingPercentage = SUGGESTED_START; }
    if (emojis && (force || !s.customQuickEmojisEnabled)) { s.customQuickEmojisEnabled = true; s.customQuickEmojis = emojis; }
    localStorage.setItem("fx_settings", JSON.stringify(s));
    return true;
}

// first run: fill in the suggestions once (never overwrites anything you set yourself)
if (!localStorage.getItem("crimson_controls_v2")) {
    let tries = 0;
    const t = setInterval(() => {
        if (quickEmojiCodes() || ++tries > 60) {
            clearInterval(t);
            if (applySuggested(false)) { localStorage.setItem("crimson_controls_v2", "1"); if (location.hostname === "veered-org.github.io") location.reload(); }
        }
    }, 500);
}

// 12-05: E became the expand / attack key, so the ×2 keybind moves from E to W (next to Q ×0.5)
if (!localStorage.getItem("crimson_keys_v3")) {
    let tries = 0;
    const t = setInterval(() => {
        const s = window.__fx?.settings;
        if (!s && ++tries < 60) return;
        clearInterval(t);
        if (s && Array.isArray(s.attackPercentageKeybinds)) {
            const list = s.attackPercentageKeybinds, hasW = list.some(k => String(k.key).toLowerCase() === "w");
            for (let i = list.length - 1; i >= 0; i--)
                if (String(list[i].key).toLowerCase() === "e") { if (hasW) list.splice(i, 1); else list[i].key = "w"; }
            localStorage.setItem("fx_settings", JSON.stringify(s));
        }
        localStorage.setItem("crimson_keys_v3", "1");
    }, 500);
}

// 12-05: block the propaganda popups (FX setting, now on by default; switch it back in Settings if wanted)
if (!localStorage.getItem("crimson_propaganda_v1")) {
    let tries = 0;
    const t = setInterval(() => {
        const s = window.__fx?.settings;
        if (!s && ++tries < 60) return;
        clearInterval(t);
        if (s) { s.hidePropagandaPopup = true; localStorage.setItem("fx_settings", JSON.stringify(s)); }
        localStorage.setItem("crimson_propaganda_v1", "1");
    }, 500);
}

window.__crimsonControls = { applySuggested, countryCode, flagEmoji };
