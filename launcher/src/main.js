'use strict';

const { app, BrowserWindow, ipcMain, shell, safeStorage, nativeImage, clipboard, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const P = require('./core/paths');
const profiles = require('./core/profiles');
const versions = require('./core/versions');
const modrinth = require('./core/modrinth');
const curseforge = require('./core/curseforge');
const modpacks = require('./core/modpacks');
const content = require('./core/content');
const game = require('./core/game');
const official = require('./core/official');
const auth = require('./core/auth');
const { getJson, postJson } = require('./core/http');
const serverping = require('./core/serverping');
const serversdat = require('./core/serversdat');
const updater = require('./core/updater');
const servers = require('./core/servers');
const panelAgent = require('./core/panel-agent');
const discordMod = require('./core/discord-mod');
const profileImport = require('./core/profile-import');
// Einstellungen bleiben nach der Umbenennung (Novara -> Granit) im alten Ordner erhalten
app.setPath('userData', path.join(app.getPath('appData'), 'Novara Launcher'));
const { DiscordRpc } = require('./core/discordrpc');
const crypto = require('crypto');

// Discord-App „Granit Client“ (Rich Presence + Discord-Anmeldung)
const DISCORD_CLIENT_ID = '1580684416861347973';
const DISCORD_REDIRECT = 'http://localhost:53134/discord';
const rpc = new DiscordRpc(/^\d+$/.test(DISCORD_CLIENT_ID) ? DISCORD_CLIENT_ID : '');
const launcherStart = Date.now();
const WEBSITE_URL = 'https://granit-client.de';
// Eigenes Status-Bild nur fuer flutlups Konten (StarCometX2, Therealflutlup), alle anderen sehen das Granit-Logo
const STATUS_LOGO = 'https://granit-client.de/img/granit-status.png';
const STATUS_LOGO_OWNERS = new Set(['ee5b0c1e121e465c8f3d63d20fe99e1d', '3abaeecff31f44eea90b9f99faaefa4c']);
function statusLogo() {
  try { const a = loadAccount(); const id = a && !a.local && a.mc && String(a.mc.uuid || '').replace(/-/g, '').toLowerCase(); return id && STATUS_LOGO_OWNERS.has(id) ? STATUS_LOGO : 'logo'; } catch { return 'logo'; }
}
const RELEASES_URL = 'https://github.com/Therealflutlup/novara-client/releases/latest';

// Adresse des Granit-Dienstes – bewusst nicht in der Oberflaeche sichtbar
const BACKEND = process.env.NOVARA_BACKEND || 'https://dcl.tailafcfe1.ts.net:8443';
curseforge.setBackend(BACKEND);

let win;
let running = null;      // laufender Spielprozess
let backendToken = null; // Anmeldung am Granit-Dienst (ueber das Microsoft-Konto)
let loginCancelled = false;

// ---------------- Einstellungen ----------------
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
const DEFAULTS = {
  accent: '#e8833a', accent2: '#f5b041', background: 'shot', themeV2: true, themeV3: true, bgImage: '',
  clientId: 'a624eeb9-2575-413e-bf28-4fbd87d9c751', startMode: 'auto', afterLaunch: 'minimize',
  width: 0, height: 0, fullscreen: false, defaultRam: 4, showSnapshots: false, skinName: '', autoUpdate: true, adminKey: '', discordRpc: true, discord: null,
  servers: [
    { name: 'Xyronix', address: 'play.xyronix.de' },
    { name: 'GommeHD', address: 'gommehd.net' },
    { name: 'HugoSMP', address: 'hugosmp.net' },
    { name: 'OPSUCHT', address: 'opsucht.net' },
    { name: 'DaniSMP', address: 'danismp.de' },
  ],
};
function loadSettings() {
  let s;
  try { s = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch { s = { ...DEFAULTS }; }
  s.clientId = DEFAULTS.clientId; // Microsoft-Login laeuft immer ueber die feste Granit-Azure-App
  if (!s.themeV3) { if (!s.accent || s.accent === '#3ddc84') s.accent = DEFAULTS.accent; s.background = 'shot'; s.themeV3 = true; } // Granit: Kupfer statt Gruen
  if (!s.themeV2) { s.accent = DEFAULTS.accent; s.accent2 = DEFAULTS.accent2; s.background = 'auto'; s.themeV2 = true; } // neues Design
  return s;
}
function saveSettings(s) {
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  const clean = { ...DEFAULTS, ...s };
  delete clean.backendUrl;
  fs.writeFileSync(settingsFile(), JSON.stringify(clean, null, 2));
}

// ---------------- Konten (verschluesselt gespeichert, mehrere moeglich) ----------------
function loadStore() {
  try {
    const raw = fs.readFileSync(P.accountFile());
    const json = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString('utf8');
    const d = JSON.parse(json);
    if (d && Array.isArray(d.accounts)) return d;
    if (d && d.mc) return { accounts: [d], active: d.mc.uuid }; // altes Format: ein Konto
  } catch { /* noch keins */ }
  return { accounts: [], active: null };
}
function saveStore(d) {
  fs.mkdirSync(path.dirname(P.accountFile()), { recursive: true });
  if (!d.accounts.length) { fs.rmSync(P.accountFile(), { force: true }); return; }
  const json = JSON.stringify(d);
  fs.writeFileSync(P.accountFile(), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(json) : Buffer.from(json));
}
/** Aktives Konto (oder null). */
function loadAccount() {
  const d = loadStore();
  return d.accounts.find((a) => a.mc && a.mc.uuid === d.active) || d.accounts[0] || null;
}
/** Konto speichern und aktiv setzen; null = aktives Konto entfernen. */
function saveAccount(a) {
  setTimeout(restartPanel, 1500);
  setTimeout(() => { launcherPresence().catch(() => {}); }, 1600);
  const d = loadStore();
  if (!a) {
    d.accounts = d.accounts.filter((x) => !(x.mc && x.mc.uuid === d.active));
    d.active = d.accounts[0] ? d.accounts[0].mc.uuid : null;
  } else {
    d.accounts = d.accounts.filter((x) => !(x.mc && x.mc.uuid === a.mc.uuid));
    d.accounts.push(a);
    d.active = a.mc.uuid;
  }
  saveStore(d);
}
function listAccounts() {
  const d = loadStore();
  return d.accounts.filter((a) => a.mc).map((a) => ({ uuid: a.mc.uuid, name: a.mc.name, active: a.mc.uuid === d.active, local: !!a.local }));
}
function selectAccount(uuid) {
  const d = loadStore();
  if (!d.accounts.some((a) => a.mc && a.mc.uuid === uuid)) throw new Error('Konto nicht gefunden');
  d.active = uuid;
  saveStore(d);
  backendToken = null;
}

/** Gueltiges Minecraft-Token holen (erneuert es bei Bedarf). */
async function getAccount() {
  const a = loadAccount();
  if (!a || a.local) return null; // lokale Granit-Konten haben kein Minecraft
  if (a.mc && a.mc.expiresAt > Date.now()) return a.mc;
  const s = loadSettings();
  const ms = await auth.refresh(s.clientId, a.msRefresh);
  const mc = await auth.toMinecraft(ms.access_token);
  saveAccount({ msRefresh: ms.refresh_token || a.msRefresh, mc });
  return mc;
}

function send(channel, data) { if (win && !win.isDestroyed()) win.webContents.send(channel, data); }
function progress(text, fraction) { send('progress', { text, percent: fraction == null ? null : Math.round(fraction * 100) }); }

// Weihnachtszeit (1. Dezember bis 6. Januar): Logo mit Mütze und Schnee
const XMAS = (() => { const d = new Date(); return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6); })();
const ICON_FILE = XMAS && fs.existsSync(path.join(__dirname, 'icon-xmas.png')) ? 'icon-xmas.png' : 'icon.png';
function iconDataUrl() {
  try { return 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, ICON_FILE)).toString('base64'); } catch { return null; }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 720, minWidth: 960, minHeight: 600, frame: false, backgroundColor: '#0b0b10',
    icon: path.join(__dirname, 'icon.png'), // Windows-Symbol bleibt immer das normale Logo
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

// ---------------- IPC ----------------
const handle = (name, fn) => ipcMain.handle(name, async (_e, ...args) => fn(...args));

handle('app:init', async () => {
  const acc = loadAccount();
  return {
    settings: loadSettings(),
    profiles: await profiles.list(),
    account: acc && acc.mc ? { name: acc.mc.name, uuid: acc.mc.uuid, local: !!acc.local } : null,
    version: app.getVersion(),
    novaraVersion: profiles.NOVARA_VERSION,
    novaraVersions: profiles.NOVARA_VERSIONS,
    running: !!running,
  };
});

handle('settings:save', (s) => { saveSettings(s); return loadSettings(); });

handle('profiles:list', () => profiles.list());
handle('profiles:save', (p) => profiles.upsert(p));
handle('profiles:delete', (id) => profiles.remove(id));
handle('profiles:duplicate', (id) => profiles.duplicate(id));
handle('profiles:select', (id) => profiles.select(id));
handle('profiles:folder', (id, sub) => {
  const dir = path.join(P.instance(id), sub || '');
  fs.mkdirSync(dir, { recursive: true });
  shell.openPath(dir);
});

handle('versions:list', (snap) => versions.listVersions(!!snap));

handle('modrinth:search', (params) => (params && params.source === 'curseforge' ? curseforge.search(params) : modrinth.search(params)));
handle('curseforge:install', async (profileId, projectId, type) => {
  curseforge.setBackend(BACKEND);
  const profile = await profiles.get(profileId);
  const added = await curseforge.install(profile, P.instance(profileId), projectId, type);
  return profiles.update(profileId, (p) => {
    p.mods = p.mods || [];
    for (const m of added) {
      const i = p.mods.findIndex((x) => x.projectId === m.projectId);
      if (i >= 0) p.mods[i] = m; else p.mods.push(m);
    }
    // Erstes Shaderpack: Iris einschalten und das Pack gleich auswaehlen
    const sh = added.find((m) => m.type === 'shader');
    if (sh && p.loader === 'fabric' && (!p.shaderPack || !p.mods.some((m) => m.filename === p.shaderPack))) { p.shaders = true; p.shaderPack = sh.filename; }
  });
});
// Profile aus anderen Launchern uebernehmen
let importSrc = new Map(); // key -> erkannte Quelle (Pfade kommen nie vom Renderer)
handle('profiles:importDetect', async () => {
  const list = await profileImport.detect();
  importSrc = new Map(list.map((x) => [x.key, x]));
  return list.map(({ gameDir, ...x }) => ({ ...x, where: gameDir }));
});
handle('profiles:importFolder', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Minecraft-Ordner oder Instanz wählen', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  const x = profileImport.inspectFolder(r.filePaths[0]);
  x.key = 'dir-' + crypto.randomBytes(4).toString('hex');
  importSrc.set(x.key, x);
  const { gameDir, ...rest } = x;
  return { ...rest, where: gameDir };
});
handle('profiles:importSize', async (key) => {
  const x = importSrc.get(key);
  return x ? profileImport.sizeOf(path.join(x.gameDir, 'saves')) : 0;
});
handle('profiles:import', async (key, opts) => {
  const x = importSrc.get(key);
  if (!x) throw new Error('Quelle nicht mehr gefunden – bitte neu suchen');
  const r = await profileImport.importProfile(x, opts || {}, (text) => send('import:progress', text));
  await profiles.select(r.profileId);
  send('import:progress', null);
  return r;
});
// Modpack-Datei vom Rechner (.zip von CurseForge, .mrpack von Modrinth)
handle('modpacks:installFile', async (file) => {
  if (packBusy) throw new Error('Es wird schon ein Modpack installiert');
  if (!file) {
    const r = await dialog.showOpenDialog(win, { title: 'Modpack-Datei öffnen', properties: ['openFile'], filters: [{ name: 'Modpacks', extensions: ['zip', 'mrpack'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    file = r.filePaths[0];
  }
  if (!/\.(zip|mrpack)$/i.test(file) || !fs.existsSync(file)) throw new Error('Bitte eine .zip (CurseForge) oder .mrpack (Modrinth) wählen');
  packBusy = true;
  curseforge.setBackend(BACKEND);
  try {
    const r = await modpacks.installFile(file, (text, p) => send('pack:progress', { text, p }));
    await profiles.select(r.profileId);
    return r;
  } finally {
    packBusy = false;
    send('pack:progress', null);
  }
});
// Modpacks (Modrinth + CurseForge) -> neues Profil
handle('modpacks:search', (params) => { curseforge.setBackend(BACKEND); return modpacks.search(params || {}); });
let packBusy = false;
handle('modpacks:install', async (source, id) => {
  if (packBusy) throw new Error('Es wird schon ein Modpack installiert');
  packBusy = true;
  curseforge.setBackend(BACKEND);
  try {
    const r = await modpacks.install(source, id, (text, p) => send('pack:progress', { text, p }));
    await profiles.select(r.profileId);
    return r;
  } finally {
    packBusy = false;
    send('pack:progress', null);
  }
});
handle('modrinth:install', async (profileId, projectId, type) => {
  const profile = await profiles.get(profileId);
  const added = await modrinth.install(profile, P.instance(profileId), projectId, type);
  return profiles.update(profileId, (p) => {
    p.mods = p.mods || [];
    for (const m of added) {
      const i = p.mods.findIndex((x) => x.projectId === m.projectId);
      if (i >= 0) p.mods[i] = m; else p.mods.push(m);
    }
  });
});
handle('shaders:set', async (profileId, opts = {}) => profiles.update(profileId, (p) => {
  if (p.loader !== 'fabric') throw new Error('Shader brauchen ein Fabric-Profil.');
  if ('enabled' in opts) p.shaders = !!opts.enabled;
  if ('pack' in opts) {
    const pack = opts.pack ? String(opts.pack) : null;
    if (pack && !(p.mods || []).some((m) => m.type === 'shader' && m.filename === pack)) throw new Error('Shader ist nicht installiert.');
    p.shaderPack = pack;
    if (pack) p.shaders = true;
  }
}));
handle('mods:toggle', async (profileId, projectId, enabled) => profiles.update(profileId, async (p) => {
  const m = (p.mods || []).find((x) => x.projectId === projectId);
  if (!m) return;
  await modrinth.setEnabled(P.instance(profileId), m, enabled);
  m.enabled = enabled;
}));
handle('mods:remove', async (profileId, projectId) => profiles.update(profileId, async (p) => {
  const m = (p.mods || []).find((x) => x.projectId === projectId);
  if (m) await modrinth.removeFile(P.instance(profileId), m);
  if (m && m.filename === p.shaderPack) p.shaderPack = null;
  p.mods = (p.mods || []).filter((x) => x.projectId !== projectId);
}));

// ---- Anmeldung ----
handle('auth:login', async () => {
  const s = loadSettings();
  const req = auth.createAuthRequest(s.clientId);
  const loginWin = new BrowserWindow({
    width: 520, height: 680, parent: win, modal: false, autoHideMenuBar: true, title: 'Mit Microsoft anmelden',
    backgroundColor: '#ffffff', webPreferences: { partition: 'msauth', contextIsolation: true, nodeIntegration: false },
  });
  let finished = false;
  const finish = async (result) => {
    if (finished) return;
    finished = true;
    if (!loginWin.isDestroyed()) loginWin.close();
    if (result.error) { send('auth:error', { message: 'Anmeldung fehlgeschlagen: ' + result.error }); return; }
    try {
      const ms = await auth.exchangeCode(s.clientId, result.code, req.verifier);
      const mc = await auth.toMinecraft(ms.access_token);
      saveAccount({ msRefresh: ms.refresh_token, mc });
      backendToken = null;
      send('auth:done', { name: mc.name, uuid: mc.uuid });
    } catch (e) {
      send('auth:error', { message: e.message, notApproved: e instanceof auth.NotApprovedError });
    }
  };
  const check = (url) => {
    const r = auth.parseRedirect(url, req.state);
    if (r) finish(r);
  };
  loginWin.webContents.on('will-redirect', (_e, url) => check(url));
  loginWin.webContents.on('will-navigate', (_e, url) => check(url));
  loginWin.webContents.on('did-navigate', (_e, url) => check(url));
  loginWin.on('closed', () => { if (!finished) { finished = true; send('auth:error', { message: 'Anmeldung abgebrochen', cancelled: true }); } });
  loginWin.loadURL(req.url);
  return { window: true };
});
handle('auth:cancel', () => { loginCancelled = true; });
// Lokales Granit-Konto (nur Launcher, kein Minecraft)
handle('auth:local', async (mode, name, password) => {
  if (!['register', 'login'].includes(mode)) throw new Error('Unbekannt');
  let r;
  // Lokale Konten anlegen darf nur das Team – aktuellen (Team-)Token mitschicken
  const hdr = {};
  if (mode === 'register') { const t = await granitToken().catch(() => null); if (t) hdr.Authorization = `Bearer ${t}`; }
  try { r = await postJson(`${BACKEND}/api/local/${mode}`, { name: String(name || ''), password: String(password || '') }, hdr); }
  catch (e) { let msg = e.message; try { msg = JSON.parse(e.body).error || msg; } catch { /* egal */ } throw new Error(msg); }
  if (!r || !r.token) throw new Error((r && r.error) || 'Anmeldung fehlgeschlagen');
  saveAccount({ local: true, granitToken: r.token, mc: { name: r.name, uuid: r.uuid, local: true } });
  backendToken = r.token;
  return { name: r.name, uuid: r.uuid, local: true };
});
handle('auth:logout', () => { saveAccount(null); backendToken = null; setTimeout(restartPanel, 1500); const a = loadAccount(); return a && a.mc ? { name: a.mc.name, uuid: a.mc.uuid, local: !!a.local } : null; });
handle('accounts:list', () => listAccounts());
handle('accounts:select', (uuid) => { selectAccount(uuid); setTimeout(restartPanel, 1500); setTimeout(() => { launcherPresence().catch(() => {}); }, 1600); const a = loadAccount(); return { name: a.mc.name, uuid: a.mc.uuid, local: !!a.local }; });

// ---- Spielen ----
let lastPlay = null; // { profileId, server } fuer den Neustart beim Konto-Wechsel
handle('game:play', (profileId, server) => playProfile(profileId, server));
async function playProfile(profileId, server) {
  if (running) throw new Error('Minecraft läuft bereits');
  const cur = loadAccount();
  if (cur && cur.local) throw new Error('Mit einem lokalen Granit-Konto kannst du kein Minecraft spielen. Dafür brauchst du ein Microsoft-Konto mit gekauftem Minecraft – Chat, Freunde, Shop und Lobby gehen aber.');
  lastPlay = { profileId, server };
  const s = loadSettings();
  const profile = await profiles.get(profileId);
  if (!profile) throw new Error('Profil nicht gefunden');

  let account = null;
  let note = null;
  if (s.startMode !== 'official') {
    try {
      account = await getAccount();
    } catch (e) {
      note = e instanceof auth.NotApprovedError ? e.message : `Anmeldung fehlgeschlagen: ${e.message}`;
    }
    if (!account && s.startMode === 'own') throw new Error(note || 'Bitte zuerst unter Einstellungen → Konto anmelden');
  }

  progress('Mods werden vorbereitet …', 0.01);
  const problems = await content.ensure(profile, BACKEND, (t) => progress(t, null), {
    exclusiveHeaders: async () => ({ Authorization: `Bearer ${await granitToken()}` }),
  });
  await profiles.update(profileId, (p) => { p.lastPlayed = new Date().toISOString(); });

  if (!account) {
    if (server) serversdat.addServer(P.instance(profile.id), server.name || server.address, server.address);
    await official.prepare(profile, iconDataUrl());
    official.start();
    progress('Fertig – im Minecraft Launcher das Profil „Granit – ' + profile.name + '“ wählen.', 1);
    if (server) note = (note ? note + ' ' : '') + `${server.name || server.address} steht ganz oben in deiner Mehrspieler-Liste.`;
    return { mode: 'official', problems, note };
  }

  const prep = await game.prepare(profile, progress);
  progress('Minecraft startet …', 1);
  const child = await game.launch(prep, profile, account, { width: s.width, height: s.height, fullscreen: s.fullscreen, server: server && server.address });
  running = child;
  const startedAt = Date.now();
  gamePresence(profile, server);
  send('game:state', { running: true, profileId });
  if (s.afterLaunch === 'minimize' && win) win.minimize();
  if (s.afterLaunch === 'close') setTimeout(() => app.quit(), 4000);
  child.on('close', async (code) => {
    running = null;
    const secs = Math.round((Date.now() - startedAt) / 1000);
    await profiles.update(profileId, (p) => { p.playTime = (p.playTime || 0) + secs; p.launches = (p.launches || 0) + 1; }).catch(() => {});
    send('game:state', { running: false, code, profileId });
    // Absturz? (nicht, wenn der Spieler selbst auf Stopp gedrueckt hat)
    if (code && code !== 0 && !stopRequested) {
      try {
        const c = require('./core/crash').analyze(P.instance(profileId), startedAt);
        if (c) { lastCrash = c; send('game:crash', { title: c.title, hint: c.hint, mods: c.mods, details: c.details, hasCrash: !!c.crash }); }
      } catch { /* egal */ }
    }
    stopRequested = false;
    launcherPresence();
    if (win && s.afterLaunch === 'minimize') win.restore();
  });
  return { mode: 'own', problems };
}
let stopRequested = false, lastCrash = null;
handle('game:stop', () => { if (running) { stopRequested = true; running.kill(); } });
handle('game:crashOpen', (what) => {
  if (!lastCrash) return false;
  const f = what === 'crash' && lastCrash.crash ? lastCrash.crash : lastCrash.log;
  if (what === 'folder') shell.showItemInFolder(f); else shell.openPath(f);
  return true;
});

// ---- Granit-Dienst (Neuigkeiten, Cosmetics) ----
async function backendLogin() {
  if (backendToken) return backendToken;
  const la = loadAccount();
  if (la && la.local) { backendToken = la.granitToken; return backendToken; }
  const mc = await getAccount();
  if (!mc) throw new Error('Für Cosmetics im Launcher bitte zuerst anmelden – oder im Spiel: Rechte Shift → Cosmetics');
  const ch = await getJson(`${BACKEND}/api/challenge`);
  await auth.joinServer(mc.accessToken, mc.uuid, ch.serverId);
  const res = await postJson(`${BACKEND}/api/login`, { username: mc.name, serverId: ch.serverId });
  backendToken = res.token;
  return backendToken;
}

// Granit-Sitzung: eigenes Microsoft-Konto oder die Sitzung, die das Spiel hinterlegt hat
function gameSession() {
  try {
    const d = JSON.parse(fs.readFileSync(path.join(P.root(), 'granit-session.json'), 'utf8'));
    if (!d.token || (d.backend && d.backend.replace(/\/+$/, '') !== BACKEND.replace(/\/+$/, ''))) return null;
    return d;
  } catch { return null; }
}
async function granitToken() {
  const own = await backendLogin().catch(() => null);
  if (own) return own;
  const g = gameSession();
  if (g) return g.token;
  throw new Error('Starte einmal das Spiel mit Granit (oder melde dich im Launcher an), dann erscheint hier dein Konto.');
}
const GRANIT_PATHS = /^\/api\/(me|me\/icon|me\/custom|me\/creator|creator\/[A-Za-z0-9_-]{1,20}|shop|shop\/(buy|daily|lootbox)|me\/season\/seen|daily\/claim|friends|friends\/(add|accept|decline|remove|cancel)|cosmetics|exclusive-mods|me\/capes|me\/capes\/u-[a-z0-9]+|leaderboard|me\/discord|advent|advent\/open|me\/address|me\/address\/public|partners|me\/address\/domain|me\/address\/domain\/check|plushes|plushes\/buy|plushes\/set|belt\/buy|belt\/set|donate|extensions|party|party\/(create|invite|accept|decline|leave|kick|promote|emote|chat|go)|models|models\/mine|models\/[0-9a-f]{12}|tickets|tickets\?all=1|tickets\/t\d{4,}(\/(message|close|reopen|delete))?|app\/(code|devices)|chat\/(conversations|send|poll\?since=\d+|history\?with=(global|[0-9a-f-]{36})))$/;
handle('granit:call', async (method, p, body) => {
  if (!GRANIT_PATHS.test(p)) throw new Error('Nicht erlaubt: ' + p);
  const token = await granitToken();
  const opts = { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } };
  if (method !== 'GET') opts.body = JSON.stringify(body || {});
  const r = await fetch(BACKEND + p, opts);
  const txt = await r.text();
  let json = {};
  try { json = JSON.parse(txt); } catch { /* leer */ }
  if (r.status === 401) { backendToken = null; throw new Error('Granit-Sitzung abgelaufen – starte das Spiel einmal neu.'); }
  if (!r.ok) throw new Error(json.error || `Fehler ${r.status}`);
  return json;
});

// Handy-App: QR-Code fuer die Anmeldung (nur fuer die eigene App-Adresse)
handle('app:qr', async (code) => {
  const c = String(code || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 9);
  const url = `${BACKEND}/app/#code=${c}`;
  const qr = require('qrcode-generator')(0, 'M');
  qr.addData(url);
  qr.make();
  return { url, base: `${BACKEND}/app`, svg: qr.createSvgTag({ cellSize: 5, margin: 3, scalable: true }) };
});

// Fotos/Clips aus dem Spiel fuer den Chat laden (Format GRM1: Magic, u16 Bilder, u16 fps, je Bild u32 Laenge + JPEG)
const mediaCache = new Map();
handle('chat:media', async (id) => {
  if (!/^[0-9a-f]{32}$/.test(String(id))) throw new Error('Ungültig');
  if (mediaCache.has(id)) return mediaCache.get(id);
  const r = await fetch(`${BACKEND}/api/chat/media/${id}`, { headers: { Authorization: `Bearer ${await granitToken()}` } });
  if (!r.ok) throw new Error('Nicht verfügbar');
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length < 8 || b.toString('latin1', 0, 4) !== 'GRM1') throw new Error('Ungültig');
  const n = b.readUInt16BE(4), fps = b.readUInt16BE(6);
  const frames = [];
  let o = 8;
  for (let k = 0; k < n && k < 80; k++) {
    if (o + 4 > b.length) break;
    const len = b.readUInt32BE(o); o += 4;
    if (len <= 0 || o + len > b.length) break;
    const f = b.subarray(o, o + len); o += len;
    if (f[0] !== 0xFF || f[1] !== 0xD8) continue; // nur JPEG
    frames.push('data:image/jpeg;base64,' + f.toString('base64'));
  }
  const out = { fps: n > 1 ? fps : 0, frames };
  mediaCache.set(id, out);
  if (mediaCache.size > 30) mediaCache.delete(mediaCache.keys().next().value);
  return out;
});

// Launcher offen = online (fuer Freunde und die Online-Zahl). Laeuft das Spiel, meldet es sich selbst.
async function launcherBeat() {
  if (running) return;
  const token = await granitToken().catch(() => null);
  if (!token) return;
  try {
    await fetch(BACKEND + '/api/heartbeat', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: '{"launcher":true}' });
  } catch { /* offline – egal */ }
}
app.whenReady().then(() => { setTimeout(launcherBeat, 4000); setInterval(launcherBeat, 60 * 1000); });

handle('backend:overview', async () => {
  const acc = loadAccount();
  const who = acc && acc.mc ? `?uuid=${acc.mc.uuid}` : '';
  const [news, catalog] = await Promise.all([
    getJson(`${BACKEND}/api/news`).catch(() => null),
    getJson(`${BACKEND}/api/catalog${who}`).catch(() => null),
  ]);
  return { online: !!news, news: news ? news.news : [], players: news ? news.online : 0, catalog, capeBase: `${BACKEND}/capes/` };
});

handle('cosmetics:own', async () => {
  const token = await granitToken().catch(() => null);
  if (!token) return null;
  const me = await fetch(`${BACKEND}/api/me`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!me) return null;
  const c = await getJson(`${BACKEND}/api/cosmetics/${me.uuid}`).catch(() => ({}));
  return c;
});

handle('cosmetics:select', async (slot, id) => {
  const token = await granitToken();
  return postJson(`${BACKEND}/api/cosmetics`, { [slot]: id || '' }, { Authorization: `Bearer ${token}` });
});

// Cape-Bild fuer die 3D-Vorschau (als data-URL, damit keine CORS-/CSP-Probleme entstehen)
const capeCache = new Map();
handle('cosmetics:cape', async (id) => {
  if (!/^[a-z0-9_-]{1,40}$/i.test(String(id || ''))) return null;
  if (!capeCache.has(id)) capeCache.set(id, await fetchDataUrl(`${BACKEND}/capes/${id}.png`).catch(() => null));
  return capeCache.get(id);
});

// Haustier-Texturen fuer die 3D-Vorschau: aus der installierten Minecraft-Jar des Spielers lesen
// (werden nicht mitgeliefert). Gesucht wird in den Launcher-Versionen und im offiziellen .minecraft.
const PET_TEX = (() => { try { return require('./pet-textures.json'); } catch { return {}; } })();
let petJars = null;
const petTexCache = new Map();
function findPetJars() {
  if (petJars) return petJars;
  const AdmZip = require('adm-zip');
  const out = [];
  for (const dir of [P.versions(), path.join(P.officialMinecraftDir(), 'versions')]) {
    let ids = [];
    try { ids = fs.readdirSync(dir); } catch { continue; }
    for (const id of ids) {
      const jar = path.join(dir, id, id + '.jar');
      try { if (fs.statSync(jar).size > 1e6) out.push({ jar, mtime: fs.statSync(jar).mtimeMs }); } catch {}
    }
  }
  out.sort((a, b) => b.mtime - a.mtime);
  petJars = [];
  for (const o of out) { try { petJars.push(new AdmZip(o.jar)); } catch {} }
  return petJars;
}
handle('cosmetics:petTexture', async (id) => {
  const rel = PET_TEX[String(id || '')];
  if (!rel) return null;
  if (petTexCache.has(id)) return petTexCache.get(id);
  let url = null;
  for (const zip of findPetJars()) {
    const e = zip.getEntry(`assets/minecraft/textures/entity/${rel}.png`);
    if (e) { url = 'data:image/png;base64,' + e.getData().toString('base64'); break; }
  }
  if (url) petTexCache.set(id, url); else petJars = null; // spaeter erneut suchen (z. B. nach Installation)
  return url;
});

// ---- Quick Join ----
handle('servers:ping', async (list) => Promise.all((list || []).map((sv) => serverping.ping(sv.address).catch(() => ({ online: false })))));

// ---- Skin ----
async function fetchDataUrl(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  return 'data:image/png;base64,' + buf.toString('base64');
}

async function skinOf(uuid) {
  const prof = await getJson(`https://sessionserver.mojang.com/session/minecraft/profile/${uuid.replace(/-/g, '')}`);
  const prop = (prof.properties || []).find((p) => p.name === 'textures');
  const tex = prop ? JSON.parse(Buffer.from(prop.value, 'base64').toString('utf8')).textures : {};
  const skin = tex.SKIN ? await fetchDataUrl(tex.SKIN.url.replace('http://', 'https://')) : null;
  return { name: prof.name, skin, slim: !!(tex.SKIN && tex.SKIN.metadata && tex.SKIN.metadata.model === 'slim') };
}

// Skins anderer Spieler (Party-Lobby), 10 Minuten zwischengespeichert
const skinCache = new Map();
handle('skin:of', async (uuid) => {
  const id = String(uuid || '').replace(/-/g, '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(id)) return null;
  const c = skinCache.get(id);
  if (c && Date.now() - c.at < 10 * 60 * 1000) return c.v;
  const v = await skinOf(id).catch(() => null);
  skinCache.set(id, { v, at: Date.now() });
  return v;
});

// Party: Welt des Leiters beim naechsten Start automatisch betreten (liest die Mod im Hauptmenue)
handle('party:joinFile', async (profileId, host, name) => {
  if (!/^[0-9a-f-]{32,36}$/i.test(String(host || ''))) throw new Error('Ungültiger Gastgeber');
  const dir = P.instance(String(profileId));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'granit-join.txt'), `world\n${host}\n${String(name || '').replace(/[\r\n]/g, ' ').slice(0, 40)}\n`);
  return true;
});

handle('skin:get', async () => {
  const s = loadSettings();
  const acc = loadAccount();
  let uuid = acc && acc.mc ? acc.mc.uuid : null;
  let name = acc && acc.mc ? acc.mc.name : s.skinName || '';
  const result = { name: name || 'Spieler', skin: null, slim: false, cape: null, cosmetics: null };
  try {
    if (!uuid && s.skinName) {
      const p = await getJson(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(s.skinName)}`);
      uuid = p.id;
      result.name = p.name;
    }
    if (uuid) Object.assign(result, await skinOf(uuid));
  } catch { /* offline oder unbekannter Name */ }
  if (!result.skin) result.skin = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'assets', 'novara-skin.png')).toString('base64');
  if (uuid) {
    try {
      const c = await getJson(`${BACKEND}/api/cosmetics/${uuid}`);
      result.cosmetics = c;
      if (c.cape) result.cape = await fetchDataUrl(`${BACKEND}/capes/${c.cape}.png`);
    } catch { /* Granit-Dienst nicht erreichbar */ }
  }
  return result;
});

handle('skin:upload', async (bytes, variant) => {
  const mc = await getAccount().catch((e) => { throw new Error(e instanceof auth.NotApprovedError ? 'Skin ändern geht erst, wenn Mojang den Launcher freigeschaltet hat.' : e.message); });
  if (!mc) throw new Error('Bitte zuerst anmelden');
  const form = new FormData();
  form.append('variant', variant === 'slim' ? 'slim' : 'classic');
  form.append('file', new Blob([Buffer.from(bytes)], { type: 'image/png' }), 'skin.png');
  const r = await fetch('https://api.minecraftservices.com/minecraft/profile/skins', {
    method: 'POST', headers: { Authorization: `Bearer ${mc.accessToken}` }, body: form,
  });
  if (!r.ok) throw new Error('Skin konnte nicht geändert werden (' + r.status + ')');
  return true;
});

handle('open:url', (url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });

ipcMain.on('win:minimize', () => win && win.minimize());
ipcMain.on('win:maximize', () => win && (win.isMaximized() ? win.unmaximize() : win.maximize()));
ipcMain.on('win:close', () => app.quit());

// ---- Hintergrund der Startseite ----
let bgCache = { key: '', url: null };
function imageDataUrl(file) {
  const st = fs.statSync(file);
  const key = file + ':' + st.mtimeMs;
  if (bgCache.key === key) return bgCache.url;
  let img = nativeImage.createFromPath(file);
  if (img.isEmpty()) return null;
  const { width } = img.getSize();
  if (width > 1920) img = img.resize({ width: 1920, quality: 'good' });
  const url = 'data:image/jpeg;base64,' + img.toJPEG(88).toString('base64');
  bgCache = { key, url };
  return url;
}
async function newestScreenshot() {
  let best = null;
  const all = (await profiles.list()).profiles || [];
  for (const prof of all) {
    const dir = path.join(P.instance(prof.id), 'screenshots');
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => /\.png$/i.test(f)); } catch { continue; }
    for (const f of files) {
      const file = path.join(dir, f);
      const t = fs.statSync(file).mtimeMs;
      if (!best || t > best.t) best = { file, t };
    }
  }
  return best && best.file;
}
handle('bg:get', async () => {
  const s = loadSettings();
  try {
    if (s.background === 'image' && s.bgImage && fs.existsSync(s.bgImage)) return { type: 'image', url: imageDataUrl(s.bgImage) };
    if (s.background === 'shot') { const f = await newestScreenshot(); return f ? { type: 'image', url: imageDataUrl(f) } : { type: 'plain', empty: true }; }
  } catch { /* Bild kaputt */ }
  return { type: s.background === 'plain' || s.background === 'image' || s.background === 'shot' ? 'plain' : 'landscape' };
});
handle('bg:pick', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Hintergrundbild wählen', properties: ['openFile'], filters: [{ name: 'Bilder', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const src = r.filePaths[0];
  const dest = path.join(app.getPath('userData'), 'hintergrund' + path.extname(src).toLowerCase());
  for (const f of fs.readdirSync(app.getPath('userData'))) if (/^hintergrund\./.test(f)) { try { fs.unlinkSync(path.join(app.getPath('userData'), f)); } catch { /* egal */ } }
  fs.copyFileSync(src, dest);
  const s = loadSettings(); s.background = 'image'; s.bgImage = dest; saveSettings(s);
  return s;
});

// ---- Discord Rich Presence ----
async function launcherPresence() {
  const s = loadSettings();
  if (!s.discordRpc) { rpc.stop(); return; }
  rpc.start();
  if (running) return;
  let prof = null;
  try { const d = await profiles.list(); prof = d.profiles.find((p) => p.id === d.selected); } catch { /* egal */ }
  rpc.set({
    details: 'Im Granit Launcher',
    state: prof ? `Profil: ${prof.name} (${prof.version})` : 'Wählt ein Profil',
    timestamps: { start: Math.floor(launcherStart / 1000) },
    assets: { large_image: statusLogo(), large_text: 'Granit Client', small_image: 'play', small_text: 'Launcher' },
    buttons: [{ label: 'Zur Granit-Website', url: WEBSITE_URL }],
  });
}
function gamePresence(profile, server) {
  if (!loadSettings().discordRpc) return;
  rpc.set({
    details: server ? `Spielt auf ${server.name || server.address}` : `Spielt Minecraft ${profile.version}`,
    state: `${profile.novara ? 'Granit Client' : profile.loader === 'fabric' ? 'Fabric' : profile.loader === 'quilt' ? 'Quilt' : 'Vanilla'} • ${profile.name}`,
    timestamps: { start: Math.floor(Date.now() / 1000) },
    assets: { large_image: statusLogo(), large_text: 'Granit Client', small_image: server ? 'server' : 'play', small_text: server ? (server.name || server.address) : 'Minecraft ' + profile.version },
    buttons: [{ label: 'Zur Granit-Website', url: WEBSITE_URL }],
  });
}
app.whenReady().then(() => setTimeout(launcherPresence, 1500));

// Musik-Overlay fuer die Mod (Spotify & Co. ueber die Windows-Mediensteuerung)
let media = null;
app.whenReady().then(() => {
  try { media = require('./core/media').create({ nativeImage: require('electron').nativeImage, log: (m) => console.log(m) }); } catch (e) { console.log('[media]', e.message); }
});
app.on('will-quit', () => { if (media) media.close(); });
handle('discord:presence', () => launcherPresence());

// ---- Discord-Anmeldung (nur Name & Avatar, Scope "identify") ----
async function discordMe(token) {
  const r = await fetch('https://discord.com/api/v10/users/@me', { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error('Discord-Profil konnte nicht geladen werden (' + r.status + ')');
  return r.json();
}
handle('discord:login', () => new Promise((resolve, reject) => {
  if (!/^\d+$/.test(DISCORD_CLIENT_ID)) { reject(new Error('Discord-App ist noch nicht eingerichtet')); return; }
  const state = crypto.randomBytes(12).toString('hex');
  const url = `https://discord.com/oauth2/authorize?client_id=${DISCORD_CLIENT_ID}&response_type=token&scope=identify&prompt=consent`
    + `&redirect_uri=${encodeURIComponent(DISCORD_REDIRECT)}&state=${state}`;
  const w = new BrowserWindow({
    width: 520, height: 760, parent: win, modal: false, autoHideMenuBar: true, title: 'Mit Discord anmelden',
    backgroundColor: '#313338', webPreferences: { partition: 'discordauth', contextIsolation: true, nodeIntegration: false },
  });
  let done = false;
  const finish = async (u) => {
    if (done || !u.startsWith(DISCORD_REDIRECT)) return;
    done = true;
    if (!w.isDestroyed()) w.close();
    const params = new URLSearchParams((u.split('#')[1] || u.split('?')[1] || ''));
    if (params.get('error')) { reject(new Error('Discord-Anmeldung abgebrochen')); return; }
    if (params.get('state') !== state || !params.get('access_token')) { reject(new Error('Discord-Anmeldung fehlgeschlagen')); return; }
    try {
      const token = params.get('access_token');
      const me = await discordMe(token);
      const d = { id: me.id, name: me.global_name || me.username, username: me.username, avatar: me.avatar ? `https://cdn.discordapp.com/avatars/${me.id}/${me.avatar}.png?size=128` : null };
      const s = loadSettings(); s.discord = d; saveSettings(s);
      // Mit dem Granit-Konto verknuepfen (klappt nur, wenn auch Microsoft angemeldet ist)
      try {
        const bt = await backendLogin();
        await postJson(`${BACKEND}/api/discord/link`, { accessToken: token }, { Authorization: `Bearer ${bt}` });
        d.linked = true;
      } catch { d.linked = false; }
      resolve(d);
    } catch (e) { reject(e); }
  };
  w.webContents.on('will-redirect', (e, u) => { if (u.startsWith(DISCORD_REDIRECT)) { e.preventDefault(); finish(u); } });
  w.webContents.on('will-navigate', (e, u) => { if (u.startsWith(DISCORD_REDIRECT)) { e.preventDefault(); finish(u); } });
  w.webContents.on('did-fail-load', (_e, _c, _d, u) => finish(u || ''));
  w.on('closed', () => { if (!done) { done = true; reject(new Error('Discord-Anmeldung abgebrochen')); } });
  w.loadURL(url);
}));
handle('discord:logout', () => { const s = loadSettings(); s.discord = null; saveSettings(s); return true; });

// ---- Auto-Updater ----
let updateInfo = null, updateFile = null, updating = false;
const sendUpdate = (data) => win && !win.isDestroyed() && win.webContents.send('update', data);

async function checkUpdate(manual) {
  if (!app.isPackaged && !process.env.NOVARA_UPDATE_TEST) return { available: false, current: app.getVersion(), dev: true };
  const info = await updater.check(app.getVersion());
  if (!info.available) { if (manual) sendUpdate({ state: 'none', latest: info.latest }); return info; }
  updateInfo = info;
  sendUpdate({ state: 'available', version: info.version, notes: info.notes, size: info.size });
  if (loadSettings().autoUpdate && !running) downloadUpdate().catch(() => {});
  return info;
}

async function downloadUpdate() {
  if (!updateInfo || updating) return;
  if (updateFile) { sendUpdate({ state: 'ready', version: updateInfo.version }); return; }
  updating = true;
  try {
    sendUpdate({ state: 'downloading', version: updateInfo.version, done: 0, total: updateInfo.size });
    updateFile = await updater.download(updateInfo, (done, total) => sendUpdate({ state: 'downloading', version: updateInfo.version, done, total }));
    sendUpdate({ state: 'ready', version: updateInfo.version });
  } catch (e) {
    sendUpdate({ state: 'error', message: e.message });
  } finally { updating = false; }
}

handle('update:check', () => checkUpdate(true));
handle('update:download', () => downloadUpdate());
handle('update:install', () => {
  if (!updateFile) throw new Error('Update ist noch nicht heruntergeladen');
  if (running) throw new Error('Bitte zuerst Minecraft schließen');
  updater.apply(updateFile);
  setTimeout(() => app.quit(), 300);
  return true;
});

app.whenReady().then(() => {
  setTimeout(() => checkUpdate(false).catch(() => {}), 4000);
  setInterval(() => checkUpdate(false).catch(() => {}), 30 * 60 * 1000);
});

// ---- News verwalten (mit Admin-Schluessel) ----
const adminHeaders = () => ({ Authorization: `Bearer ${loadSettings().adminKey || ''}` });
handle('admin:check', async (key) => {
  const r = await postJson(`${BACKEND}/api/admin/check`, {}, { Authorization: `Bearer ${key || ''}` }).catch(() => ({ ok: false }));
  return !!r.ok;
});
handle('news:list', async () => (await getJson(`${BACKEND}/api/news`)).news || []);
handle('news:post', async (item) => postJson(`${BACKEND}/api/news`, item, adminHeaders()));
handle('news:delete', async (id) => {
  const r = await fetch(`${BACKEND}/api/news/${encodeURIComponent(id)}`, { method: 'DELETE', headers: adminHeaders() });
  if (!r.ok) throw new Error('Löschen fehlgeschlagen (' + r.status + ')');
  return true;
});

// ---- Team: Verwaltung (Rolle aus dem Granit-Konto oder Admin-Schluessel) ----
async function teamHeaders() {
  const key = loadSettings().adminKey;
  if (key) return { Authorization: `Bearer ${key}` };
  return { Authorization: `Bearer ${await granitToken()}` };
}
const TEAM_PATHS = /^\/api\/(admin\/(users|coins|grant|broadcast|role|vip|donate|supporter|timeout|ban|unban|mute|unmute|modlog|chat|chat\/delete|chat\/clear|creators(\/[A-Z0-9_-]+)?|capes(\/u-[a-z0-9]+)?|exclusive-mods(\/[a-z0-9-]+)?|partners(\/[a-f0-9]{10})?)|news(\/[A-Za-z0-9]+)?)$/;
handle('team:call', async (method, p, body) => {
  if (!TEAM_PATHS.test(p) || !['GET', 'POST', 'DELETE'].includes(method)) throw new Error('Nicht erlaubt: ' + p);
  const opts = { method, headers: { ...(await teamHeaders()), 'Content-Type': 'application/json' } };
  if (method === 'POST') opts.body = JSON.stringify(body || {});
  const r = await fetch(BACKEND + p, opts);
  const txt = await r.text();
  let json = {};
  try { json = JSON.parse(txt); } catch { /* leer */ }
  if (!r.ok) throw new Error(json.error || `Fehler ${r.status}`);
  return json;
});
// Web-Login fuers Team-Panel auf der Website: immer mit dem eigenen Granit-Konto (nicht dem Admin-Schluessel)
// Server-Panel auf der Website: Verbindung halten und Einmal-Code fuer die Anmeldung
function restartPanel() { panelAgent.stop(); panelAgent.start({ token: (fresh) => { if (fresh) backendToken = null; return granitToken().catch(() => null); }, backend: BACKEND, log: (t) => console.log(t) }); }
app.whenReady().then(() => setTimeout(restartPanel, 5000));
handle('panel:code', async () => {
  const r = await fetch(BACKEND + '/api/panel/code', { method: 'POST', headers: { Authorization: `Bearer ${await granitToken()}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Fehler ${r.status}`);
  panelAgent.pushList(true);
  return j;
});
// Discord-Mod wurde entfernt: frühere Installationen beim Start rückstandslos aufräumen
app.whenReady().then(() => setTimeout(() => discordMod.cleanup().catch(() => {}), 6000));
handle('team:weblogin', async () => {
  const r = await fetch(BACKEND + '/api/admin/weblogin', { method: 'POST', headers: { Authorization: `Bearer ${await granitToken()}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Fehler ${r.status}`);
  return j;
});
handle('team:uploadMod', async (modId) => {
  if (!/^[a-z0-9-]+$/.test(String(modId))) throw new Error('Ungültige Mod');
  const r = await dialog.showOpenDialog(win, { title: 'Mod-Datei (.jar) wählen', properties: ['openFile'], filters: [{ name: 'Fabric-Mod', extensions: ['jar'] }] });
  if (r.canceled || !r.filePaths.length) return null;
  const file = r.filePaths[0];
  const buf = await fs.promises.readFile(file);
  if (buf.length > 60 * 1024 * 1024) throw new Error('Datei zu groß (max. 60 MB)');
  const res = await fetch(`${BACKEND}/api/admin/exclusive-mods/${modId}/file`, {
    method: 'PUT', body: buf,
    headers: { ...(await teamHeaders()), 'Content-Type': 'application/java-archive', 'X-File-Name': path.basename(file) },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Hochladen fehlgeschlagen (${res.status})`);
  return json.mod;
});

// ---- Exklusive Mods in ein Profil installieren ----
handle('exmods:install', async (profileId, mod) => {
  if (!mod || !/^[a-z0-9-]+$/.test(String(mod.id))) throw new Error('Ungültige Mod');
  const fileName = String(mod.fileName || mod.id + '.jar').replace(/[^\w.\-+]/g, '');
  const dest = path.join(P.instance(profileId), 'mods', fileName);
  const { download } = require('./core/http');
  await fs.promises.rm(dest, { force: true });
  await download(`${BACKEND}/api/exclusive-mods/${mod.id}/download`, dest, mod.sha1 || undefined, 3, { Authorization: `Bearer ${await granitToken()}` });
  return profiles.update(profileId, async (p) => {
    const old = (p.mods || []).find((x) => x.projectId === 'granit:' + mod.id);
    if (old && old.filename !== fileName) await modrinth.removeFile(P.instance(profileId), old).catch(() => {});
    p.mods = (p.mods || []).filter((x) => x.projectId !== 'granit:' + mod.id);
    p.mods.push({
      projectId: 'granit:' + mod.id, exclusive: true, exclusiveId: mod.id, title: mod.name, type: 'mod',
      version: mod.version || '', filename: fileName, sha1: mod.sha1 || null, enabled: true, icon: 'icon.png',
    });
  });
});

// ---- Screenshots aus allen Profilen ----
handle('shots:list', async () => {
  const list = [];
  const all = (await profiles.list()).profiles || [];
  for (const prof of all) {
    const dir = path.join(P.instance(prof.id), 'screenshots');
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => /\.png$/i.test(f)); } catch { continue; }
    for (const f of files) {
      const file = path.join(dir, f);
      list.push({ file, name: f, profile: prof.name, time: fs.statSync(file).mtimeMs });
    }
  }
  list.sort((a, b) => b.time - a.time);
  return list.slice(0, 80).map((s) => {
    let thumb = '';
    try { thumb = nativeImage.createFromPath(s.file).resize({ width: 360 }).toDataURL(); } catch { /* defekt */ }
    return { ...s, thumb };
  });
});
const insideInstances = (f) => path.resolve(f).startsWith(path.resolve(P.instances()) + path.sep);
handle('shots:open', (f) => { if (insideInstances(f)) shell.openPath(f); });
handle('shots:copy', (f) => { if (insideInstances(f)) clipboard.writeImage(nativeImage.createFromPath(f)); return true; });
handle('shots:delete', async (f) => { if (insideInstances(f)) await shell.trashItem(f); return true; });
handle('shots:folder', () => { fs.mkdirSync(P.instances(), { recursive: true }); shell.openPath(P.instances()); });

// ---------------- Bruecke zum Spiel (Konto-Wechsel, Fenster zeigen) ----------------
const http = require('http');
let bridgeServer = null;
const bridgeFile = () => path.join(P.root(), 'granit-bridge.json');
function startBridge() {
  const secret = crypto.randomBytes(18).toString('hex');
  bridgeServer = http.createServer((req, res) => {
    const reply = (status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (req.headers['x-granit'] !== secret) return reply(403, { error: 'Kein Zugriff' });
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 10000) req.destroy(); });
    req.on('end', async () => {
      let data = {};
      try { data = body ? JSON.parse(body) : {}; } catch { /* leer */ }
      try {
        if (req.method === 'GET' && req.url === '/accounts') return reply(200, { accounts: listAccounts() });
        if (req.method === 'POST' && req.url === '/show') {
          if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
          send('navigate', String(data.page || 'home'));
          return reply(200, { ok: true });
        }
        if (req.method === 'POST' && req.url === '/switch') {
          const acc = listAccounts().find((a) => a.uuid === data.uuid);
          if (!acc) return reply(404, { error: 'Konto nicht im Launcher' });
          if (loadSettings().startMode === 'official') return reply(400, { error: 'Konto-Wechsel geht nur, wenn der Launcher Minecraft selbst startet' });
          selectAccount(acc.uuid);
          send('accounts:changed', { name: acc.name, uuid: acc.uuid });
          const again = lastPlay;
          reply(200, { ok: true, message: `Wechsle zu ${acc.name} – Minecraft startet neu …` });
          if (running && again) {
            const child = running;
            child.once('close', () => setTimeout(() => playProfile(again.profileId, again.server).catch((e) => send('auth:error', { message: e.message })), 800));
            child.kill();
          }
          return;
        }
        reply(404, { error: 'Unbekannt' });
      } catch (e) { reply(500, { error: e.message }); }
    });
  });
  bridgeServer.listen(0, '127.0.0.1', () => {
    try {
      fs.mkdirSync(P.root(), { recursive: true });
      fs.writeFileSync(bridgeFile(), JSON.stringify({ port: bridgeServer.address().port, secret, pid: process.pid }));
    } catch { /* egal */ }
  });
}
app.whenReady().then(startBridge);

// ---------- Eigene Server (Paper) ----------
servers.setHooks({
  log: (id, line) => { send('server:log', { id, line }); panelAgent.onLog(id, line); },
  state: (id, st) => { send('server:state', { id, status: st }); panelAgent.onState(id, st); },
  token: (fresh) => { if (fresh) backendToken = null; return granitToken().catch(() => null); },
  backend: BACKEND,
  java: (component) => game.ensureJava(component, (text) => send('server:progress', { text })),
});
const srvProgress = (text) => send('server:progress', { text });
handle('servers:list', () => servers.list());
handle('servers:paperVersions', (t) => servers.paperVersions(t));
handle('servers:types', () => servers.softwareTypes());
handle('servers:changeSoftware', (id, o) => servers.changeSoftware(id, o, srvProgress).then((r) => { panelAgent.pushList(true); return r; }));
handle('servers:create', (o) => servers.create(o, srvProgress));
handle('servers:import', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Server-Ordner wählen (mit server.jar)', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  return servers.importFolder(r.filePaths[0]);
});
handle('servers:remove', (id, del) => servers.remove(id, del));
handle('servers:start', (id) => servers.start(id, srvProgress));
handle('servers:stop', (id) => servers.stop(id));
handle('servers:command', (id, c) => servers.command(id, c));
handle('servers:logs', (id) => servers.logs(id));
handle('servers:settings', (id) => servers.settings(id));
handle('servers:saveSettings', (id, v) => servers.saveSettings(id, v));
handle('servers:setIcon', (id, d) => servers.setIcon(id, d));
handle('servers:setGranit', (id, on) => servers.setGranit(id, on));
handle('servers:pluginSearch', (id, q, o) => servers.pluginSearch(id, q, o));
handle('servers:pluginInstall', (id, pid) => servers.pluginInstall(id, pid));
handle('servers:plugins', (id) => servers.plugins(id));
handle('servers:pluginToggle', (id, f, on) => servers.pluginToggle(id, f, on));
handle('servers:pluginRemove', (id, f) => servers.pluginRemove(id, f));
handle('servers:addFiles', async (id, target, files) => {
  if (!files || !files.length) {
    const r = await dialog.showOpenDialog(win, { title: 'Dateien hinzufügen', properties: ['openFile', 'multiSelections'] });
    if (r.canceled) return null;
    files = r.filePaths;
  }
  return servers.addFiles(id, target, files);
});
handle('servers:browse', (id, rel) => servers.browse(id, rel));
handle('servers:openFolder', async (id, rel) => { const s = await servers.get(id); return shell.openPath(path.join(s.dir, rel || '.')); });
let serversStopped = false;
app.on('before-quit', (e) => {
  if (serversStopped || !servers.runningCount()) return;
  e.preventDefault(); // laufende Server erst sauber speichern und stoppen
  serversStopped = true;
  servers.stopAll().finally(() => app.quit());
});

app.on('will-quit', () => { try { fs.rmSync(bridgeFile(), { force: true }); } catch { /* egal */ } });

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
