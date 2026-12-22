'use strict';
// Verbindung zum Server-Panel auf granit-client.de/panel.html
// Der Launcher meldet seine Server beim Granit-Backend an und fuehrt Anfragen aus dem Panel aus.
// Das Backend prueft vorher die Rechte (Besitzer/Admin/Verwalter/Operator/Zuschauer).
// Hier wird zusaetzlich jeder Pfad auf den Server-Ordner begrenzt.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { spawn } = require('child_process');
const P = require('./paths');
// Electron 33 (Node 20) hat kein eingebautes WebSocket im Hauptprozess
const WebSocket = globalThis.WebSocket || require('ws');
const servers = require('./servers');

const CHUNK = 1024 * 1024;        // 1 MB pro Stueck beim Herunterladen
const MAX_EDIT = 2 * 1024 * 1024; // Texteditor: bis 2 MB
let hooks = { token: async () => null, backend: '', log() {} };
let ws = null, closed = true, retry = 3000, timer = null, lastList = '';
const busy = new Map(); // server-id -> Text (z. B. "Backup läuft")

function wsBase() { return hooks.backend.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:'); }
function sendMsg(m) { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); } catch { /* egal */ } }

async function serverList() {
  const list = await servers.list();
  return list.filter((s) => s.panel !== false && s.exists).map((s) => ({
    id: s.id, name: s.name, version: s.version || '', ram: s.ram || 4, port: s.port || 0,
    status: { ...s.status, busy: busy.get(s.id) || '' },
  }));
}
async function pushList(force) {
  if (!ws || ws.readyState !== 1) return;
  const list = await serverList().catch(() => null);
  if (!list) return;
  const j = JSON.stringify(list);
  if (!force && j === lastList) return;
  lastList = j;
  sendMsg({ type: 'servers', servers: list, full: true });
}

function start(h) {
  hooks = { ...hooks, ...h };
  if (!closed) return;
  closed = false;
  connect();
  timer = setInterval(() => pushList(false), 15000);
  timer.unref && timer.unref();
}
function stop() {
  closed = true;
  clearInterval(timer);
  try { ws && ws.close(); } catch { /* egal */ }
  ws = null;
}
async function connect(fresh) {
  if (closed) return;
  let tok = null;
  try { tok = await hooks.token(!!fresh); } catch { /* spaeter */ }
  if (!tok) { setTimeout(() => connect(true), 30000); return; }
  if (closed) return;
  const sock = new WebSocket(`${wsBase()}/api/panel/agent?token=${encodeURIComponent(tok)}`);
  ws = sock;
  let gone = false, ok = false;
  sock.onopen = () => { ok = true; retry = 3000; lastList = ''; pushList(true); sendLogs(); };
  sock.onmessage = (ev) => {
    let m; try { m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString()); } catch { return; }
    if (m.type === 'req') handle(m);
  };
  const lost = () => {
    if (gone) return; gone = true;
    try { sock.close(); } catch { /* egal */ }
    if (ws === sock) ws = null;
    if (closed) return;
    setTimeout(() => connect(!ok), retry);
    retry = Math.min(retry * 2, 60000);
  };
  sock.onclose = lost;
  sock.onerror = lost;
}
async function sendLogs() {
  for (const s of await serverList().catch(() => [])) {
    const l = servers.logs(s.id);
    if (l.length) sendMsg({ type: 'logs', id: s.id, lines: l.slice(-400) });
  }
}

// Aufrufe aus servers.setHooks
function onLog(id, line) { sendMsg({ type: 'log', id, line }); }
function onState(id, st) { sendMsg({ type: 'state', id, status: { ...st, busy: busy.get(id) || '' } }); pushList(false); }
function setBusy(id, text) {
  if (text) busy.set(id, text); else busy.delete(id);
  sendMsg({ type: 'state', id, status: { ...servers.status(id), busy: text || '' } });
}

// ---------- Pfade sicher halten ----------
async function safePath(s, rel, mustExist = true) {
  const root = await fsp.realpath(s.dir);
  const clean = String(rel || '.').replace(/\\/g, '/');
  if (clean.includes('\0')) throw new Error('Ungültiger Pfad');
  const abs = path.resolve(root, '.' + path.sep + clean);
  if (abs !== root && !abs.startsWith(root + path.sep)) throw new Error('Pfad außerhalb des Servers');
  if (mustExist || fs.existsSync(abs)) {
    const real = await fsp.realpath(abs);
    if (real !== root && !real.startsWith(root + path.sep)) throw new Error('Pfad außerhalb des Servers');
  } else {
    const parent = await fsp.realpath(path.dirname(abs)).catch(() => null);
    if (!parent || (parent !== root && !parent.startsWith(root + path.sep))) throw new Error('Ordner existiert nicht');
  }
  return { abs, root, rel: path.relative(root, abs).replace(/\\/g, '/') || '.' };
}
const validName = (n) => typeof n === 'string' && n.length > 0 && n.length < 200 && !/[\\/:*?"<>|\0]/.test(n) && n !== '.' && n !== '..';

// ---------- Backups ----------
const backupDir = (id) => path.join(P.root(), 'server-backups', id);
const validBackup = (n) => /^[A-Za-z0-9 ._()-]{1,120}\.zip$/.test(n) && !n.includes('..');
async function listBackups(id) {
  const dir = backupDir(id);
  const files = await fsp.readdir(dir).catch(() => []);
  const out = [];
  for (const f of files) {
    if (!validBackup(f)) continue;
    const st = await fsp.stat(path.join(dir, f)).catch(() => null);
    if (st) out.push({ name: f, size: st.size, time: st.mtimeMs });
  }
  return out.sort((a, b) => b.time - a.time);
}
function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true });
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', reject);
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(err.trim().split('\n').pop() || 'Fehler ' + code))));
  });
}
async function zipFolder(dir, out) {
  if (process.platform === 'win32') {
    try { await run('tar.exe', ['-a', '-c', '-f', out, '--exclude', 'session.lock', '--exclude', './cache', '-C', dir, '.']); return; } catch (e) {
      if (fs.existsSync(out) && fs.statSync(out).size > 0) return; // nur Warnungen (z. B. gesperrte Datei)
    }
  }
  const AdmZip = require('adm-zip');
  const z = new AdmZip();
  await z.addLocalFolderPromise(dir, { filter: (f) => !/(^|[\\/])session\.lock$/.test(f) && !/^cache([\\/]|$)/.test(f) });
  await z.writeZipPromise(out);
}
async function unzipTo(file, dir) {
  if (process.platform === 'win32') { try { await run('tar.exe', ['-x', '-f', file, '-C', dir]); return; } catch { /* AdmZip probieren */ } }
  const AdmZip = require('adm-zip');
  const z = new AdmZip(file);
  const root = path.resolve(dir);
  for (const e of z.getEntries()) {
    const t = path.resolve(root, e.entryName);
    if (t !== root && !t.startsWith(root + path.sep)) throw new Error('Unsicheres Archiv');
  }
  z.extractAllTo(root, true);
}
async function createBackup(s, label) {
  const dir = backupDir(s.id);
  await fsp.mkdir(dir, { recursive: true });
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}-${String(d.getMinutes()).padStart(2, '0')}-${String(d.getSeconds()).padStart(2, '0')}`;
  const nice = String(label || '').replace(/[^A-Za-z0-9 _-]/g, '').trim().slice(0, 40);
  const name = `${stamp}${nice ? ' ' + nice : ''}.zip`;
  const out = path.join(dir, name);
  const live = servers.isRunning(s.id);
  if (live) {
    try { servers.command(s.id, 'save-off'); servers.command(s.id, 'save-all flush'); } catch { /* egal */ }
    await new Promise((r) => setTimeout(r, 4000));
  }
  try { await zipFolder(s.dir, out + '.tmp'); await fsp.rename(out + '.tmp', out); } finally {
    if (live && servers.isRunning(s.id)) try { servers.command(s.id, 'save-on'); } catch { /* egal */ }
    await fsp.rm(out + '.tmp', { force: true }).catch(() => {});
  }
  // Hoechstens 20 Backups behalten
  const all = await listBackups(s.id);
  for (const b of all.slice(20)) await fsp.rm(path.join(dir, b.name), { force: true });
  return name;
}

// ---------- Anfragen ----------
async function handle(m) {
  const reply = (ok, data) => sendMsg(ok ? { type: 'res', rid: m.rid, ok: true, data } : { type: 'res', rid: m.rid, ok: false, error: data });
  try {
    const s = await servers.get(String(m.id));
    if (s.panel === false) throw new Error('Das Web-Panel ist für diesen Server ausgeschaltet');
    const a = m.args || {};
    const out = await ops[m.op](s, a, m.by);
    reply(true, out === undefined ? { ok: true } : out);
  } catch (e) { reply(false, (e && e.message) || 'Fehler'); }
}
const notBusy = (s) => { if (busy.get(s.id)) throw new Error(busy.get(s.id) + ' – bitte kurz warten'); };
const ops = {
  async status(s) { return { status: servers.status(s.id), players: servers.players(s.id) }; },
  async players(s) { return { players: servers.players(s.id) }; },
  async console(s) { return { lines: servers.logs(s.id).slice(-400) }; },
  async start(s, a, by) { notBusy(s); hooks.log(`[Panel] ${by} startet ${s.name}`); await servers.start(s.id); },
  async stop(s) { servers.stop(s.id); },
  async kill(s) { servers.kill(s.id); },
  async restart(s) {
    notBusy(s);
    setBusy(s.id, 'Neustart');
    (async () => { try { await servers.stopAndWait(s.id); await servers.start(s.id); } catch (e) { onLog(s.id, '[Granit] Neustart fehlgeschlagen: ' + e.message); } finally { setBusy(s.id, ''); } })();
    return { started: true };
  },
  async command(s, a) {
    const c = String(a.cmd || '').slice(0, 500);
    if (/[\r\n]/.test(c)) throw new Error('Nur ein Befehl auf einmal');
    servers.command(s.id, c);
  },

  // Dateien
  async 'files.list'(s, a) {
    const { abs, rel } = await safePath(s, a.path || '.');
    const st = await fsp.stat(abs);
    if (!st.isDirectory()) throw new Error('Kein Ordner');
    const entries = await fsp.readdir(abs, { withFileTypes: true });
    const out = [];
    for (const e of entries.slice(0, 2000)) {
      const x = await fsp.lstat(path.join(abs, e.name)).catch(() => null);
      if (!x) continue;
      out.push({ name: e.name, dir: x.isDirectory(), size: x.isDirectory() ? 0 : x.size, mtime: x.mtimeMs, link: x.isSymbolicLink() });
    }
    out.sort((x, y) => (y.dir - x.dir) || x.name.localeCompare(y.name));
    return { path: rel, entries: out };
  },
  async 'files.read'(s, a) {
    const { abs, rel } = await safePath(s, a.path);
    const st = await fsp.stat(abs);
    if (st.isDirectory()) throw new Error('Das ist ein Ordner');
    if (st.size > MAX_EDIT) return { path: rel, size: st.size, tooBig: true };
    const buf = await fsp.readFile(abs);
    const text = buf.toString('utf8');
    const binary = buf.includes(0) || Buffer.from(text, 'utf8').length !== buf.length;
    return binary ? { path: rel, size: st.size, binary: true } : { path: rel, size: st.size, text };
  },
  async 'files.write'(s, a) {
    const { abs, rel } = await safePath(s, a.path, false);
    if (!validName(path.basename(abs))) throw new Error('Ungültiger Dateiname');
    if (typeof a.text === 'string') {
      if (a.text.length > MAX_EDIT) throw new Error('Zu groß');
      await fsp.writeFile(abs, a.text, 'utf8');
      return { path: rel };
    }
    // Hochladen in Stuecken: offset 0 beginnt eine neue Datei, final benennt um
    const tmp = abs + '.granit-upload';
    const buf = Buffer.from(String(a.data || ''), 'base64');
    if ((a.offset | 0) === 0) await fsp.writeFile(tmp, buf);
    else {
      const st = await fsp.stat(tmp).catch(() => null);
      if (!st || st.size !== Number(a.offset)) throw new Error('Upload unterbrochen – bitte neu starten');
      await fsp.appendFile(tmp, buf);
    }
    if (a.final) await fsp.rename(tmp, abs);
    return { path: rel, received: buf.length };
  },
  async 'files.mkdir'(s, a) {
    const { abs, rel } = await safePath(s, a.path, false);
    if (!validName(path.basename(abs))) throw new Error('Ungültiger Name');
    await fsp.mkdir(abs);
    return { path: rel };
  },
  async 'files.rename'(s, a) {
    const from = await safePath(s, a.from);
    if (from.abs === from.root) throw new Error('Nicht erlaubt');
    const to = await safePath(s, a.to, false);
    if (!validName(path.basename(to.abs))) throw new Error('Ungültiger Name');
    if (fs.existsSync(to.abs)) throw new Error('Gibt es schon');
    await fsp.rename(from.abs, to.abs);
    return { path: to.rel };
  },
  async 'files.delete'(s, a) {
    const list = Array.isArray(a.paths) ? a.paths.slice(0, 200) : [a.path];
    for (const r of list) {
      const { abs, root } = await safePath(s, r);
      if (abs === root) throw new Error('Den ganzen Server kannst du hier nicht löschen');
      await fsp.rm(abs, { recursive: true, force: true });
    }
    return { deleted: list.length };
  },
  async 'files.download'(s, a) {
    const { abs } = await safePath(s, a.path);
    return readChunk(abs, a.offset);
  },
  async 'files.unzip'(s, a) {
    const { abs } = await safePath(s, a.path);
    if (!/\.zip$/i.test(abs)) throw new Error('Nur .zip-Dateien');
    await unzipTo(abs, path.dirname(abs));
  },

  // Backups
  async 'backups.list'(s) { return { backups: await listBackups(s.id), busy: busy.get(s.id) || '' }; },
  async 'backups.create'(s, a, by) {
    notBusy(s);
    setBusy(s.id, 'Backup läuft');
    onLog(s.id, `[Granit] Backup wird erstellt (von ${by}) …`);
    createBackup(s, a.label).then((n) => onLog(s.id, `[Granit] Backup fertig: ${n}`))
      .catch((e) => onLog(s.id, '[Granit] Backup fehlgeschlagen: ' + e.message))
      .finally(() => setBusy(s.id, ''));
    return { started: true };
  },
  async 'backups.restore'(s, a, by) {
    notBusy(s);
    const name = String(a.name || '');
    if (!validBackup(name)) throw new Error('Unbekanntes Backup');
    const file = path.join(backupDir(s.id), name);
    if (!fs.existsSync(file)) throw new Error('Backup nicht gefunden');
    setBusy(s.id, 'Backup wird wiederhergestellt');
    (async () => {
      try {
        onLog(s.id, `[Granit] ${by} stellt das Backup ${name} wieder her – Server wird gestoppt …`);
        await servers.stopAndWait(s.id);
        await createBackup(s, 'vor Wiederherstellung');
        const root = await fsp.realpath(s.dir);
        for (const e of await fsp.readdir(root)) await fsp.rm(path.join(root, e), { recursive: true, force: true });
        await unzipTo(file, root);
        onLog(s.id, '[Granit] Backup wiederhergestellt. Du kannst den Server jetzt starten.');
      } catch (e) { onLog(s.id, '[Granit] Wiederherstellen fehlgeschlagen: ' + e.message); } finally { setBusy(s.id, ''); }
    })();
    return { started: true };
  },
  async 'backups.delete'(s, a) {
    const name = String(a.name || '');
    if (!validBackup(name)) throw new Error('Unbekanntes Backup');
    await fsp.rm(path.join(backupDir(s.id), name), { force: true });
  },
  async 'backups.download'(s, a) {
    const name = String(a.name || '');
    if (!validBackup(name)) throw new Error('Unbekanntes Backup');
    return readChunk(path.join(backupDir(s.id), name), a.offset);
  },

  // Einstellungen
  async 'settings.get'(s) {
    const v = await servers.settings(s.id);
    return { name: v.name, version: v.version, ram: v.ram, port: v.port, motd: v.motd, maxPlayers: v.maxPlayers, whitelist: v.whitelist, onlineMode: v.onlineMode, desc: v.desc, granit: v.granit, pcRam: v.pcRam };
  },
  async 'settings.save'(s, a) {
    const v = {};
    for (const k of ['name', 'motd', 'desc']) if (typeof a[k] === 'string') v[k] = a[k];
    for (const k of ['ram', 'port', 'maxPlayers']) if (a[k] != null) v[k] = Number(a[k]);
    for (const k of ['whitelist', 'granit']) if (typeof a[k] === 'boolean') v[k] = a[k];
    await servers.saveSettings(s.id, v);
    if (typeof a.granit === 'boolean') await servers.setGranit(s.id, a.granit);
    pushList(true);
  },

  // Software & Version
  async 'software.types'(s) {
    const T = servers.softwareTypes();
    return { current: { type: s.type || 'paper', version: s.version || '' }, types: Object.entries(T).map(([id, t]) => ({ id, name: t.name, desc: t.desc })) };
  },
  async 'software.versions'(s, a) { return { versions: await servers.softwareVersions(String(a.type || 'paper')) }; },
  async 'software.change'(s, a, by) {
    notBusy(s);
    if (servers.isRunning(s.id)) throw new Error('Stoppe den Server zuerst');
    setBusy(s.id, 'Software wird gewechselt');
    onLog(s.id, `[Granit] ${by} wechselt auf ${a.type} ${a.version} …`);
    let last = 0;
    servers.changeSoftware(s.id, { type: String(a.type), version: String(a.version) }, (t) => { if (Date.now() - last > 1200 || /Fertig/.test(t)) { last = Date.now(); onLog(s.id, '[Granit] ' + t); } })
      .then(() => { onLog(s.id, '[Granit] Software gewechselt – du kannst den Server jetzt starten.'); pushList(true); })
      .catch((e) => onLog(s.id, '[Granit] Wechsel fehlgeschlagen: ' + e.message))
      .finally(() => setBusy(s.id, ''));
    return { started: true };
  },

  // Plugins
  async 'plugins.list'(s) { return { plugins: await servers.plugins(s.id) }; },
  async 'plugins.toggle'(s, a) { await servers.pluginToggle(s.id, String(a.file || ''), !!a.enabled); },
  async 'plugins.remove'(s, a) { await servers.pluginRemove(s.id, String(a.file || '')); },
};
async function readChunk(abs, offset) {
  const st = await fsp.stat(abs);
  if (st.isDirectory()) throw new Error('Ordner kannst du nicht herunterladen – mach vorher ein Backup');
  const off = Math.max(0, Number(offset) || 0);
  const fh = await fsp.open(abs, 'r');
  try {
    const len = Math.min(CHUNK, Math.max(0, st.size - off));
    const buf = Buffer.alloc(len);
    await fh.read(buf, 0, len, off);
    return { size: st.size, offset: off, data: buf.toString('base64'), done: off + len >= st.size };
  } finally { await fh.close(); }
}

module.exports = { start, stop, onLog, onState, pushList, ops, listBackups, createBackup };
