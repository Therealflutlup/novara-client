'use strict';
// Profile aus anderen Launchern uebernehmen: Prism Launcher, MultiMC/PolyMC, CurseForge-App,
// Modrinth App, offizieller Minecraft Launcher oder ein beliebiger Ordner.
// Kopiert Mods, Ressourcenpakete, Shader, Einstellungen, Server und (wenn gewuenscht) Welten
// in ein neues Granit-Profil. Mods von Modrinth werden erkannt und erscheinen ganz normal in der Mod-Liste.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const P = require('./paths');
const profiles = require('./profiles');

const LOADERS = ['fabric', 'quilt', 'forge', 'neoforge', 'vanilla'];
const APPDATA = () => process.env.APPDATA || path.join(os.homedir(), '.config');
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

// ---------- Erkennen ----------
function countMods(gameDir) {
  try { return fs.readdirSync(path.join(gameDir, 'mods')).filter((f) => /\.jar(\.disabled)?$/i.test(f)).length; } catch { return 0; }
}
function entry(source, name, gameDir, version, loader, extra = {}) {
  return { source, name: String(name || 'Profil').slice(0, 40), gameDir, version: version || '', loader: LOADERS.includes(loader) ? loader : (loader ? 'fabric' : ''), mods: countMods(gameDir), worlds: exists(path.join(gameDir, 'saves')) ? fs.readdirSync(path.join(gameDir, 'saves')).filter((d) => isDir(path.join(gameDir, 'saves', d))).length : 0, ...extra };
}

function prismLike(root, source) {
  const out = [];
  const inst = path.join(root, 'instances');
  if (!isDir(inst)) return out;
  for (const d of fs.readdirSync(inst)) {
    const dir = path.join(inst, d);
    if (!isDir(dir) || d.startsWith('_') || d.startsWith('.')) continue;
    const gameDir = isDir(path.join(dir, '.minecraft')) ? path.join(dir, '.minecraft') : path.join(dir, 'minecraft');
    if (!isDir(gameDir)) continue;
    let name = d;
    try { const m = /^name=(.*)$/m.exec(fs.readFileSync(path.join(dir, 'instance.cfg'), 'utf8')); if (m) name = m[1].trim(); } catch { /* egal */ }
    let version = '', loader = 'vanilla';
    const pack = readJson(path.join(dir, 'mmc-pack.json'));
    for (const c of (pack && pack.components) || []) {
      if (c.uid === 'net.minecraft') version = c.version || c.cachedVersion || '';
      else if (c.uid === 'net.fabricmc.fabric-loader') loader = 'fabric';
      else if (c.uid === 'org.quiltmc.quilt-loader') loader = 'quilt';
      else if (c.uid === 'net.minecraftforge') loader = 'forge';
      else if (c.uid === 'net.neoforged') loader = 'neoforge';
    }
    out.push(entry(source, name, gameDir, version, loader));
  }
  return out;
}

function curseforgeApp() {
  const out = [];
  const roots = [path.join(os.homedir(), 'curseforge', 'minecraft', 'Instances'), path.join(os.homedir(), 'Documents', 'Curse', 'Minecraft', 'Instances')];
  for (const root of roots) {
    if (!isDir(root)) continue;
    for (const d of fs.readdirSync(root)) {
      const dir = path.join(root, d);
      const j = readJson(path.join(dir, 'minecraftinstance.json'));
      if (!j) continue;
      const base = String((j.baseModLoader && j.baseModLoader.name) || '').toLowerCase();
      const loader = base.startsWith('fabric') ? 'fabric' : base.startsWith('quilt') ? 'quilt' : base.startsWith('neoforge') ? 'neoforge' : base.startsWith('forge') ? 'forge' : 'vanilla';
      out.push(entry('CurseForge', j.name || d, dir, j.gameVersion, loader));
    }
  }
  return out;
}

function modrinthApp() {
  const out = [];
  for (const base of ['ModrinthApp', 'com.modrinth.theseus']) {
    const root = path.join(APPDATA(), base, 'profiles');
    if (!isDir(root)) continue;
    for (const d of fs.readdirSync(root)) {
      const dir = path.join(root, d);
      if (!isDir(dir)) continue;
      const j = readJson(path.join(dir, 'profile.json'));
      const meta = (j && j.metadata) || j || {};
      out.push(entry('Modrinth App', meta.name || d, dir, meta.game_version || '', String(meta.loader || '').toLowerCase() || (isDir(path.join(dir, 'mods')) ? '' : 'vanilla')));
    }
  }
  return out;
}

function officialLauncher() {
  const out = [];
  const mc = process.platform === 'win32' ? path.join(APPDATA(), '.minecraft') : path.join(os.homedir(), process.platform === 'darwin' ? 'Library/Application Support/minecraft' : '.minecraft');
  const j = readJson(path.join(mc, 'launcher_profiles.json'));
  if (!j || !j.profiles) return out;
  for (const p of Object.values(j.profiles)) {
    const id = String(p.lastVersionId || '');
    if (!id || /^latest-(release|snapshot)$/.test(id)) continue;
    let version = id, loader = 'vanilla', m;
    if ((m = /^fabric-loader-[^-]+-(.+)$/.exec(id))) { version = m[1]; loader = 'fabric'; }
    else if ((m = /^quilt-loader-[^-]+-(.+)$/.exec(id))) { version = m[1]; loader = 'quilt'; }
    else if ((m = /^(\d[\d.]*)-forge-/.exec(id))) { version = m[1]; loader = 'forge'; }
    else if ((m = /^neoforge-(\d+)\.(\d+)\./.exec(id))) { version = `1.${m[1]}${m[2] !== '0' ? '.' + m[2] : ''}`; loader = 'neoforge'; }
    const gameDir = p.gameDir && isDir(p.gameDir) ? p.gameDir : mc;
    out.push(entry('Minecraft Launcher', p.name || id, gameDir, version, loader));
  }
  return out;
}

async function detect() {
  const list = [
    ...prismLike(path.join(APPDATA(), 'PrismLauncher'), 'Prism Launcher'),
    ...prismLike(path.join(APPDATA(), 'PolyMC'), 'PolyMC'),
    ...prismLike(path.join(APPDATA(), 'MultiMC'), 'MultiMC'),
    ...curseforgeApp(), ...modrinthApp(), ...officialLauncher(),
  ];
  return list.map((x, i) => ({ ...x, key: crypto.createHash('sha1').update(x.gameDir + '|' + x.name).digest('hex').slice(0, 12), idx: i }));
}

/** Einen beliebigen Ordner pruefen (Minecraft-Spielordner oder Instanz mit .minecraft/minecraft darin). */
function inspectFolder(dir) {
  let gameDir = dir;
  for (const sub of ['.minecraft', 'minecraft']) if (isDir(path.join(dir, sub))) gameDir = path.join(dir, sub);
  const known = ['mods', 'saves', 'resourcepacks', 'shaderpacks', 'config', 'options.txt'].some((f) => exists(path.join(gameDir, f)));
  if (!known) throw new Error('In diesem Ordner liegen keine Minecraft-Daten (mods, saves, config …)');
  // Version und Loader aus den Mods raten
  let version = '', loader = isDir(path.join(gameDir, 'mods')) ? 'fabric' : 'vanilla';
  const pack = readJson(path.join(dir, 'mmc-pack.json'));
  for (const c of (pack && pack.components) || []) {
    if (c.uid === 'net.minecraft') version = c.version || c.cachedVersion || '';
    else if (c.uid === 'net.fabricmc.fabric-loader' || c.uid === 'org.quiltmc.quilt-loader') loader = 'fabric';
    else if (c.uid === 'net.minecraftforge') loader = 'forge';
    else if (c.uid === 'net.neoforged') loader = 'neoforge';
  }
  const cf = readJson(path.join(dir, 'minecraftinstance.json'));
  if (cf) version = cf.gameVersion || '';
  return entry('Ordner', path.basename(dir), gameDir, version, loader);
}

// ---------- Uebernehmen ----------
const COPY = [
  { key: 'mods', dir: 'mods' }, { key: 'resourcepacks', dir: 'resourcepacks' }, { key: 'shaderpacks', dir: 'shaderpacks' },
  { key: 'config', dir: 'config' }, { key: 'options', file: 'options.txt' }, { key: 'options', file: 'optionsof.txt' },
  { key: 'options', file: 'optionsshaders.txt' }, { key: 'servers', file: 'servers.dat' }, { key: 'saves', dir: 'saves' },
  { key: 'screenshots', dir: 'screenshots' }, { key: 'schematics', dir: 'schematics' },
];
async function sizeOf(p) {
  let total = 0;
  const walk = async (q) => {
    const st = await fsp.lstat(q).catch(() => null);
    if (!st) return;
    if (st.isDirectory()) for (const e of await fsp.readdir(q)) await walk(path.join(q, e));
    else total += st.size;
  };
  await walk(p);
  return total;
}

const PERF_IDS = { 'fabric-api': 'fabric-api', fabric: 'fabric-api', sodium: 'sodium', lithium: 'lithium', ferritecore: 'ferrite-core', entityculling: 'entityculling', immediatelyfast: 'immediatelyfast', modmenu: 'modmenu', iris: 'iris' };

/** Mods per SHA1 auf Modrinth erkennen, damit sie in der Mod-Liste erscheinen und nicht doppelt geladen werden. */
async function identify(modsDir, version, loader) {
  const files = (await fsp.readdir(modsDir).catch(() => [])).filter((f) => /\.jar(\.disabled)?$/i.test(f));
  const byHash = {};
  for (const f of files) byHash[crypto.createHash('sha1').update(await fsp.readFile(path.join(modsDir, f))).digest('hex')] = f;
  const hashes = Object.keys(byHash);
  if (!hashes.length) return { known: [], unknown: [] };
  const H = { 'Content-Type': 'application/json', 'User-Agent': 'GranitLauncher (granit-client.de)' };
  let found = {};
  try {
    const r = await fetch('https://api.modrinth.com/v2/version_files', { method: 'POST', headers: H, body: JSON.stringify({ hashes, algorithm: 'sha1' }) });
    if (r.ok) found = await r.json();
  } catch { /* offline: alles als eigene Dateien uebernehmen */ }
  const ids = [...new Set(Object.values(found).map((v) => v.project_id))];
  let projects = {};
  if (ids.length) {
    try {
      const r = await fetch('https://api.modrinth.com/v2/projects?ids=' + encodeURIComponent(JSON.stringify(ids)), { headers: H });
      if (r.ok) for (const p of await r.json()) projects[p.id] = p;
    } catch { /* egal */ }
  }
  const known = [], unknown = [];
  for (const [hash, f] of Object.entries(byHash)) {
    const v = found[hash], pr = v && projects[v.project_id];
    if (!v || !pr) { unknown.push(f); continue; }
    const file = (v.files || []).find((x) => x.hashes && x.hashes.sha1 === hash) || v.files[0] || {};
    known.push({
      projectId: v.project_id, slug: pr.slug, title: pr.title, icon: pr.icon_url, type: 'mod',
      versionId: v.id, version: v.version_number, filename: f.replace(/\.disabled$/i, ''), url: file.url, sha1: hash,
      enabled: !/\.disabled$/i.test(f),
    });
  }
  return { known, unknown };
}

/**
 * Ein Profil uebernehmen. opts: { name, version, loader, parts: {mods,resourcepacks,shaderpacks,config,options,servers,saves,screenshots,schematics}, granit }
 */
async function importProfile(src, opts, progress = () => {}) {
  const gameDir = src.gameDir;
  if (!isDir(gameDir)) throw new Error('Ordner nicht gefunden');
  const version = String(opts.version || src.version || '').trim();
  if (!/^\d[\w.\-]*$/.test(version)) throw new Error('Bitte die Minecraft-Version angeben');
  let loader = LOADERS.includes(opts.loader) ? opts.loader : (src.loader || 'fabric');
  if (loader === 'quilt') loader = 'fabric'; // Quilt-Mods laufen meist auch mit Fabric
  const parts = { ...(opts.parts || {}) };
  // Granit startet Fabric und Vanilla. Forge/NeoForge-Mods laufen damit nicht: Rest uebernehmen, Mods weglassen.
  const forge = loader === 'forge' || loader === 'neoforge';
  if (forge) { loader = 'vanilla'; parts.mods = false; parts.config = false; }
  if (!['fabric', 'vanilla'].includes(loader)) loader = 'fabric';
  const profile = await profiles.upsert({
    name: String(opts.name || src.name || 'Importiert').slice(0, 40), color: '#7aa2ff', icon: '',
    version, loader, novara: !!opts.granit && loader === 'fabric', performance: !!opts.granit && loader === 'fabric', ram: 4, jvmArgs: '', mods: [], imported: src.source,
  });
  const dest = P.instance(profile.id);
  await fsp.mkdir(dest, { recursive: true });
  let copied = 0;
  for (const c of COPY) {
    if (parts[c.key] === false) continue;
    if (c.key === 'saves' && !parts.saves) continue; // Welten nur auf Wunsch (koennen gross sein)
    const from = path.join(gameDir, c.dir || c.file);
    if (!exists(from)) continue;
    progress(`${c.dir || c.file} wird kopiert …`);
    await fsp.cp(from, path.join(dest, c.dir || c.file), { recursive: true, force: true, errorOnExist: false });
    copied++;
  }
  // Mods erkennen
  let modInfo = { known: [], unknown: [] };
  if (parts.mods !== false && isDir(path.join(dest, 'mods')) && loader !== 'vanilla') {
    progress('Mods werden erkannt …');
    modInfo = await identify(path.join(dest, 'mods'), version, loader);
    // Granit-Mod alter Profile nicht doppelt mitnehmen
    if (opts.granit) {
      for (const f of await fsp.readdir(path.join(dest, 'mods'))) if (/^(novara|granit)-client/i.test(f)) await fsp.rm(path.join(dest, 'mods', f), { force: true });
    }
    await profiles.update(profile.id, (p) => { p.mods = modInfo.known; });
  }
  return { profileId: profile.id, name: profile.name, copied, forge, modsKnown: modInfo.known.length, modsOther: modInfo.unknown.length };
}

module.exports = { detect, inspectFolder, importProfile, sizeOf };
