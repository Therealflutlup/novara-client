'use strict';

const { app, BrowserWindow, ipcMain, shell, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const http = require('http');
const { URL } = require('url');

app.setPath('userData', path.join(app.getPath('appData'), 'Granit Admin'));

const CONFIG_FILE = path.join(app.getPath('userData'), 'config.json');
const DEFAULT_BACKEND = 'https://dcl.tailafcfe1.ts.net:8443';

// ---- Einstellungen (Backend-URL + verschlüsselter Admin-Schlüssel) ----
function loadConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    let key = '';
    if (raw.keyEnc) {
      try {
        key = safeStorage.isEncryptionAvailable()
          ? safeStorage.decryptString(Buffer.from(raw.keyEnc, 'base64'))
          : Buffer.from(raw.keyEnc, 'base64').toString('utf8');
      } catch { key = ''; }
    }
    return { backend: raw.backend || DEFAULT_BACKEND, key };
  } catch {
    return { backend: DEFAULT_BACKEND, key: '' };
  }
}

function saveConfig({ backend, key }) {
  let keyEnc = '';
  if (key) {
    keyEnc = safeStorage.isEncryptionAvailable()
      ? safeStorage.encryptString(key).toString('base64')
      : Buffer.from(key, 'utf8').toString('base64');
  }
  fs.writeFileSync(CONFIG_FILE, JSON.stringify({ backend: backend || DEFAULT_BACKEND, keyEnc }, null, 2));
}

let cfg = loadConfig();

// ---- HTTP-Aufruf ans Backend mit Bearer-Schlüssel ----
function apiCall(method, apiPath, body) {
  return new Promise((resolve) => {
    let url;
    try { url = new URL(apiPath, cfg.backend); } catch { return resolve({ status: 0, error: 'Ungültige Backend-URL' }); }
    const payload = body != null ? JSON.stringify(body) : null;
    const lib = url.protocol === 'http:' ? http : https;
    const req = lib.request(url, {
      method,
      headers: {
        'Authorization': cfg.key ? `Bearer ${cfg.key}` : '',
        'Content-Type': 'application/json',
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
      },
      timeout: 15000,
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        let parsed = null;
        try { parsed = data ? JSON.parse(data) : null; } catch { parsed = { raw: data }; }
        resolve({ status: res.statusCode, data: parsed });
      });
    });
    req.on('timeout', () => { req.destroy(); resolve({ status: 0, error: 'Zeitüberschreitung' }); });
    req.on('error', (e) => resolve({ status: 0, error: e.message }));
    if (payload) req.write(payload);
    req.end();
  });
}

let win = null;
function createWindow() {
  win = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 900,
    minHeight: 620,
    frame: false,
    backgroundColor: '#0d0e11',
    title: 'Granit Admin',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

// ---- IPC ----
ipcMain.handle('settings:get', () => ({ backend: cfg.backend, hasKey: !!cfg.key }));
ipcMain.handle('settings:save', (_e, next) => {
  cfg = { backend: (next.backend || DEFAULT_BACKEND).trim().replace(/\/+$/, ''), key: next.key != null ? next.key : cfg.key };
  saveConfig(cfg);
  return { backend: cfg.backend, hasKey: !!cfg.key };
});
ipcMain.handle('api:call', (_e, { method, path: p, body }) => apiCall(method || 'GET', p, body));
ipcMain.handle('external:open', (_e, url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });
ipcMain.on('win:minimize', () => win && win.minimize());
ipcMain.on('win:close', () => win && win.close());

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
