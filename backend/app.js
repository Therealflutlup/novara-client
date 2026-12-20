// Granit-App fuers Handy: Anmeldung per Code aus dem Launcher + die Web-App unter /app
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const APP_DIR = path.join(__dirname, 'app');
const TOKEN_DAYS = 90;
const MAX_DEVICES = 5;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.mcaddon': 'application/octet-stream',
  '.apk': 'application/vnd.android.package-archive',
};
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

exports.create = function create(ctx) {
  const { data, save, send, readBody, auth, clientIp } = ctx;
  if (!data.appTokens || typeof data.appTokens !== 'object') data.appTokens = {}; // sha256(token) -> { uuid, exp, device, at, seen }
  const T = data.appTokens;
  const codes = new Map(); // code -> { uuid, exp }
  const tries = new Map(); // ip -> [Zeitpunkte]

  function cleanup() {
    const now = Date.now();
    for (const [h, t] of Object.entries(T)) if (t.exp < now) delete T[h];
    for (const [c, v] of codes) if (v.exp < now) codes.delete(c);
  }
  setInterval(cleanup, 60 * 60 * 1000).unref();

  /** Fuer rawAuth: App-Token -> uuid (oder null). */
  function tokenUser(t) {
    if (!t || !t.startsWith('app-')) return null;
    const e = T[sha(t)];
    if (!e) return null;
    if (e.exp < Date.now()) { delete T[sha(t)]; return null; }
    if (Date.now() - (e.seen || 0) > 3600000) { e.seen = Date.now(); save(); }
    return e.uuid;
  }

  function devices(uuid) {
    return Object.entries(T).filter(([, t]) => t.uuid === uuid).map(([h, t]) => ({ id: h.slice(0, 12), device: t.device, at: t.at, seen: t.seen || t.at }));
  }

  function serveStatic(res, p) {
    let rel = p === '/app' || p === '/app/' ? 'index.html' : p.slice('/app/'.length);
    if (!/^[a-zA-Z0-9_-]+(\.[a-z]+)+$/.test(rel)) rel = 'index.html'; // keine Unterordner, kein ../
    const file = path.join(APP_DIR, rel);
    const type = TYPES[path.extname(file)];
    if (!type || !fs.existsSync(file)) return send(res, 404, { error: 'Nicht gefunden' });
    res.writeHead(200, {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      ...(rel.endsWith('.mcaddon') || rel.endsWith('.apk') ? { 'Content-Disposition': `attachment; filename="${rel}"` } : {}),
      'Cache-Control': rel === 'sw.js' || rel === 'index.html' ? 'no-cache' : 'public, max-age=3600',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob: https://mc-heads.net; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    });
    fs.createReadStream(file).pipe(res);
  }

  async function route(req, res, p) {
    const M = req.method;
    if (M === 'GET' && (p === '/app' || p.startsWith('/app/'))) { serveStatic(res, p); return true; }
    if (!p.startsWith('/api/app/')) return false;

    // Launcher: Code fuers Handy erzeugen (nur mit Launcher-Anmeldung, nicht aus der App/Website)
    if (M === 'POST' && p === '/api/app/code') {
      const id = auth(req);
      const h = String(req.headers.authorization || '');
      if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      if (h.startsWith('Bearer app-') || h.startsWith('Bearer web-')) return send(res, 403, { error: 'Codes gibt es nur im Launcher' }), true;
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let code = '';
      for (const x of crypto.randomBytes(8)) code += alphabet[x % alphabet.length];
      for (const [k, v] of codes) if (v.uuid === id || v.exp < Date.now()) codes.delete(k);
      codes.set(code, { uuid: id, exp: Date.now() + 5 * 60 * 1000 });
      return send(res, 200, { code: code.slice(0, 4) + '-' + code.slice(4), expiresIn: 300, devices: devices(id) }), true;
    }

    // App: mit Code anmelden
    if (M === 'POST' && p === '/api/app/login') {
      const ip = clientIp(req) || 'x';
      const now = Date.now();
      const arr = (tries.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
      if (arr.length >= 10) return send(res, 429, { error: 'Zu viele Versuche – warte 10 Minuten' }), true;
      arr.push(now); tries.set(ip, arr);
      const b = await readBody(req).catch(() => ({}));
      const code = String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const c = codes.get(code);
      if (!c || c.exp < now) return send(res, 401, { error: 'Code ungültig oder abgelaufen – hol dir im Launcher einen neuen' }), true;
      codes.delete(code);
      // hoechstens 5 Handys pro Konto: das am laengsten ungenutzte fliegt raus
      const mine = Object.entries(T).filter(([, t]) => t.uuid === c.uuid).sort((a, b) => (a[1].seen || a[1].at) - (b[1].seen || b[1].at));
      while (mine.length >= MAX_DEVICES) delete T[mine.shift()[0]];
      const token = 'app-' + crypto.randomBytes(32).toString('hex');
      T[sha(token)] = { uuid: c.uuid, exp: now + TOKEN_DAYS * 86400000, device: String(b.device || 'Handy').replace(/[^\w .,()/-]/g, '').slice(0, 40) || 'Handy', at: now, seen: now };
      save();
      const u = data.users[c.uuid] || {};
      console.log(`[app] ${u.name || c.uuid} hat ein Handy verbunden`);
      return send(res, 200, { token, uuid: c.uuid, name: u.name || '?' }), true;
    }

    if (M === 'POST' && p === '/api/app/logout') {
      const h = String(req.headers.authorization || '');
      if (h.startsWith('Bearer app-')) { delete T[sha(h.slice(7))]; save(); }
      return send(res, 200, { ok: true }), true;
    }

    // Launcher: verbundene Handys ansehen / alle abmelden
    if (p === '/api/app/devices') {
      const id = auth(req);
      if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      if (M === 'GET') return send(res, 200, { devices: devices(id) }), true;
      if (M === 'POST') {
        const b = await readBody(req).catch(() => ({}));
        const one = /^[0-9a-f]{12}$/.test(String(b.id || '')) ? String(b.id) : null;
        for (const [h, t] of Object.entries(T)) if (t.uuid === id && (b.all === true || (one && h.startsWith(one)))) delete T[h];
        save();
        return send(res, 200, { devices: devices(id) }), true;
      }
    }
    return send(res, 404, { error: 'Unbekannt' }), true;
  }

  return { route, tokenUser };
};
