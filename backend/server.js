// Novara Backend – Capes, Online-Status und News für den Novara Client.
// Läuft mit Node.js 18 oder neuer, ohne zusätzliche Pakete:  node server.js
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT || 8787);
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const CAPES_DIR = process.env.CAPES_DIR || path.join(__dirname, 'capes');
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const SESSION_SERVER = process.env.SESSION_SERVER || 'https://sessionserver.mojang.com';
const ONLINE_WINDOW_MS = 3 * 60 * 1000; // wer sich 3 Minuten nicht meldet, gilt als offline

// Katalog – die IDs muessen mit der Mod (CosmeticRegistry.java) uebereinstimmen.
const CATALOG = {
  hats: [
    { id: 'crown', name: 'Krone' }, { id: 'tophat', name: 'Zylinder' }, { id: 'halo', name: 'Heiligenschein' },
    { id: 'horns', name: 'Teufelshörner' }, { id: 'partyhat', name: 'Partyhut' }, { id: 'catears', name: 'Katzenohren' },
    { id: 'santa', name: 'Weihnachtsmütze' }, { id: 'wizard', name: 'Zauberhut' }, { id: 'viking', name: 'Wikingerhelm' },
    { id: 'headphones', name: 'Kopfhörer' }, { id: 'bunnyears', name: 'Hasenohren' }, { id: 'flowercrown', name: 'Blumenkranz' },
    { id: 'cap', name: 'Basecap' }, { id: 'chefhat', name: 'Kochmütze' }, { id: 'antenna', name: 'Antennen' },
  ],
  wings: [
    { id: 'angel', name: 'Engelsflügel' }, { id: 'dragon', name: 'Drachenflügel' },
    { id: 'fairy', name: 'Feenflügel' }, { id: 'demon', name: 'Dämonenflügel' },
    { id: 'butterfly', name: 'Schmetterlingsflügel' }, { id: 'bat', name: 'Fledermausflügel' }, { id: 'phoenix', name: 'Phönixflügel' },
    { id: 'ice', name: 'Eisflügel' }, { id: 'mech', name: 'Mech-Flügel' },
  ],
  pets: [
    { id: 'dog', name: 'Hund' }, { id: 'cat', name: 'Katze' }, { id: 'fox', name: 'Fuchs' }, { id: 'parrot', name: 'Papagei' },
    { id: 'axolotl', name: 'Axolotl' }, { id: 'bee', name: 'Biene' }, { id: 'allay', name: 'Allay' },
    { id: 'frog', name: 'Frosch' }, { id: 'rabbit', name: 'Hase' }, { id: 'panda', name: 'Panda' },
    { id: 'sheep', name: 'Schaf' }, { id: 'pig', name: 'Schwein' }, { id: 'chicken', name: 'Küken' }, { id: 'turtle', name: 'Schildkröte' },
    { id: 'armadillo', name: 'Gürteltier' }, { id: 'sniffer', name: 'Schnüffler' }, { id: 'ocelot', name: 'Ozelot' },
    { id: 'mooshroom', name: 'Pilzkuh' }, { id: 'goat', name: 'Ziege' }, { id: 'camel', name: 'Kamel' }, { id: 'strider', name: 'Schreiter' },
    { id: 'snowgolem', name: 'Schneemann' }, { id: 'bat', name: 'Fledermaus' }, { id: 'vex', name: 'Plagegeist' },
    // Exklusiv: nur die eingetragenen Spieler (UUID) sehen und waehlen es
    { id: 'minigolem', name: 'Mini-Golem', owners: ['ee5b0c1e121e465c8f3d63d20fe99e1d'] }, // StarCometX2
  ],
  auras: [
    { id: 'hearts', name: 'Herzen' }, { id: 'notes', name: 'Noten' }, { id: 'flames', name: 'Flammen' },
    { id: 'stars', name: 'Sterne' }, { id: 'snow', name: 'Schnee' }, { id: 'magic', name: 'Magie' },
    { id: 'cherry', name: 'Kirschblüten' }, { id: 'souls', name: 'Seelenfeuer' }, { id: 'sparks', name: 'Funken' },
    { id: 'portal', name: 'Ender' }, { id: 'totem', name: 'Totem' }, { id: 'glow', name: 'Glitzer' },
    { id: 'happy', name: 'Glück' }, { id: 'sculk', name: 'Sculk' },
  ],
  trails: [
    { id: 'flame', name: 'Feuerspur' }, { id: 'soul', name: 'Seelenspur' }, { id: 'snow', name: 'Schneespur' },
    { id: 'hearts', name: 'Herzspur' }, { id: 'stars', name: 'Sternenspur' }, { id: 'cherry', name: 'Blütenspur' },
    { id: 'notes', name: 'Notenspur' }, { id: 'cloud', name: 'Wolkenspur' }, { id: 'enchant', name: 'Zauberspur' },
    { id: 'bubbles', name: 'Blubberspur' },
  ],
};
const SLOTS = { cape: null, hat: 'hats', wings: 'wings', pet: 'pets', aura: 'auras', trail: 'trails' };

const plainId = (u) => String(u || '').replace(/-/g, '').toLowerCase();
function allowed(item, uuid) {
  return !item.owners || (uuid && item.owners.includes(plainId(uuid)));
}
function catalogFor(uuid) {
  const out = {};
  for (const [k, list] of Object.entries(CATALOG)) {
    out[k] = list.filter((i) => allowed(i, uuid)).map((i) => (i.owners ? { id: i.id, name: i.name, exclusive: true } : i));
  }
  return out;
}

// ---------- Mojang-Abfrage (robust: 3 Versuche, notfalls nur IPv4) ----------
const https = require('https');
const dns = require('dns');
// Falls die Namensaufloesung des Rechners hakt (ENOTFOUND), direkt bei 1.1.1.1 / 8.8.8.8 nachfragen
const fallbackDns = new dns.Resolver();
fallbackDns.setServers(['1.1.1.1', '8.8.8.8']);
function robustLookup(hostname, opts, cb) {
  if (typeof opts === 'function') { cb = opts; opts = {}; }
  dns.lookup(hostname, opts, (err, address, family) => {
    if (!err) return cb(null, address, family);
    fallbackDns.resolve4(hostname, (e2, addrs) => {
      if (e2 || !addrs.length) return cb(err);
      if (opts && opts.all) return cb(null, addrs.map((a) => ({ address: a, family: 4 })));
      cb(null, addrs[0], 4);
    });
  });
}
function httpsGet(url, family, headers = {}) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('http:') ? http : https;
    const req = mod.get(url, { family, lookup: robustLookup, timeout: 8000, headers: { 'User-Agent': 'NovaraBackend/1.5', ...headers } }, (r) => {
      let body = '';
      r.setEncoding('utf8');
      r.on('data', (c) => (body += c));
      r.on('end', () => resolve({ status: r.statusCode, body }));
    });
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung')));
    req.on('error', reject);
  });
}
async function mojangGet(url) {
  let last;
  for (let i = 0; i < 3; i++) {
    try { return await httpsGet(url, i === 0 ? 0 : 4); } catch (e) { last = e; await new Promise((r) => setTimeout(r, 600)); }
  }
  throw new Error((last && (last.code || last.message)) || 'unbekannt');
}

// ---------- Daten ----------
let data = { users: {}, news: [] };
try {
  data = Object.assign(data, JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')));
} catch {
  data.news = [{
    title: 'Willkommen beim Novara Client!',
    text: 'Rechte Shift-Taste öffnet das Menü. Capes findest du unter Cosmetics.',
    date: new Date().toISOString().slice(0, 10),
  }];
}

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, DATA_FILE);
  }, 500);
}

const challenges = new Map(); // serverId -> Ablaufzeit
const tokens = new Map();     // token -> uuid
const lastSeen = new Map();   // uuid -> Zeit
for (const [uuid, u] of Object.entries(data.users)) if (u.token) tokens.set(u.token, uuid);

// ---------- Hilfsfunktionen ----------
function send(res, status, body, headers = {}) {
  const isBuf = Buffer.isBuffer(body);
  res.writeHead(status, Object.assign({
    'Content-Type': isBuf ? 'application/octet-stream' : 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  }, headers));
  res.end(isBuf ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 64 * 1024) { reject(new Error('zu groß')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(new Error('ungültiges JSON')); }
    });
    req.on('error', reject);
  });
}

function normUuid(s) {
  const hex = String(s || '').replace(/-/g, '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) return null;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function auth(req) {
  const h = req.headers.authorization || '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  return tokens.get(t) || null;
}

function pngSize(file) {
  try {
    const fd = fs.openSync(file, 'r');
    const b = Buffer.alloc(24);
    fs.readSync(fd, b, 0, 24, 0);
    fs.closeSync(fd);
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  } catch { return { w: 64, h: 32 }; }
}

const CAPE_NAMES = {
  novara: 'Novara', sunset: 'Sonnenuntergang', ocean: 'Ozean', forest: 'Wald', midnight: 'Mitternacht', gold: 'Gold',
  regenbogen: 'Regenbogen', galaxie: 'Galaxie', feuer: 'Feuer', kirschbluete: 'Kirschblüte', blitz: 'Blitz', eis: 'Eis',
  tarnmuster: 'Tarnmuster', sternennacht: 'Sternennacht', weihnachten: 'Weihnachten', schachbrett: 'Schachbrett',
  schneefall: 'Schneefall', aurora: 'Polarlicht', lava: 'Lava', matrix: 'Matrix', puls: 'Puls',
};

function listCapes() {
  try {
    return fs.readdirSync(CAPES_DIR)
      .filter((f) => /^[a-z0-9_-]+\.png$/.test(f))
      .map((f) => f.slice(0, -4))
      .sort()
      .map((id) => {
        const { w, h } = pngSize(path.join(CAPES_DIR, id + '.png'));
        return { id, name: CAPE_NAMES[id] || id.charAt(0).toUpperCase() + id.slice(1).replace(/[_-]/g, ' '), animated: h > w / 2 };
      });
  } catch { return []; }
}

function onlineCount() {
  const now = Date.now();
  let n = 0;
  for (const t of lastSeen.values()) if (now - t < ONLINE_WINDOW_MS) n++;
  return n;
}

// Einfaches Rate-Limit pro IP
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const e = hits.get(ip) || { n: 0, t: now };
  if (now - e.t > 60_000) { e.n = 0; e.t = now; }
  e.n++;
  hits.set(ip, e);
  return e.n > 300;
}

// ---------- Routen ----------
async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (limited(req.socket.remoteAddress)) return send(res, 429, { error: 'Zu viele Anfragen' });

  if (req.method === 'GET' && p === '/') {
    return send(res, 200, { name: 'Novara Backend', online: onlineCount(), capes: listCapes().length });
  }

  // 1) Client holt eine Zufalls-ID ...
  if (req.method === 'GET' && p === '/api/challenge') {
    const serverId = crypto.randomBytes(16).toString('hex');
    challenges.set(serverId, Date.now() + 60_000);
    return send(res, 200, { serverId });
  }

  // 2) ... meldet sich damit bei Mojang an, und wir prüfen das hier (wie ein echter Minecraft-Server).
  if (req.method === 'POST' && p === '/api/login') {
    const body = await readBody(req);
    const { username, serverId } = body;
    const exp = challenges.get(serverId);
    if (!exp || exp < Date.now()) return send(res, 400, { error: 'Challenge abgelaufen' });
    challenges.delete(serverId);
    if (!/^[A-Za-z0-9_]{1,16}$/.test(username || '')) return send(res, 400, { error: 'Ungültiger Name' });

    let check;
    try {
      check = await mojangGet(`${SESSION_SERVER}/session/minecraft/hasJoined?username=${encodeURIComponent(username)}&serverId=${encodeURIComponent(serverId)}`);
    } catch (e) {
      console.error(`[login] Mojang nicht erreichbar: ${e.message}`);
      return send(res, 502, { error: `Mojang-Server vom Novara-Server aus nicht erreichbar (${e.message})` });
    }
    if (check.status !== 200) {
      console.warn(`[login] hasJoined fuer ${username}: HTTP ${check.status}`);
      return send(res, 401, { error: 'Mojang-Prüfung fehlgeschlagen' });
    }
    const profile = JSON.parse(check.body);
    const uuid = normUuid(profile.id);
    if (!uuid) return send(res, 401, { error: 'Ungültiges Profil' });

    const user = data.users[uuid] || { cape: null };
    if (user.token) tokens.delete(user.token);
    user.name = profile.name;
    user.token = crypto.randomBytes(24).toString('hex');
    user.lastLogin = new Date().toISOString();
    data.users[uuid] = user;
    tokens.set(user.token, uuid);
    lastSeen.set(uuid, Date.now());
    save();
    console.log(`[login] ${profile.name} (${uuid})`);
    return send(res, 200, { token: user.token, uuid, name: profile.name, cape: user.cape || null, hat: user.hat || null, wings: user.wings || null, pet: user.pet || null, aura: user.aura || null, trail: user.trail || null });
  }

  if (req.method === 'POST' && p === '/api/heartbeat') {
    const uuid = auth(req);
    if (!uuid) return send(res, 401, { error: 'Nicht angemeldet' });
    lastSeen.set(uuid, Date.now());
    return send(res, 200, { ok: true, online: onlineCount() });
  }

  if (req.method === 'POST' && p === '/api/users') {
    const uuid = auth(req);
    if (!uuid) return send(res, 401, { error: 'Nicht angemeldet' });
    lastSeen.set(uuid, Date.now());
    const body = await readBody(req);
    const list = Array.isArray(body.uuids) ? body.uuids.slice(0, 250) : [];
    const now = Date.now();
    const users = {};
    for (const raw of list) {
      const id = normUuid(raw);
      if (!id || !data.users[id]) continue;
      const online = now - (lastSeen.get(id) || 0) < ONLINE_WINDOW_MS;
      const u = data.users[id];
      users[raw] = online
        ? { online, cape: u.cape || null, hat: u.hat || null, wings: u.wings || null, pet: u.pet || null, aura: u.aura || null, trail: u.trail || null }
        : { online: false };
    }
    return send(res, 200, { users, online: onlineCount() });
  }

  if (req.method === 'GET' && p === '/api/capes') {
    return send(res, 200, { capes: listCapes() });
  }

  // Oeffentliche Cosmetics eines Spielers (fuer die 3D-Vorschau im Launcher)
  const cm = p.match(/^\/api\/cosmetics\/([0-9a-fA-F-]{32,36})$/);
  if (req.method === 'GET' && cm) {
    const id = normUuid(cm[1]);
    const u = id && data.users[id];
    if (!u) return send(res, 200, {});
    return send(res, 200, { cape: u.cape || null, hat: u.hat || null, wings: u.wings || null, pet: u.pet || null, aura: u.aura || null, trail: u.trail || null });
  }

  if (req.method === 'GET' && p === '/api/catalog') {
    const q = new URL(req.url, 'http://x').searchParams.get('uuid');
    const who = auth(req) || q;
    return send(res, 200, { capes: listCapes(), ...catalogFor(who) });
  }

  // Body z. B. {"hat":"crown"} oder {"pet":""} zum Ablegen; mehrere Plaetze gleichzeitig moeglich
  if (req.method === 'POST' && p === '/api/cosmetics') {
    const uuid = auth(req);
    if (!uuid) return send(res, 401, { error: 'Nicht angemeldet' });
    const body = await readBody(req);
    const user = data.users[uuid];
    for (const [slot, list] of Object.entries(SLOTS)) {
      if (!(slot in body)) continue;
      const value = String(body[slot] || '');
      if (value) {
        const valid = slot === 'cape' ? listCapes().some((c) => c.id === value) : CATALOG[list].some((c) => c.id === value && allowed(c, uuid));
        if (!valid) return send(res, 400, { error: `Unbekannt: ${slot} ${value}` });
      }
      user[slot] = value || null;
    }
    save();
    return send(res, 200, { ok: true, cape: user.cape || null, hat: user.hat || null, wings: user.wings || null, pet: user.pet || null, aura: user.aura || null, trail: user.trail || null });
  }

  const capeMatch = p.match(/^\/capes\/([a-z0-9_-]+)\.png$/);
  if (req.method === 'GET' && capeMatch) {
    const file = path.join(CAPES_DIR, capeMatch[1] + '.png');
    if (!fs.existsSync(file)) return send(res, 404, { error: 'Nicht gefunden' });
    return send(res, 200, fs.readFileSync(file), { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=300' });
  }

  if (req.method === 'GET' && p === '/api/news') {
    return send(res, 200, { news: data.news.slice(0, 20), online: onlineCount() });
  }

  // News posten (nur mit ADMIN_KEY):  curl -X POST -H "Authorization: Bearer KEY" -d '{"title":"..","text":".."}'
  if (req.method === 'POST' && p === '/api/news') {
    const h = req.headers.authorization || '';
    if (!ADMIN_KEY || h !== `Bearer ${ADMIN_KEY}`) return send(res, 403, { error: 'Kein Zugriff' });
    const body = await readBody(req);
    if (!body.title) return send(res, 400, { error: 'title fehlt' });
    const item = { id: crypto.randomBytes(6).toString('hex'), title: String(body.title), text: String(body.text || ''), date: new Date().toISOString().slice(0, 10) };
    if (body.image && /^https:\/\//.test(String(body.image))) item.image = String(body.image);
    data.news.unshift(item);
    save();
    return send(res, 200, { ok: true });
  }

  // Discord-Konto mit dem Novara-Konto verknuepfen (Token wird bei Discord geprueft, nicht gespeichert)
  if (req.method === 'POST' && p === '/api/discord/link') {
    const uuid = auth(req);
    if (!uuid) return send(res, 401, { error: 'Nicht angemeldet' });
    const body = await readBody(req);
    if (!body.accessToken) return send(res, 400, { error: 'accessToken fehlt' });
    let r;
    try { r = await httpsGet('https://discord.com/api/v10/users/@me', 0, { Authorization: `Bearer ${String(body.accessToken)}` }); }
    catch (e) { return send(res, 502, { error: 'Discord nicht erreichbar (' + (e.code || e.message) + ')' }); }
    if (r.status !== 200) return send(res, 401, { error: 'Discord-Anmeldung ungültig' });
    const me = JSON.parse(r.body);
    data.users[uuid].discord = { id: me.id, name: me.global_name || me.username };
    save();
    console.log(`[discord] ${data.users[uuid].name} -> ${me.username}`);
    return send(res, 200, { ok: true, discord: data.users[uuid].discord });
  }

  // News loeschen (nur mit ADMIN_KEY): DELETE /api/news/<id oder index>
  const nd = p.match(/^\/api\/news\/([A-Za-z0-9]+)$/);
  if (req.method === 'DELETE' && nd) {
    const h = req.headers.authorization || '';
    if (!ADMIN_KEY || h !== `Bearer ${ADMIN_KEY}`) return send(res, 403, { error: 'Kein Zugriff' });
    let i = data.news.findIndex((n) => n.id === nd[1]);
    if (i < 0 && /^\d+$/.test(nd[1])) i = Number(nd[1]);
    if (i < 0 || i >= data.news.length) return send(res, 404, { error: 'News nicht gefunden' });
    data.news.splice(i, 1);
    save();
    return send(res, 200, { ok: true });
  }

  // Admin-Schluessel pruefen (fuer den Launcher)
  if (req.method === 'POST' && p === '/api/admin/check') {
    const h = req.headers.authorization || '';
    return send(res, 200, { ok: !!ADMIN_KEY && h === `Bearer ${ADMIN_KEY}` });
  }

  return send(res, 404, { error: 'Nicht gefunden' });
}

// Abgelaufene Challenges aufräumen
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of challenges) if (v < now) challenges.delete(k);
}, 60_000).unref();

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    console.error(`[fehler] ${req.method} ${req.url}:`, e);
    if (!res.headersSent) send(res, 500, { error: 'Serverfehler: ' + (e && e.message ? e.message : e) });
  });
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`Novara Backend läuft auf Port ${PORT}`));
}
module.exports = { server };
