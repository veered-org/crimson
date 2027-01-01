// Crimson look: one set of surfaces, lines and type for every in-game panel. Loaded last, so it wins over each panel's own css.
const css = `
#pc-lb, #fxp-hud, #pc-emojibar, #pc-msgs, #pc-abar, #pc-keys-help, #pc-tips, #fxp-report {
  background: linear-gradient(180deg, rgba(38,13,22,.86), rgba(17,7,12,.9)) !important;
  border: 1px solid rgba(255,190,200,.16) !important;
  box-shadow: 0 10px 30px rgba(0,0,0,.42), inset 0 1px 0 rgba(255,255,255,.08) !important; }
#pc-abar.payday { border-color: #ffd35c !important; box-shadow: 0 0 14px rgba(255,211,92,.5), 0 8px 26px rgba(0,0,0,.5) !important; }
#pc-lb { border-radius: 12px; padding: 7px 7px 6px; }
#pc-lb .hd { margin: 0 3px 4px; }
#pc-lb .hd b { font-size: 12px; font-weight: 600; letter-spacing: 0; text-transform: none; color: #fff; }
#pc-lb .tabs { padding: 2px; border-radius: 7px; background: rgba(0,0,0,.28); }
#pc-lb .tabs button.on { background: #a5142f; }
#pc-lb .dot { border-radius: 50%; box-shadow: 0 0 0 1.5px rgba(255,255,255,.22); }
#pc-lb .r { border-radius: 2px 7px 7px 2px; transition: background .15s; }
#pc-lb .r.me { background: rgba(255,211,92,.15); border-left: 2px solid #ffd35c; box-shadow: none; }
#pc-lb .r.ally { border-left-color: rgba(120,170,255,.75); }
#pc-lb .bot .nm { color: #b3a3a8; }
#pc-lb .tag { border: 0; background: rgba(255,255,255,.08); padding: 1px 4px; letter-spacing: 0; font-weight: 500; color: #b3a3a8; }
#pc-lb .bar { height: 2.5px; background: rgba(255,255,255,.06); }
#pc-lb .bar i { transition: width .25s ease-out; }
#fxp-hud { border-radius: 14px !important; padding: 8px 9px 9px !important; }
#fxp-hud .row { margin: 3px 0; }
#fxp-hud .lab, #fxp-hud .sub { color: #cdb9be; }
#fxp-hud b { font-weight: 600; font-variant-numeric: tabular-nums; }
#fxp-hud b.tr { font-size: 17px; font-weight: 700; }
#fxp-hud .bar { height: 5px; margin: 2px 0 7px; background: rgba(255,255,255,.09); }
#fxp-hud .ticks { gap: 2.5px; margin: 2px 0 7px; } #fxp-hud .ticks i { height: 5px; border-radius: 3px; background: rgba(255,255,255,.09); transition: background .15s; }
#fxp-hud .ticks i.on { background: #E0475F; }
#fxp-hud .xp { border-radius: 9px; padding: 5px; background: rgba(255,255,255,.05); border: 1px solid transparent; }
#fxp-hud .xp.go { background: rgba(46,160,100,.24); color: #a4ffc6; border-color: rgba(110,230,160,.35); }
#fxp-hud .tgt { border-radius: 9px; background: rgba(255,214,64,.1); border-color: rgba(255,214,64,.38); text-align: center; padding: 5px 6px; }
#fxp-hud .tgt:hover { background: rgba(255,214,64,.2); }
#fxp-hud .peace { border-radius: 9px; padding: 5px; background: rgba(120,170,255,.16); border: 1px solid rgba(140,185,255,.38); color: #d5e5ff; }
#fxp-hud .icons { gap: 5px; } #fxp-hud .icons button { border: 0; border-radius: 9px; padding: 4px 0; font-size: 12.5px; transition: background .15s; }
#fxp-hud button:focus-visible, #pc-lb button:focus-visible, #pc-abar button:focus-visible { outline: 2px solid #ffd35c; outline-offset: 1px; }
.fxp-toast { border-width: 1px; padding: 7px 17px; animation: pc-in .22s ease-out; }
#fxp-report { animation: pc-rise .3s cubic-bezier(.2,.8,.3,1); background: linear-gradient(180deg, rgb(38,13,22), rgb(17,7,12)) !important; }
#fxp-report section { min-height: 352px; }
#fxp-report .stat { border: 0; background: rgba(255,255,255,.055); }
@keyframes pc-in { from { opacity: 0; transform: translateY(-6px); } }
@keyframes pc-rise { from { opacity: 0; translate: 0 14px; } }
@media (prefers-reduced-motion: reduce) { .fxp-toast, #fxp-report { animation: none; } }`;
document.head.appendChild(Object.assign(document.createElement("style"), { id: "pc-theme", textContent: css }));
