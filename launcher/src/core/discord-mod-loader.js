'use strict';
// Granit Discord-Mod – laeuft im Discord-Hauptprozess (eingebunden ueber discord_desktop_core/index.js).
// Liest settings.json aus demselben Ordner (schreibt der Granit Launcher) und legt das Design als CSS
// ueber jedes Discord-Fenster. Aenderungen werden sofort uebernommen, ohne Discord neu zu starten.
// Ruehrt keine Nachrichten, Tokens oder Netzwerk an.
const fs = require('fs');
const path = require('path');
let electron;
try { electron = require('electron'); } catch { return; }
const { app, BrowserWindow } = electron;

const DIR = __dirname;
const SETTINGS = path.join(DIR, 'settings.json');
const VARS = [
  '--background-primary', '--background-secondary', '--background-secondary-alt', '--background-tertiary',
  '--bg-base-primary', '--bg-base-secondary', '--bg-base-tertiary', '--bg-overlay-chat', '--bg-overlay-1', '--bg-overlay-2', '--bg-overlay-3',
  '--background-base-low', '--background-base-lower', '--background-base-lowest',
  '--background-surface-high', '--background-surface-higher', '--background-surface-highest',
  '--chat-background-default', '--home-background', '--background-mobile-primary', '--background-mobile-secondary',
];

function read() {
  try { return JSON.parse(fs.readFileSync(SETTINGS, 'utf8')); } catch { return { enabled: false }; }
}
function clamp(n, a, b, d) { n = Number(n); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; }
function hex(c, d) { return /^#[0-9a-fA-F]{6}$/.test(String(c || '')) ? c : d; }
function rgb(h) { return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(','); }

function imageUrl(s) {
  if (!s.image) return null;
  const f = path.join(DIR, path.basename(String(s.image)));
  try {
    const buf = fs.readFileSync(f);
    const ext = path.extname(f).slice(1).toLowerCase();
    const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : 'image/jpeg';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch { return null; }
}

function css(s) {
  if (!s || !s.enabled) return '';
  const dim = clamp(s.dim, 0, 90, 45) / 100;
  const blur = clamp(s.blur, 0, 30, 0);
  const alpha = 1 - clamp(s.transparency, 0, 95, 55) / 100;
  const panel = rgb(hex(s.panelColor, '#141518'));
  const img = imageUrl(s);
  let out = '';
  if (img) {
    out += `#app-mount{background:transparent!important;isolation:isolate}
#app-mount::before{content:"";position:fixed;inset:${blur ? -blur * 2 : 0}px;z-index:-1;pointer-events:none;
background:linear-gradient(rgba(0,0,0,${dim}),rgba(0,0,0,${dim})),url("${img}") center/cover no-repeat;${blur ? `filter:blur(${blur}px);` : ''}}
html,body{background:#000!important}
`;
    out += `:root,.theme-dark,.theme-light,.theme-darker,.theme-midnight,.visual-refresh{${VARS.map((v) => `${v}:rgba(${panel},${alpha.toFixed(2)})!important`).join(';')}}
[class^="bg_"],[class*=" bg_"],[class^="app_"],[class*=" app_"],[class*="layers_"],[class^="layer_"],[class*=" layer_"],[class^="container_"][class*="base_"]{background:transparent!important}
`;
  }
  if (s.accentOn) {
    const a = hex(s.accent, '#e8833a');
    out += `:root,.theme-dark,.theme-light,.visual-refresh{--brand-500:${a}!important;--brand-560:${a}!important;--brand-experiment:${a}!important;--brand-experiment-560:${a}!important;--button-filled-brand-background:${a}!important;--control-brand-foreground:${a}!important;--text-link:${a}!important}
`;
  }
  if (typeof s.customCss === 'string' && s.customCss.length < 200000) out += '\n' + s.customCss;
  return out;
}

const keys = new WeakMap();
let current = '';
async function apply(wc) {
  if (!wc || wc.isDestroyed()) return;
  const old = keys.get(wc);
  if (old) { try { await wc.removeInsertedCSS(old); } catch { /* egal */ } keys.delete(wc); }
  if (!current) return;
  try { keys.set(wc, await wc.insertCSS(current, { cssOrigin: 'author' })); } catch (e) { console.error('[Granit] CSS', e.message); }
}
function reload() {
  current = css(read());
  for (const w of BrowserWindow.getAllWindows()) apply(w.webContents);
}
function hook(win) {
  const wc = win.webContents;
  wc.on('dom-ready', () => apply(wc));
}

current = css(read());
app.on('browser-window-created', (_e, win) => hook(win));
for (const w of BrowserWindow.getAllWindows()) { hook(w); apply(w.webContents); }

let t = null;
try {
  fs.watch(DIR, () => { clearTimeout(t); t = setTimeout(reload, 250); });
} catch { setInterval(reload, 5000); }
console.log('[Granit] Discord-Mod geladen');
