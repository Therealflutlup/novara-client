'use strict';
// Granit Discord-Mod: installieren, entfernen und einstellen (aus dem Granit Launcher).
// Die Mod ist eine kleine Datei (discord-mod-loader.js), die Discord beim Start mitlaedt.
// Dafuer bekommt discord_desktop_core/index.js eine zusaetzliche Zeile; Entfernen stellt das Original her.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { spawn, execFile } = require('child_process');

const MARK = '// Granit Discord-Mod';
const ORIGINAL = "module.exports = require('./core.asar');";
const VARIANTS = [
  { id: 'stable', name: 'Discord', dir: 'Discord', exe: 'Discord.exe' },
  { id: 'ptb', name: 'Discord PTB', dir: 'DiscordPTB', exe: 'DiscordPTB.exe' },
  { id: 'canary', name: 'Discord Canary', dir: 'DiscordCanary', exe: 'DiscordCanary.exe' },
];
const DEFAULTS = { enabled: true, image: null, dim: 45, blur: 0, transparency: 55, panelColor: '#141518', accentOn: false, accent: '#e8833a', customCss: '', autoRepair: true, installedOn: [] };

function modDir() {
  const base = process.env.APPDATA || path.join(require('os').homedir(), '.config');
  return path.join(base, 'Granit', 'discord-mod');
}
const settingsFile = () => path.join(modDir(), 'settings.json');

function cmpVer(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
}
/** Die index.js der neuesten Discord-Version einer Variante finden. */
function coreIndex(v) {
  const root = path.join(process.env.LOCALAPPDATA || '', v.dir);
  if (!process.env.LOCALAPPDATA || !fs.existsSync(root)) return null;
  const apps = fs.readdirSync(root).filter((d) => /^app-\d+(\.\d+)*$/.test(d)).sort((a, b) => cmpVer(b.slice(4), a.slice(4)));
  for (const a of apps) {
    const mods = path.join(root, a, 'modules');
    if (!fs.existsSync(mods)) continue;
    const core = fs.readdirSync(mods).filter((d) => /^discord_desktop_core-\d+$/.test(d)).sort((x, y) => Number(y.split('-')[1]) - Number(x.split('-')[1]))[0];
    if (!core) continue;
    const idx = path.join(mods, core, 'discord_desktop_core', 'index.js');
    if (fs.existsSync(idx)) return { index: idx, root, version: a.slice(4) };
  }
  return null;
}

async function status() {
  const out = [];
  for (const v of VARIANTS) {
    const c = coreIndex(v);
    if (!c) continue;
    const txt = await fsp.readFile(c.index, 'utf8').catch(() => '');
    out.push({ id: v.id, name: v.name, version: c.version, installed: txt.includes(MARK), running: await isRunning(v.exe) });
  }
  return { variants: out, settings: await getSettings(), windows: process.platform === 'win32' };
}

function isRunning(exe) {
  if (process.platform !== 'win32') return Promise.resolve(false);
  return new Promise((res) => execFile('tasklist', ['/FI', `IMAGENAME eq ${exe}`, '/NH'], { windowsHide: true }, (e, out) => res(!e && String(out).toLowerCase().includes(exe.toLowerCase()))));
}

async function writeLoader() {
  await fsp.mkdir(modDir(), { recursive: true });
  await fsp.copyFile(path.join(__dirname, 'discord-mod-loader.js'), path.join(modDir(), 'loader.js'));
}

async function install(id) {
  const v = VARIANTS.find((x) => x.id === id);
  const c = v && coreIndex(v);
  if (!c) throw new Error('Discord wurde auf diesem PC nicht gefunden');
  await writeLoader();
  if (!fs.existsSync(settingsFile())) await saveSettings({});
  const txt = await fsp.readFile(c.index, 'utf8');
  if (txt.includes(MARK)) return status();
  if (!txt.includes('core.asar')) throw new Error('Diese Discord-Version sieht anders aus als erwartet – zur Sicherheit nichts geändert');
  const loader = path.join(modDir(), 'loader.js').replace(/\\/g, '/');
  const patched = `${MARK}\ntry { require(${JSON.stringify(loader)}); } catch (e) { console.error('[Granit]', e); }\n${txt.trim()}\n`;
  await fsp.writeFile(c.index, patched);
  const st = await getSettings();
  if (!(st.installedOn || []).includes(id)) await saveSettings({ installedOn: [...(st.installedOn || []), id] });
  return status();
}

async function uninstall(id) {
  const v = VARIANTS.find((x) => x.id === id);
  const c = v && coreIndex(v);
  if (!c) return status();
  const txt = await fsp.readFile(c.index, 'utf8');
  if (txt.includes(MARK)) {
    const rest = txt.split('\n').filter((l) => !l.includes(MARK) && !l.includes('[Granit]')).join('\n').trim();
    await fsp.writeFile(c.index, (rest.includes('core.asar') ? rest : ORIGINAL) + '\n');
  }
  const st = await getSettings();
  await saveSettings({ installedOn: (st.installedOn || []).filter((x) => x !== id) });
  return status();
}

/** Nach Discord-Updates (neuer app-Ordner) automatisch wieder einbinden. */
async function repairAll() {
  const s = await getSettings();
  if (!(s.installedOn || []).length) return;
  await writeLoader().catch(() => {}); // neue Mod-Version mitliefern
  if (!s.autoRepair) return;
  for (const id of s.installedOn || []) { try { await install(id); } catch { /* spaeter */ } }
}

async function getSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(await fsp.readFile(settingsFile(), 'utf8')) }; } catch { return { ...DEFAULTS }; }
}
async function saveSettings(patch) {
  const cur = await getSettings();
  const n = { ...cur };
  if (typeof patch.enabled === 'boolean') n.enabled = patch.enabled;
  for (const k of ['dim', 'blur', 'transparency']) if (patch[k] != null) n[k] = Math.max(0, Math.min(k === 'dim' ? 90 : k === 'blur' ? 30 : 95, Number(patch[k]) || 0));
  for (const k of ['panelColor', 'accent']) if (/^#[0-9a-fA-F]{6}$/.test(String(patch[k] || ''))) n[k] = patch[k];
  if (typeof patch.accentOn === 'boolean') n.accentOn = patch.accentOn;
  if (typeof patch.customCss === 'string') n.customCss = patch.customCss.slice(0, 200000);
  if (typeof patch.autoRepair === 'boolean') n.autoRepair = patch.autoRepair;
  if (Array.isArray(patch.installedOn)) n.installedOn = patch.installedOn.filter((x) => VARIANTS.some((v) => v.id === x));
  if (patch.image === null) n.image = null;
  await fsp.mkdir(modDir(), { recursive: true });
  await fsp.writeFile(settingsFile(), JSON.stringify(n, null, 2));
  return n;
}

/** Bild als JPEG (max. 2560 px breit) in den Mod-Ordner legen. */
async function setImage(file, nativeImage) {
  let img = nativeImage.createFromPath(file);
  if (img.isEmpty()) throw new Error('Das Bild lässt sich nicht öffnen');
  const { width } = img.getSize();
  if (width > 2560) img = img.resize({ width: 2560, quality: 'best' });
  await fsp.mkdir(modDir(), { recursive: true });
  for (const f of await fsp.readdir(modDir())) if (/^background-\d+\.jpg$/.test(f)) await fsp.rm(path.join(modDir(), f), { force: true });
  const name = `background-${Date.now()}.jpg`;
  await fsp.writeFile(path.join(modDir(), name), img.toJPEG(88));
  const cur = await getSettings();
  await fsp.writeFile(settingsFile(), JSON.stringify({ ...cur, image: name }, null, 2));
  return { image: name, preview: img.resize({ width: 480 }).toDataURL() };
}
async function preview(nativeImage) {
  const s = await getSettings();
  if (!s.image) return null;
  const f = path.join(modDir(), path.basename(s.image));
  if (!fs.existsSync(f)) return null;
  return nativeImage.createFromPath(f).resize({ width: 480 }).toDataURL();
}

/** Discord beenden und neu starten (damit die Mod geladen wird). */
async function restart(id) {
  const v = VARIANTS.find((x) => x.id === id);
  const c = v && coreIndex(v);
  if (!c || process.platform !== 'win32') throw new Error('Discord nicht gefunden');
  await new Promise((res) => execFile('taskkill', ['/IM', v.exe, '/F'], { windowsHide: true }, () => res()));
  await new Promise((r) => setTimeout(r, 1500));
  const upd = path.join(c.root, 'Update.exe');
  spawn(upd, ['--processStart', v.exe], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}

module.exports = { status, install, uninstall, repairAll, getSettings, saveSettings, setImage, preview, restart, modDir, writeLoader };
