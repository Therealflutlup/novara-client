'use strict';
// Eigene Minecraft-Server (Paper) im Launcher: anlegen/importieren, starten, Konsole,
// Plugins, eigene Dateien, Text & Bild – und ueber Granit fuer Freunde beitretbar machen.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const net = require('net');
const crypto = require('crypto');
const { spawn } = require('child_process');
const P = require('./paths');
// Electron 33 (Node 20) hat kein eingebautes WebSocket im Hauptprozess
const WebSocket = globalThis.WebSocket || require('ws');
const { getJson, download, UA } = require('./http');
const versions = require('./versions');
const modrinth = require('./modrinth');
const software = require('./server-software');

const FILL = process.env.NOVARA_PAPER_API || 'https://fill.papermc.io';
const META = 'granit-server.json';
const listFile = () => path.join(P.root(), 'servers.json');

const running = new Map(); // id -> { proc, log: [], players, bridge }
let hooks = { log() {}, state() {}, token: async () => null, backend: '', java: async () => 'java' };
function setHooks(h) { hooks = { ...hooks, ...h }; }

// ---------- Liste ----------
async function readList() {
  try { return JSON.parse(await fsp.readFile(listFile(), 'utf8')); } catch { return []; }
}
async function writeList(list) {
  await fsp.mkdir(P.root(), { recursive: true });
  await fsp.writeFile(listFile(), JSON.stringify(list, null, 2));
}
async function get(id) {
  const s = (await readList()).find((x) => x.id === id);
  if (!s) throw new Error('Server nicht gefunden');
  return s;
}
async function update(id, patch) {
  const list = await readList();
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) throw new Error('Server nicht gefunden');
  list[i] = { ...list[i], ...patch };
  await writeList(list);
  return list[i];
}

function status(id) {
  const r = running.get(id);
  if (!r) return { running: false };
  return { running: true, ready: r.ready, players: r.players.size, granit: r.bridge ? r.bridge.state : 'aus', since: r.since };
}

async function list() {
  const l = await readList();
  return Promise.all(l.map(async (s) => ({ ...s, status: status(s.id), icon: await iconData(s), exists: fs.existsSync(s.dir) })));
}

// ---------- Anlegen / Importieren ----------
async function paperVersions(type = 'paper') { return software.list(type); }
function cmpVersion(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
}
/** Ersten freien TCP-Port ab start finden (auch Ports anderer Granit-Server auslassen). */
async function freePort(start) {
  const used = new Set();
  try {
    for (const s of await list()) {
      const p = Number((await readProps(s.dir).catch(() => ({})))['server-port']);
      if (p) used.add(p);
    }
  } catch { /* egal */ }
  const tryPort = (port) => new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.listen(port, '0.0.0.0', () => srv.close(() => resolve(true)));
  });
  for (let port = start; port < start + 100; port++) {
    if (used.has(port)) continue;
    if (await tryPort(port)) return port;
  }
  return start;
}

async function create({ name, version, eula, ram, type }, progress) {
  if (!eula) throw new Error('Bitte die Minecraft-EULA bestätigen');
  type = software.TYPES[type] ? type : 'paper';
  const id = 'srv-' + crypto.randomBytes(4).toString('hex');
  const dir = path.join(P.root(), 'servers', id);
  await fsp.mkdir(dir, { recursive: true });
  let build;
  try { ({ build } = await software.fetchJar(type, version, path.join(dir, 'server.jar'), progress)); } catch (e) { await fsp.rm(dir, { recursive: true, force: true }); throw e; }
  await fsp.writeFile(path.join(dir, 'eula.txt'), '# Bestätigt im Granit Launcher\neula=true\n');
  if (type !== 'velocity') await writeProps(dir, { motd: name, 'server-port': String(await freePort(25565)) });
  if (type === 'fabric') await fabricApi(dir, version, progress).catch(() => {});
  const s = { id, name: String(name || 'Mein Server').slice(0, 40), version, type, dir, jar: 'server.jar', ram: Math.max(1, Math.min(100, (ram | 0) || (type === 'velocity' ? 1 : 4))), build, created: Date.now(), granit: true, managed: true };
  const l = await readList(); l.push(s); await writeList(l);
  return s;
}
async function fabricApi(dir, version, progress) {
  progress && progress('Fabric API wird geladen …');
  const info = await modrinth.resolveVersion('fabric-api', version, 'fabric');
  const mods = path.join(dir, 'mods');
  await fsp.mkdir(mods, { recursive: true });
  for (const f of await fsp.readdir(mods)) if (/^fabric-api-.*\.jar$/i.test(f) && f !== info.filename) await fsp.rm(path.join(mods, f), { force: true });
  await download(info.url, path.join(mods, info.filename), info.sha1);
}
const typeOf = (s) => (s && software.TYPES[s.type] ? s.type : 'paper');

/** Server-Software oder Minecraft-Version wechseln (vorher automatisch Backup). */
async function changeSoftware(id, { type, version, backup = true }, progress = () => {}) {
  if (running.has(id)) throw new Error('Stoppe den Server, bevor du Software oder Version änderst');
  const s = await get(id);
  if (!software.TYPES[type]) throw new Error('Unbekannte Server-Software');
  if (!version) throw new Error('Bitte eine Version wählen');
  if (backup) {
    progress('Backup vom jetzigen Stand wird erstellt …');
    await require('./panel-agent').createBackup(s, `vor Wechsel auf ${software.TYPES[type].name} ${version}`);
  }
  const tmp = path.join(s.dir, 'server.jar.granit-new');
  const { build } = await software.fetchJar(type, version, tmp, progress);
  await fsp.rename(tmp, path.join(s.dir, 'server.jar'));
  if (type === 'fabric') await fabricApi(s.dir, version, progress).catch(() => {});
  if (!fs.existsSync(path.join(s.dir, 'eula.txt'))) await fsp.writeFile(path.join(s.dir, 'eula.txt'), '# Bestätigt im Granit Launcher\neula=true\n');
  if (type !== 'velocity' && !fs.existsSync(path.join(s.dir, 'server.properties'))) await writeProps(s.dir, { motd: s.name, 'server-port': String(await freePort(25565)) });
  // Handy-Spieler (Geyser-Spigot) passt nur zu Plugin-Servern
  if (!software.TYPES[type].bedrock && (await bedrockInstalled(s))) await setBedrock(s, false);
  progress('Fertig.');
  return update(id, { type, version, build, jar: 'server.jar' });
}

async function importFolder(dir) {
  const jar = await findJar(dir);
  if (!jar) throw new Error('In diesem Ordner ist keine Server-.jar (z. B. server.jar)');
  const props = await readProps(dir);
  const version = await detectVersion(dir) || '';
  const id = 'srv-' + crypto.randomBytes(4).toString('hex');
  const name = stripColors(props.motd || '') || path.basename(dir);
  const type = await software.detect(dir, path.basename(jar));
  const s = { id, name: name.slice(0, 40), version, type, dir, jar: path.basename(jar), ram: 4, created: Date.now(), granit: true, managed: false };
  const l = await readList(); l.push(s); await writeList(l);
  return s;
}

async function remove(id, deleteFiles) {
  if (running.has(id)) throw new Error('Erst den Server stoppen');
  const s = await get(id);
  await writeList((await readList()).filter((x) => x.id !== id));
  // Nur Server loeschen, die der Launcher selbst angelegt hat
  if (deleteFiles && s.managed && s.dir.startsWith(path.join(P.root(), 'servers'))) await fsp.rm(s.dir, { recursive: true, force: true });
}

// ---------- server.properties ----------
async function readProps(dir) {
  const out = {};
  try {
    const txt = await fsp.readFile(path.join(dir, 'server.properties'), 'utf8');
    for (const line of txt.split(/\r?\n/)) {
      if (!line || line.startsWith('#')) continue;
      const i = line.indexOf('=');
      if (i > 0) out[line.slice(0, i).trim()] = unescapeProp(line.slice(i + 1));
    }
  } catch { /* noch keine Datei */ }
  return out;
}
async function writeProps(dir, patch) {
  const file = path.join(dir, 'server.properties');
  let lines = [];
  try { lines = (await fsp.readFile(file, 'utf8')).split(/\r?\n/); } catch { lines = ['#Minecraft server properties']; }
  const done = new Set();
  lines = lines.map((line) => {
    const i = line.indexOf('=');
    if (i <= 0 || line.startsWith('#')) return line;
    const k = line.slice(0, i).trim();
    if (k in patch) { done.add(k); return `${k}=${escapeProp(patch[k])}`; }
    return line;
  });
  for (const [k, v] of Object.entries(patch)) if (!done.has(k)) lines.push(`${k}=${escapeProp(v)}`);
  await fsp.writeFile(file, lines.filter((l, i, a) => !(i === a.length - 1 && l === '')).join('\n') + '\n');
}
function escapeProp(v) {
  return String(v).replace(/\\/g, '\\\\').replace(/[^\x20-\x7e]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}
function unescapeProp(v) {
  return v.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\(.)/g, '$1');
}
const stripColors = (s) => String(s || '').replace(/[§&][0-9a-fk-or]/gi, '').trim();

async function settings(id) {
  const s = await get(id);
  const p = await readProps(s.dir);
  return { name: s.name, version: s.version, type: typeOf(s), typeName: software.TYPES[typeOf(s)].name, ram: s.ram, granit: s.granit !== false, panel: s.panel !== false, port: await portOf(s), motd: p.motd || '',
    maxPlayers: Number(p['max-players'] || 20), whitelist: p['white-list'] === 'true', onlineMode: p['online-mode'] !== 'false', desc: s.desc || '',
    bedrock: await bedrockInstalled(s), bedrockPort: 19132, lanIp: lanIp(), pcRam: Math.round(require('os').totalmem() / 1073741824) };
}

// ---------- Handy-Spieler (Bedrock) ueber Geyser + Floodgate ----------
const GEYSER = process.env.NOVARA_GEYSER_API || 'https://download.geysermc.org';
const BEDROCK_JARS = { geyser: 'Geyser-Spigot.jar', floodgate: 'floodgate-spigot.jar' };
async function bedrockInstalled(s) {
  return fs.existsSync(path.join(s.dir, 'plugins', BEDROCK_JARS.geyser)) && fs.existsSync(path.join(s.dir, 'plugins', BEDROCK_JARS.floodgate));
}
function lanIp() {
  for (const list of Object.values(require('os').networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(a.address)) return a.address;
  }
  return null;
}
async function setBedrock(s, on) {
  const dir = path.join(s.dir, 'plugins');
  if (!on) {
    for (const f of Object.values(BEDROCK_JARS)) await fsp.rm(path.join(dir, f), { force: true });
    return;
  }
  await fsp.mkdir(dir, { recursive: true });
  for (const [project, file] of Object.entries(BEDROCK_JARS)) {
    // offizielle Downloads von GeyserMC (immer die neueste Version)
    await download(`${GEYSER}/v2/projects/${project}/versions/latest/builds/latest/downloads/spigot`, path.join(dir, file));
  }
}
/** Vor dem Start: Geyser soll Floodgate nutzen (Handy-Spieler brauchen kein Java-Konto). */
async function patchGeyser(s) {
  const cfg = path.join(s.dir, 'plugins', 'Geyser-Spigot', 'config.yml');
  try {
    const t = await fsp.readFile(cfg, 'utf8');
    const n = t.replace(/^(\s*auth-type:\s*)["']?\w+["']?/m, '$1floodgate');
    if (n !== t) await fsp.writeFile(cfg, n);
  } catch { /* erster Start: Datei gibt es noch nicht */ }
}
async function saveSettings(id, v) {
  const s = await get(id);
  const patch = {};
  if (v.port && typeOf(s) === 'velocity') {
    const f = path.join(s.dir, 'velocity.toml');
    const t = await fsp.readFile(f, 'utf8').catch(() => null);
    const port = Math.max(1024, Math.min(65535, v.port | 0));
    if (t != null) await fsp.writeFile(f, t.replace(/^(\s*bind\s*=\s*"[^"]*:)\d+(")/m, `$1${port}$2`));
  } else if (v.port) patch['server-port'] = String(Math.max(1024, Math.min(65535, v.port | 0)));
  if (v.maxPlayers) patch['max-players'] = String(Math.max(1, Math.min(500, v.maxPlayers | 0)));
  if (typeof v.whitelist === 'boolean') patch['white-list'] = String(v.whitelist);
  if (typeof v.motd === 'string') patch.motd = v.motd.replace(/&([0-9a-fk-or])/gi, '§$1').slice(0, 120);
  if (typeOf(s) === 'velocity') { delete patch['max-players']; delete patch['white-list']; delete patch.motd; }
  if (Object.keys(patch).length) await writeProps(s.dir, patch);
  const meta = {};
  if (v.name) meta.name = String(v.name).slice(0, 40);
  if (v.ram) meta.ram = Math.max(1, Math.min(100, v.ram | 0));
  if (typeof v.granit === 'boolean') meta.granit = v.granit;
  if (typeof v.panel === 'boolean') meta.panel = v.panel;
  if (typeof v.desc === 'string') meta.desc = v.desc.slice(0, 140);
  if (v.bedrock === true && !software.TYPES[typeOf(s)].bedrock) throw new Error(`Handy-Spieler (Geyser) gehen hier nur mit Paper, Purpur, Spigot oder Bukkit – nicht mit ${software.TYPES[typeOf(s)].name}`);
  if (typeof v.bedrock === 'boolean' && v.bedrock !== (await bedrockInstalled(s))) {
    if (running.has(id)) throw new Error('Stoppe den Server, bevor du Handy-Spieler an- oder ausschaltest');
    await setBedrock(s, v.bedrock);
  }
  const out = await update(id, meta);
  const r = running.get(id);
  if (r && r.bridge) r.bridge.sendInfo(); // Text/Bild sofort an Granit
  return out;
}

// ---------- Bild ----------
async function iconData(s) {
  try { return 'data:image/png;base64,' + (await fsp.readFile(path.join(s.dir, 'server-icon.png'))).toString('base64'); } catch { return null; }
}
async function setIcon(id, dataUrl) {
  const s = await get(id);
  const m = /^data:image\/png;base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('Kein PNG-Bild');
  const buf = Buffer.from(m[1], 'base64');
  if (buf.length > 200000) throw new Error('Bild zu groß');
  await fsp.writeFile(path.join(s.dir, 'server-icon.png'), buf);
  const r = running.get(id);
  if (r && r.bridge) r.bridge.sendInfo();
}

// ---------- Version / Jar ----------
async function findJar(dir) {
  for (const n of ['server.jar', 'paper.jar']) if (fs.existsSync(path.join(dir, n))) return path.join(dir, n);
  try { const f = (await fsp.readdir(dir)).find((x) => /^(paper|purpur|spigot|server).*\.jar$/i.test(x)); return f ? path.join(dir, f) : null; } catch { return null; }
}
async function detectVersion(dir) {
  try {
    const t = await fsp.readFile(path.join(dir, 'version_history.json'), 'utf8');
    const all = [...t.matchAll(/MC: ([0-9][0-9.]*)/g)];
    if (all.length) return all[all.length - 1][1];
  } catch { /* weiter */ }
  return null;
}
async function javaFor(version) {
  let component = /^1\./.test(version || '') ? 'java-runtime-delta' : 'java-runtime-epsilon';
  try {
    const entry = await versions.versionEntry(version);
    const vj = await getJson(entry.url);
    if (vj.javaVersion && vj.javaVersion.component) component = vj.javaVersion.component;
  } catch { /* Standard */ }
  return hooks.java(component);
}

async function portOf(s) {
  if (typeOf(s) === 'velocity') {
    const t = await fsp.readFile(path.join(s.dir, 'velocity.toml'), 'utf8').catch(() => '');
    const m = /^\s*bind\s*=\s*"[^"]*:(\d+)"/m.exec(t);
    return m ? Number(m[1]) : 25565;
  }
  return Number((await readProps(s.dir))['server-port'] || 25565);
}

// ---------- Start / Stop ----------
function pushLog(id, line) {
  const r = running.get(id);
  if (!r) return;
  r.log.push(line);
  if (r.log.length > 800) r.log.splice(0, r.log.length - 800);
  hooks.log(id, line);
}
function logs(id) { const r = running.get(id); return r ? r.log.slice() : []; }

async function start(id, progress) {
  if (running.has(id)) return status(id);
  const s = await get(id);
  if (!fs.existsSync(s.dir)) throw new Error('Der Server-Ordner existiert nicht mehr');
  const jar = s.jar ? path.join(s.dir, s.jar) : await findJar(s.dir);
  if (!jar || !fs.existsSync(jar)) throw new Error('Keine Server-.jar gefunden');
  const type = typeOf(s);
  const eula = await fsp.readFile(path.join(s.dir, 'eula.txt'), 'utf8').catch(() => '');
  if (type !== 'velocity' && !/eula\s*=\s*true/i.test(eula)) throw new Error('EULA nicht bestätigt (eula.txt)');
  const version = s.version || (await detectVersion(s.dir)) || '';
  if (software.TYPES[type].bedrock && (await bedrockInstalled(s))) await patchGeyser(s);
  progress && progress('Java wird vorbereitet …');
  let java = await javaFor(type === 'velocity' ? '' : version);
  java = java.replace(/javaw\.exe$/i, 'java.exe');
  const ram = Math.max(1, s.ram || 4);
  const args = [`-Xms${Math.min(2, ram)}G`, `-Xmx${ram}G`, '-XX:+UseG1GC', '-XX:+ParallelRefProcEnabled', '-XX:MaxGCPauseMillis=200', '-jar', jar];
  if (type !== 'velocity') args.push('nogui');
  const proc = spawn(java, args, { cwd: s.dir, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  const r = { proc, log: [], players: new Set(), ready: false, since: Date.now(), bridge: null, port: 25565, type };
  running.set(id, r);
  r.port = await portOf(s);
  const onData = (chunk) => {
    for (const line of chunk.toString('utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      pushLog(id, line);
      if (!r.ready && /Done \([0-9.,]+s\)!/.test(line)) {
        r.ready = true;
        hooks.state(id, status(id));
        detectVersion(s.dir).then((v) => { if (v && v !== s.version) update(id, { version: v }).catch(() => {}); });
        if (s.granit !== false) startBridge(id).catch((e) => pushLog(id, '[Granit] ' + e.message));
      }
      const vm = !s.version && /Starting minecraft server version ([0-9][0-9.a-z-]*)/i.exec(line);
      if (vm) { s.version = vm[1]; update(id, { version: vm[1] }).then(() => hooks.state(id, status(id))).catch(() => {}); }
      let m = /: ([A-Za-z0-9_]{2,16}) joined the game/.exec(line);
      if (m) { r.players.add(m[1]); hooks.state(id, status(id)); r.bridge && r.bridge.sendPlayers(); }
      if (!m && type === 'velocity') { m = /\[connected player\] ([A-Za-z0-9_]{2,16}) \(.*has connected/.exec(line); if (m) { r.players.add(m[1]); hooks.state(id, status(id)); r.bridge && r.bridge.sendPlayers(); } }
      m = /: ([A-Za-z0-9_]{2,16}) left the game/.exec(line) || (type === 'velocity' && /\[connected player\] ([A-Za-z0-9_]{2,16}) \(.*has disconnected/.exec(line));
      if (m) { r.players.delete(m[1]); hooks.state(id, status(id)); r.bridge && r.bridge.sendPlayers(); }
    }
  };
  proc.stdout.on('data', onData);
  proc.stderr.on('data', onData);
  proc.on('error', (e) => pushLog(id, '[Granit] Start fehlgeschlagen: ' + e.message));
  proc.on('exit', (code) => {
    pushLog(id, `[Granit] Server beendet (Code ${code})`);
    if (r.bridge) r.bridge.close();
    running.delete(id);
    hooks.state(id, status(id));
  });
  pushLog(id, `[Granit] Starte ${path.basename(jar)} mit ${ram} GB RAM …`);
  hooks.state(id, status(id));
  return status(id);
}

function command(id, cmd) {
  const r = running.get(id);
  if (!r) throw new Error('Server läuft nicht');
  const c = String(cmd || '').replace(/^\//, '').trim();
  if (!c) return;
  pushLog(id, '> ' + c);
  r.proc.stdin.write(c + '\n');
}
function stop(id) {
  const r = running.get(id);
  if (!r) return;
  try { r.proc.stdin.write((r.type === 'velocity' ? 'end' : 'stop') + '\n'); } catch { /* egal */ }
  setTimeout(() => { if (running.get(id) === r) r.proc.kill(); }, 60000).unref();
}
function kill(id) {
  const r = running.get(id);
  if (r) try { r.proc.kill('SIGKILL'); } catch { /* egal */ }
}
function players(id) { const r = running.get(id); return r ? [...r.players] : []; }
async function stopAndWait(id, ms = 70000) {
  if (!running.has(id)) return;
  stop(id);
  const t0 = Date.now();
  while (running.has(id) && Date.now() - t0 < ms) await new Promise((res) => setTimeout(res, 300));
  if (running.has(id)) { kill(id); await new Promise((res) => setTimeout(res, 1500)); }
}
async function stopAll() {
  const ids = [...running.keys()];
  ids.forEach(stop);
  const t0 = Date.now();
  while (running.size && Date.now() - t0 < 30000) await new Promise((res) => setTimeout(res, 300));
}

// ---------- Granit-Verbindung (wie GranitServer.jar, nur eingebaut) ----------
function wsBase() { return hooks.backend.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:'); }
async function startBridge(id) {
  const r = running.get(id);
  if (!r || r.bridge) return;
  const s = await get(id);
  const token = await hooks.token();
  if (!token) { pushLog(id, '[Granit] Nicht angemeldet – Freunde können nicht über Granit beitreten'); return; }
  const b = { state: 'verbindet', ws: null, closed: false, retry: 3000, conns: new Set() };
  r.bridge = b;
  b.sendPlayers = () => { try { b.ws && b.ws.readyState === 1 && b.ws.send(JSON.stringify({ type: 'players', count: r.players.size })); } catch { /* egal */ } };
  b.sendInfo = async () => {
    try {
      const cur = await get(id);
      const icon = await iconData(cur);
      b.ws && b.ws.readyState === 1 && b.ws.send(JSON.stringify({ type: 'info', desc: cur.desc || '', icon: icon && icon.length < 60000 ? icon : null, server: true }));
    } catch { /* egal */ }
  };
  b.close = () => { b.closed = true; try { b.ws && b.ws.close(); } catch { /* egal */ } for (const c of b.conns) c(); };
  let tok = token, fails = 0;
  const connect = async () => {
    if (b.closed) return;
    // Nach Fehlversuchen frisch anmelden: alte Tokens laufen nach weiteren Logins (Spiel/Launcher) ab
    if (fails > 0) { try { tok = (await hooks.token(true)) || tok; } catch { /* spaeter nochmal */ } }
    if (b.closed) return;
    const url = `${wsBase()}/api/relay/host?world=${encodeURIComponent(s.name)}&version=${encodeURIComponent(s.version || '')}&token=${encodeURIComponent(tok)}`;
    const ws = new WebSocket(url);
    b.ws = ws;
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString()); } catch { return; }
      if (m.type === 'ready') {
        b.state = 'an'; b.retry = 3000; fails = 0;
        pushLog(id, '[Granit] Freunde können jetzt beitreten: ESC → Granit Client → Freunde → Beitreten');
        hooks.state(id, status(id));
        b.sendPlayers(); b.sendInfo();
      } else if (m.type === 'conn') accept(id, b, tok, m.id, m.guest, m.kind, m.via);
    };
    let gone = false;
    // Node meldet einen abgelehnten Handshake (z. B. 401) nur per onerror, ohne onclose
    const lost = () => {
      if (gone) return; gone = true;
      try { ws.close(); } catch { /* egal */ }
      if (b.closed) { b.state = 'aus'; return; }
      const wasOn = b.state === 'an';
      b.state = 'verbindet'; hooks.state(id, status(id));
      fails++;
      if (wasOn) b.retry = 2000;
      pushLog(id, `[Granit] Verbindung getrennt – neuer Versuch in ${Math.round(b.retry / 1000)} s`);
      setTimeout(connect, b.retry); b.retry = Math.min(b.retry * 2, 30000);
    };
    ws.onclose = lost;
    ws.onerror = lost;
  };
  connect();
}
function accept(id, b, token, cid, guest, kind, via) {
  const r = running.get(id);
  if (!r) return;
  const sock = net.connect(r.port, '127.0.0.1');
  const ws = new WebSocket(`${wsBase()}/api/relay/accept?id=${encodeURIComponent(cid)}&token=${encodeURIComponent(token)}`);
  ws.binaryType = 'arraybuffer';
  const pending = [];
  let done = false;
  const end = () => { if (done) return; done = true; b.conns.delete(end); try { sock.destroy(); } catch { /* egal */ } try { ws.close(); } catch { /* egal */ } };
  b.conns.add(end);
  if (kind !== 'status') pushLog(id, `[Granit] ${guest || 'Jemand'} verbindet sich ${via === 'adresse' ? 'über deine Granit-Adresse' : 'über Granit'} …`);
  sock.setNoDelay(true);
  sock.on('data', (d) => {
    if (ws.readyState === 1) { ws.send(d); if (ws.bufferedAmount > 4 * 1024 * 1024) { sock.pause(); const t = setInterval(() => { if (ws.bufferedAmount < 1024 * 1024 || ws.readyState !== 1) { clearInterval(t); sock.resume(); } }, 20); } }
    else pending.push(d);
  });
  ws.onopen = () => { for (const d of pending) ws.send(d); pending.length = 0; };
  ws.onmessage = (ev) => { sock.write(Buffer.from(ev.data)); };
  ws.onclose = end; ws.onerror = end;
  sock.on('close', end); sock.on('error', end);
}
function setGranit(id, on) {
  const r = running.get(id);
  return update(id, { granit: !!on }).then(() => {
    if (!r) return;
    if (on && r.ready && !r.bridge) startBridge(id);
    if (!on && r.bridge) { r.bridge.close(); r.bridge = null; hooks.state(id, status(id)); }
  });
}

// ---------- Plugins (bzw. Mods bei Fabric) ----------
const ADDONS = {
  paper: { ptype: 'plugin', loaders: ['paper', 'spigot', 'bukkit'], dir: 'plugins' },
  purpur: { ptype: 'plugin', loaders: ['purpur', 'paper', 'spigot', 'bukkit'], dir: 'plugins' },
  folia: { ptype: 'plugin', loaders: ['folia'], dir: 'plugins' },
  spigot: { ptype: 'plugin', loaders: ['spigot', 'bukkit'], dir: 'plugins' },
  bukkit: { ptype: 'plugin', loaders: ['bukkit'], dir: 'plugins' },
  velocity: { ptype: 'plugin', loaders: ['velocity'], dir: 'plugins', anyVersion: true },
  fabric: { ptype: 'mod', loaders: ['fabric'], dir: 'mods' },
};
function addonsOf(s, quiet) {
  const a = ADDONS[typeOf(s)];
  if (!a && !quiet) throw new Error('Vanilla-Server haben keine Plugins oder Mods – wechsle unter Einstellungen auf Paper oder Fabric');
  return a || { ptype: 'plugin', loaders: [], dir: 'plugins' };
}
async function pluginSearch(id, query, offset = 0) {
  const s = await get(id);
  const A = addonsOf(s);
  const facets = [[`project_type:${A.ptype}`], A.loaders.map((l) => `categories:${l}`)];
  if (s.version && !A.anyVersion) facets.push([`versions:${s.version}`]);
  const q = new URLSearchParams({ query: query || '', facets: JSON.stringify(facets), offset: String(offset), limit: '20', index: query ? 'relevance' : 'downloads' });
  const res = await getJson(`${modrinth.API}/v2/search?${q}`);
  const installed = new Set((await plugins(id)).map((p) => p.project).filter(Boolean));
  return { total: res.total_hits, hits: res.hits.map((h) => ({ id: h.project_id, slug: h.slug, title: h.title, description: h.description, icon: h.icon_url, downloads: h.downloads, author: h.author, installed: installed.has(h.project_id) })) };
}
async function pluginInstall(id, projectId, seen = new Set()) {
  const s = await get(id);
  if (seen.has(projectId)) return [];
  seen.add(projectId);
  const A = addonsOf(s);
  const params = new URLSearchParams({ loaders: JSON.stringify(A.loaders) });
  if (s.version && !A.anyVersion) params.set('game_versions', JSON.stringify([s.version]));
  const vers = await getJson(`${modrinth.API}/v2/project/${encodeURIComponent(projectId)}/version?${params}`);
  if (!vers.length) throw new Error(`Keine Version für Minecraft ${s.version || ''} gefunden`);
  const v = vers.find((x) => x.version_type === 'release') || vers[0];
  const file = v.files.find((f) => f.primary) || v.files[0];
  const dir = path.join(s.dir, addonsOf(s, true).dir);
  await fsp.mkdir(dir, { recursive: true });
  await download(file.url, path.join(dir, file.filename), file.hashes && file.hashes.sha1);
  const index = await pluginIndex(s);
  index[file.filename] = { project: v.project_id, version: v.version_number };
  await fsp.writeFile(path.join(dir, '.granit-plugins.json'), JSON.stringify(index, null, 2));
  const out = [file.filename];
  for (const dep of v.dependencies || []) {
    if (dep.dependency_type !== 'required' || !dep.project_id) continue;
    try { out.push(...(await pluginInstall(id, dep.project_id, seen))); } catch { /* optional weiter */ }
  }
  return out;
}
async function pluginIndex(s) {
  try { return JSON.parse(await fsp.readFile(path.join(s.dir, addonsOf(s, true).dir, '.granit-plugins.json'), 'utf8')); } catch { return {}; }
}
async function plugins(id) {
  const s = await get(id);
  const dir = path.join(s.dir, addonsOf(s, true).dir);
  const index = await pluginIndex(s);
  let files = [];
  try { files = await fsp.readdir(dir); } catch { return []; }
  const out = [];
  for (const f of files) {
    if (!/\.jar(\.disabled)?$/i.test(f)) continue;
    const st = await fsp.stat(path.join(dir, f)).catch(() => null);
    const key = f.replace(/\.disabled$/i, '');
    out.push({ file: f, name: key.replace(/\.jar$/i, ''), enabled: !/\.disabled$/i.test(f), size: st ? st.size : 0, project: index[key] && index[key].project, version: index[key] && index[key].version });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
async function pluginToggle(id, file, enabled) {
  const s = await get(id);
  const dir = path.join(s.dir, addonsOf(s, true).dir);
  const base = path.basename(file).replace(/\.disabled$/i, '');
  if (enabled) await fsp.rename(path.join(dir, base + '.disabled'), path.join(dir, base));
  else await fsp.rename(path.join(dir, base), path.join(dir, base + '.disabled'));
}
async function pluginRemove(id, file) {
  const s = await get(id);
  await fsp.rm(path.join(s.dir, addonsOf(s, true).dir, path.basename(file)), { force: true });
}

// ---------- Eigene Dateien ----------
const TARGETS = { plugins: 'plugins', root: '.', config: 'config', datapacks: null, world: null };
async function targetDir(s, target) {
  if (target === 'datapacks' || target === 'world') {
    const level = (await readProps(s.dir))['level-name'] || 'world';
    return target === 'world' ? path.join(s.dir, level) : path.join(s.dir, level, 'datapacks');
  }
  return path.join(s.dir, TARGETS[target] || 'plugins');
}
async function addFiles(id, target, files) {
  const s = await get(id);
  const dir = await targetDir(s, target);
  await fsp.mkdir(dir, { recursive: true });
  const done = [];
  for (const f of files || []) {
    const st = await fsp.stat(f).catch(() => null);
    if (!st) continue;
    const dest = path.join(dir, path.basename(f));
    if (st.isDirectory()) await fsp.cp(f, dest, { recursive: true });
    else await fsp.copyFile(f, dest);
    done.push(path.basename(f));
  }
  return { added: done, dir };
}
async function browse(id, rel = '.') {
  const s = await get(id);
  const dir = path.resolve(s.dir, rel);
  if (!dir.startsWith(path.resolve(s.dir))) throw new Error('Nicht erlaubt');
  const entries = await fsp.readdir(dir, { withFileTypes: true }).catch(() => []);
  const out = [];
  for (const e of entries) {
    if (e.name === '.granit-plugins.json') continue;
    const st = await fsp.stat(path.join(dir, e.name)).catch(() => null);
    out.push({ name: e.name, dir: e.isDirectory(), size: st ? st.size : 0, mtime: st ? st.mtimeMs : 0 });
  }
  out.sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name));
  return { rel: path.relative(s.dir, dir) || '.', entries: out, abs: dir };
}

module.exports = {
  freePort,
  runningCount: () => running.size, setHooks, list, create, importFolder, remove, paperVersions, settings, saveSettings, setIcon, start, stop, stopAll, command, logs, status,
  kill, players, stopAndWait, changeSoftware, softwareTypes: () => software.TYPES, softwareVersions: (t) => software.list(t), isRunning: (id) => running.has(id),
  setGranit, pluginSearch, pluginInstall, plugins, pluginToggle, pluginRemove, addFiles, browse, get, readProps, writeProps,
};
