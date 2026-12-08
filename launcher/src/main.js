'use strict';

const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const installer = require('./installer');

let win;
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

const DEFAULTS = {
  ram: 4,
  backendUrl: 'https://linux-therealflutlup.tailafcfe1.ts.net:8443',
  githubRepo: 'Therealflutlup/novara-client',
  localModJar: '',
  mcDir: '',
  instanceDir: '',
  optional: {},
  closeOnLaunch: false,
};

function loadSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) };
  } catch {
    return { ...DEFAULTS };
  }
}

function saveSettings(s) {
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify({ ...DEFAULTS, ...s }, null, 2));
}

function iconDataUrl() {
  try {
    return 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'icon.png')).toString('base64');
  } catch { return null; }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1100,
    height: 680,
    minWidth: 900,
    minHeight: 560,
    frame: false,
    backgroundColor: '#0b0b10',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

/** Startet den offiziellen Minecraft Launcher (klassisch oder Microsoft-Store-Version). */
function startOfficialLauncher() {
  if (process.platform !== 'win32') {
    shell.openExternal('minecraft://');
    return 'Minecraft Launcher wird geöffnet …';
  }
  const candidates = [
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Minecraft Launcher', 'MinecraftLauncher.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Minecraft Launcher', 'MinecraftLauncher.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Minecraft Launcher', 'MinecraftLauncher.exe'),
  ];
  for (const exe of candidates) {
    if (exe && fs.existsSync(exe)) {
      spawn(exe, [], { detached: true, stdio: 'ignore' }).unref();
      return 'Minecraft Launcher gestartet';
    }
  }
  // Microsoft-Store-/Xbox-App-Version
  spawn('explorer.exe', ['shell:AppsFolder\\Microsoft.4297127D64EC6_8wekyb3d8bbwe!Minecraft'], { detached: true, stdio: 'ignore' }).unref();
  return 'Minecraft Launcher (Store-Version) gestartet';
}

async function fetchJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

ipcMain.handle('settings:get', () => ({
  settings: loadSettings(),
  required: installer.REQUIRED_MODS,
  optional: installer.OPTIONAL_MODS,
  gameVersion: installer.GAME_VERSION,
  defaults: { mcDir: installer.defaultMinecraftDir(), instanceDir: installer.defaultInstanceDir() },
  version: app.getVersion(),
}));

ipcMain.handle('settings:save', (_e, s) => { saveSettings(s); return true; });

ipcMain.handle('game:play', async () => {
  const s = loadSettings();
  const result = await installer.install(s, (p) => win && win.webContents.send('progress', p), iconDataUrl());
  const msg = startOfficialLauncher();
  if (s.closeOnLaunch) setTimeout(() => app.quit(), 3000);
  return { ...result, message: msg };
});

ipcMain.handle('game:install', async () => {
  const s = loadSettings();
  return installer.install(s, (p) => win && win.webContents.send('progress', p), iconDataUrl());
});

ipcMain.handle('backend:news', async () => {
  const s = loadSettings();
  const base = s.backendUrl.replace(/\/+$/, '');
  const [news, capes] = await Promise.all([
    fetchJson(base + '/api/news').catch(() => null),
    fetchJson(base + '/api/capes').catch(() => null),
  ]);
  return { online: !!news, news: news ? news.news : [], players: news ? news.online : 0, capes: capes ? capes.capes : [], base };
});

ipcMain.handle('open:folder', (_e, which) => {
  const s = loadSettings();
  const inst = s.instanceDir || installer.defaultInstanceDir();
  const map = {
    instance: inst,
    mods: path.join(inst, 'mods'),
    screenshots: path.join(inst, 'screenshots'),
    logs: path.join(inst, 'logs'),
  };
  const dir = map[which] || inst;
  fs.mkdirSync(dir, { recursive: true });
  shell.openPath(dir);
});

ipcMain.handle('open:url', (_e, url) => {
  if (/^https?:\/\//.test(url)) shell.openExternal(url);
});

ipcMain.on('win:minimize', () => win && win.minimize());
ipcMain.on('win:maximize', () => win && (win.isMaximized() ? win.unmaximize() : win.maximize()));
ipcMain.on('win:close', () => app.quit());

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
