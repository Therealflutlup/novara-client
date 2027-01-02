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
// TEST: Season 2 vorerst nur fuer diese UUID(s) sichtbar. Fuer den Launch auf undefined setzen (= fuer alle).
const S2_TEST_OWNER = ["ee5b0c1e121e465c8f3d63d20fe99e1d"];
const CATALOG = {
  hats: [
    { id: 'crown', name: 'Krone' }, { id: 'tophat', name: 'Zylinder' }, { id: 'halo', name: 'Heiligenschein' },
    { id: 'horns', name: 'Teufelshörner' }, { id: 'partyhat', name: 'Partyhut' }, { id: 'catears', name: 'Katzenohren' },
    { id: 'santa', name: 'Weihnachtsmütze' }, { id: 'wizard', name: 'Zauberhut' }, { id: 'viking', name: 'Wikingerhelm' },
    { id: 'headphones', name: 'Kopfhörer' }, { id: 'bunnyears', name: 'Hasenohren' }, { id: 'flowercrown', name: 'Blumenkranz' },
    { id: 'cap', name: 'Basecap' }, { id: 'chefhat', name: 'Kochmütze' }, { id: 'antenna', name: 'Antennen' },
    { id: 'pirate', name: 'Piratenhut' }, { id: 'beanie', name: 'Wollmütze' }, { id: 'unicorn', name: 'Einhorn' },
    { id: 'headband', name: 'Ninja-Stirnband' }, { id: 'frog', name: 'Froschhut' }, { id: 'astronaut', name: 'Astronautenhelm' },
    { id: 'cowboy', name: 'Cowboyhut' }, { id: 'mushroom', name: 'Pilzhut' }, { id: 'propeller', name: 'Propellermütze' }, { id: 'witch', name: 'Hexenhut' }, { id: 'graduation', name: 'Doktorhut' }, { id: 'reindeer', name: 'Rentiergeweih' }, { id: 'dino', name: 'Dino-Kamm' }, { id: 'sombrero', name: 'Sombrero' }, { id: 'samurai', name: 'Samurai-Helm' },
    { id: 'starcrown', name: 'Sternenkrone', owners: S2_TEST_OWNER }, // Season 2 – Himmelslichter
  ],
  wings: [
    { id: 'angel', name: 'Engelsflügel' }, { id: 'dragon', name: 'Drachenflügel' },
    { id: 'fairy', name: 'Feenflügel' }, { id: 'demon', name: 'Dämonenflügel' },
    { id: 'butterfly', name: 'Schmetterlingsflügel' }, { id: 'bat', name: 'Fledermausflügel' }, { id: 'phoenix', name: 'Phönixflügel' },
    { id: 'ice', name: 'Eisflügel' }, { id: 'mech', name: 'Mech-Flügel' }, { id: 'neonshadow', name: 'Neon-Schatten-Flügel' },
    { id: 'crystal', name: 'Kristallflügel' }, { id: 'golden', name: 'Goldflügel' }, { id: 'sakura', name: 'Kirschblütenflügel' }, { id: 'toxic', name: 'Giftflügel' },
    { id: 'emerald', name: 'Smaragdflügel' }, { id: 'rainbow', name: 'Regenbogenflügel' }, { id: 'void', name: 'Leerenflügel' }, { id: 'lava', name: 'Lavaflügel' }, { id: 'leaf', name: 'Blätterflügel' }, { id: 'starlight', name: 'Sternenflügel' },
    { id: 'konstellation', name: 'Konstellationsflügel', owners: S2_TEST_OWNER }, // Season 2 – Himmelslichter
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
    { id: 'firefly', name: 'Glühwürmchen', owners: S2_TEST_OWNER }, // Season 2 – Himmelslichter
  ],
  auras: [
    { id: 'hearts', name: 'Herzen' }, { id: 'notes', name: 'Noten' }, { id: 'flames', name: 'Flammen' },
    { id: 'stars', name: 'Sterne' }, { id: 'snow', name: 'Schnee' }, { id: 'magic', name: 'Magie' },
    { id: 'cherry', name: 'Kirschblüten' }, { id: 'souls', name: 'Seelenfeuer' }, { id: 'sparks', name: 'Funken' },
    { id: 'portal', name: 'Ender' }, { id: 'totem', name: 'Totem' }, { id: 'glow', name: 'Glitzer' },
    { id: 'happy', name: 'Glück' }, { id: 'sculk', name: 'Sculk' },
    { id: 'nautilus', name: 'Meeresleuchten' }, { id: 'crits', name: 'Volltreffer' }, { id: 'spores', name: 'Sporen' }, { id: 'ash', name: 'Asche' }, { id: 'wax', name: 'Bienenwachs' },
    { id: 'fireworks', name: 'Feuerwerk' }, { id: 'ink', name: 'Tinte' }, { id: 'glowink', name: 'Leuchttinte' }, { id: 'reverse', name: 'Rückportal' }, { id: 'tears', name: 'Weinende Tränen' }, { id: 'dolphin', name: 'Delfin' }, { id: 'trial', name: 'Prüfungsfeuer' }, { id: 'mist', name: 'Nebel' },
    { id: 'aurora', name: 'Nordlicht', owners: S2_TEST_OWNER }, { id: 'prism', name: 'Prisma', owners: S2_TEST_OWNER }, { id: 'meteor', name: 'Meteorschauer', owners: S2_TEST_OWNER }, // Season 2 – Himmelslichter
  ],
  trails: [
    { id: 'flame', name: 'Feuerspur' }, { id: 'soul', name: 'Seelenspur' }, { id: 'snow', name: 'Schneespur' },
    { id: 'hearts', name: 'Herzspur' }, { id: 'stars', name: 'Sternenspur' }, { id: 'cherry', name: 'Blütenspur' },
    { id: 'notes', name: 'Notenspur' }, { id: 'cloud', name: 'Wolkenspur' }, { id: 'enchant', name: 'Zauberspur' },
    { id: 'bubbles', name: 'Blubberspur' },
    { id: 'honey', name: 'Honigspur' }, { id: 'crit', name: 'Kampfspur' }, { id: 'leaf', name: 'Grünspur' },
    { id: 'fireworks', name: 'Feuerwerkspur' }, { id: 'ink', name: 'Tintenspur' }, { id: 'smallflame', name: 'Kerzenspur' }, { id: 'copper', name: 'Kupferspur' }, { id: 'mycel', name: 'Pilzspur' }, { id: 'tears', name: 'Tränenspur' }, { id: 'glowink', name: 'Leuchtspur' },
    { id: 'stardust', name: 'Sternenstaub', owners: S2_TEST_OWNER }, { id: 'shootingstar', name: 'Sternschnuppe', owners: S2_TEST_OWNER }, // Season 2 – Himmelslichter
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
function httpsGetBuffer(url) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('http:') ? http : https;
    const req = mod.get(url, { lookup: robustLookup, timeout: 8000, headers: { 'User-Agent': 'NovaraBackend/1.5' } }, (r) => {
      const chunks = [];
      r.on('data', (c) => chunks.push(c));
      r.on('end', () => resolve({ status: r.statusCode, body: Buffer.concat(chunks) }));
    });
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung')));
    req.on('error', reject);
  });
}
const skinCache = new Map(); // name -> { at, name, slim, png }
const MOJANG_API = process.env.MOJANG_API || 'https://api.mojang.com';
async function skinOf(name) {
  const key = name.toLowerCase();
  const c = skinCache.get(key);
  if (c && Date.now() - c.at < 60 * 60 * 1000) return c;
  const out = { at: Date.now(), name, slim: false, png: null };
  const prof = await mojangGet(`${MOJANG_API}/users/profiles/minecraft/${encodeURIComponent(name)}`);
  if (prof.status === 200) {
    const pj = JSON.parse(prof.body);
    out.name = pj.name || name;
    const sess = await mojangGet(`${SESSION_SERVER}/session/minecraft/profile/${pj.id}`);
    if (sess.status === 200) {
      const prop = (JSON.parse(sess.body).properties || []).find((x) => x.name === 'textures');
      if (prop) {
        const tex = JSON.parse(Buffer.from(prop.value, 'base64').toString('utf8')).textures || {};
        if (tex.SKIN && tex.SKIN.url) {
          out.slim = !!(tex.SKIN.metadata && tex.SKIN.metadata.model === 'slim');
          const img = await httpsGetBuffer(tex.SKIN.url.replace(/^http:/, 'https:'));
          if (img.status === 200 && img.body.length > 8 && img.body[1] === 0x50) out.png = img.body;
        }
      }
    }
  }
  if (skinCache.size > 500) skinCache.clear();
  skinCache.set(key, out);
  return out;
}

// ---------- CurseForge-Weiterleitung ----------
// Schluessel: Datei .cf_key neben server.js (bash backend/cf-key.sh) oder CF_API_KEY
const CF_API = process.env.CF_API || 'https://api.curseforge.com';
const CF_ALLOWED = /^\/v1\/(mods\/search|mods\/featured|mods\/\d+|mods\/\d+\/files|mods\/\d+\/files\/\d+|mods\/\d+\/files\/\d+\/download-url|mods\/files|mods|categories)$/;
const cfCache = new Map();
function cfKey() {
  if (process.env.CF_API_KEY) return process.env.CF_API_KEY.trim();
  try { return fs.readFileSync(path.join(__dirname, '.cf_key'), 'utf8').trim(); } catch { return ''; }
}
function cfRequest(method, url, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const mod = u.protocol === 'http:' ? http : https;
    const req = mod.request(u, { method, lookup: robustLookup, timeout: 12000,
      headers: { 'x-api-key': cfKey(), Accept: 'application/json', 'User-Agent': 'GranitBackend/2.4', ...(body ? { 'Content-Type': 'application/json' } : {}) } }, (r) => {
      let data = '';
      r.setEncoding('utf8');
      r.on('data', (c) => (data += c));
      r.on('end', () => resolve({ status: r.statusCode, body: data }));
    });
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}
async function curseforge(req, res, sub) {
  const u = new URL(sub, 'http://x');
  if (!CF_ALLOWED.test(u.pathname) || !['GET', 'POST'].includes(req.method)) return send(res, 404, { error: 'Nicht erlaubt' });
  if (req.method === 'POST' && !['/v1/mods/files', '/v1/mods', '/v1/mods/featured'].includes(u.pathname)) return send(res, 404, { error: 'Nicht erlaubt' });
  if (!cfKey()) return send(res, 503, { error: 'CurseForge ist auf dem Granit-Server noch nicht eingerichtet' });
  const body = req.method === 'POST' ? JSON.stringify(await readBody(req)) : null;
  const key = req.method + ' ' + sub + ' ' + (body || '');
  const hit = cfCache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) {
    res.writeHead(hit.status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
    return res.end(hit.body);
  }
  let r;
  try { r = await cfRequest(req.method, CF_API + sub, body); } catch (e) { return send(res, 502, { error: 'CurseForge nicht erreichbar' }); }
  if (r.status === 403 && u.pathname === '/v1/mods/search') return send(res, 503, { error: 'Die CurseForge-Suche ist für diesen Schlüssel noch nicht freigeschaltet', code: 'search_locked' });
  if (r.status === 403) return send(res, 503, { error: 'CurseForge-Schlüssel ungültig' });
  if (r.status === 200) {
    if (cfCache.size > 2000) cfCache.clear();
    cfCache.set(key, { at: Date.now(), status: r.status, body: r.body });
  }
  res.writeHead(r.status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
  res.end(r.body);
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
const gameSeen = new Map();   // uuid -> Zeit (Spiel offen)
const launcherSeen = new Map(); // uuid -> Zeit (nur Launcher offen)
for (const [uuid, u] of Object.entries(data.users)) {
  if (u.token) tokens.set(u.token, uuid);
  for (const t of Array.isArray(u.tokens) ? u.tokens : []) tokens.set(t, uuid);
}

// ---------- Hilfsfunktionen ----------
function send(res, status, body, headers = {}) {
  const isBuf = Buffer.isBuffer(body);
  res.writeHead(status, Object.assign({
    'Content-Type': isBuf ? 'application/octet-stream' : 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-File-Name',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  }, headers));
  res.end(isBuf ? body : JSON.stringify(body));
}

function readBigBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error(`Zu groß (max. ${Math.round(limit / 1024 / 1024)} MB)`)); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('ungültiges JSON')); } });
    req.on('error', reject);
  });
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

const webTokens = new Map(); // Team-Panel auf der Website: token -> { uuid, exp }
function rawAuth(req) {
  const h = req.headers.authorization || '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!t) return null;
  const id = tokens.get(t);
  if (id) return id;
  const w = webTokens.get(t);
  if (w) { if (w.exp > Date.now()) return w.uuid; webTokens.delete(t); }
  return APP.tokenUser(t);
}
// Gebannte Spieler gelten ueberall als "nicht angemeldet"
function auth(req) {
  const id = rawAuth(req);
  if (!id) return null;
  const u = data.users[id];
  if (u && u.ban) {
    if (!u.ban.until || u.ban.until > Date.now()) return null;
    delete u.ban;
  }
  return id;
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
  schneefall: 'Schneefall', aurora: 'Polarlicht', lava: 'Lava', matrix: 'Matrix', puls: 'Puls', vip: 'VIP', neonschatten: 'Neon-Schatten', granitadmin: 'Granit Team', cyber: 'Cyber', sakura: 'Sakura', drachenschuppen: 'Drachenschuppen', ozeanwelle: 'Ozeanwelle', pixelherz: 'Pixelherz', granitblock: 'Granit-Block', plasma: 'Plasma', herbst: 'Herbstlaub', diamant: 'Diamanterz', tiger: 'Tiger', tiefsee: 'Tiefsee', feuerwerk: 'Feuerwerk', zuckerstange: 'Zuckerstange', lebkuchen: 'Lebkuchen', glitch: 'Glitch', honig: 'Honigwabe',
  sternbild: 'Sternbild', // Season 2 – Himmelslichter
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
const localHits = new Map();
function limited(ip) {
  const now = Date.now();
  const e = hits.get(ip) || { n: 0, t: now };
  if (now - e.t > 60_000) { e.n = 0; e.t = now; }
  e.n++;
  hits.set(ip, e);
  return e.n > 600;
}
// Hinter dem Tailscale-Funnel kommen alle Anfragen von 127.0.0.1 – dann zaehlt die echte Adresse aus X-Forwarded-For
function clientIp(req) {
  const ip = req.socket.remoteAddress || '';
  const local = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  if (!local) return ip;
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || null; // null = Anfrage direkt vom Laptop (z. B. Discord-Bot) -> kein Limit
}

// ---------- Coins, Emotes & Admin ----------
const ADMIN_UUIDS = new Set(['3abaeecf-f31f-44ee-a90b-9f99faaefa4c', ...String(process.env.ADMIN_UUIDS || '').split(',').map(normUuid).filter(Boolean)]); // Therealflutlup
const EMOTES = [
  { id: 'wave', name: 'Winken', price: 0 }, { id: 'clap', name: 'Klatschen', price: 100 }, { id: 'think', name: 'Nachdenken', price: 150 },
  { id: 'cheer', name: 'Jubeln', price: 150 }, { id: 'bow', name: 'Verbeugen', price: 150 }, { id: 'facepalm', name: 'Facepalm', price: 200 },
  { id: 'salute', name: 'Salutieren', price: 200 }, { id: 'sit', name: 'Hinsetzen', price: 250 }, { id: 'zombie', name: 'Zombie', price: 250 },
  { id: 'dance', name: 'Tanzen', price: 300 }, { id: 'dab', name: 'Dab', price: 300 }, { id: 'flex', name: 'Muskeln zeigen', price: 350 },
  { id: 'spin', name: 'Drehen', price: 400 }, { id: 'robot', name: 'Roboter', price: 500 }, { id: 'helicopter', name: 'Propeller', price: 500 },
  { id: 'silvester', name: 'Silvester', price: 500 },
];
const START_COINS = 200, DAILY_BONUS = 100, COINS_PER_MIN = 2;
const liveEmotes = new Map(); // uuid -> { id, at }
let broadcast = null;          // { text, at }
const today = () => new Date().toISOString().slice(0, 10);

function econ(u) { return G.econ(u); }
function isAdminReq(req) { return G.can(req, 'news'); }
function findUser(target) {
  const t = String(target || '').trim();
  const id = normUuid(t);
  if (id && data.users[id]) return id;
  const low = t.toLowerCase();
  return Object.keys(data.users).find((k) => String(data.users[k].name || '').toLowerCase() === low) || null;
}

// ---------- Granit 2.0 (Rollen, VIP, Belohnungen, Shop, Freunde) ----------
// Welt-Freigabe fuer Freunde (WebSocket-Weiterleitung)
const relay = require('./relay').create({ auth, data });

const G = require('./granit').create({
  relay,
  data, save, send, readBody, auth, normUuid, ADMIN_UUIDS, ADMIN_KEY, CATALOG, EMOTES, listCapes, lastSeen, gameSeen, launcherSeen, ONLINE_WINDOW_MS, allowed,
  setBroadcast: (b) => { broadcast = b; },
});

const APP = require('./app').create({ data, save, send, readBody, auth, clientIp });
const CHAT = require('./chat').create({
  data, save, send, readBody, auth, rawAuth, normUuid, G, webTokens,
  mediaDir: process.env.CHAT_MEDIA_DIR || path.join(path.dirname(DATA_FILE), 'chatmedia'),
  isAdminKey: (req) => !!ADMIN_KEY && req.headers.authorization === `Bearer ${ADMIN_KEY}`,
  kick: (id) => { const r = relay.rooms.get(id); if (r) try { r.ws.close(); } catch { /* egal */ } lastSeen.delete(id); },
});

const GATEWAY = require('./gateway').create({
  data, save, send, readBody, auth, relay, G, domain: process.env.GRANIT_DOMAIN || 'granit-client.de',
  isAdminKey: (req) => !!ADMIN_KEY && req.headers.authorization === `Bearer ${ADMIN_KEY}`,
});
GATEWAY.listen(Number(process.env.MC_GATEWAY_PORT || 25565));
GATEWAY.listenProxy(Number(process.env.MC_TUNNEL_PORT || 25566));
const TUNNEL = require('./tunnel').start(__dirname);
process.on('exit', () => { if (TUNNEL) TUNNEL.stop(); });

const EXT = require('./ext').create({ data, save, send, readBody, readBigBody, auth, G, dir: process.env.MODELS_DIR || path.join(path.dirname(DATA_FILE), 'models') });
const TICKETS = require('./tickets').create({ data, save, send, readBody, auth, G, isBot: G.isBot });
const PARTY = require('./party').create({ data, send, readBody, auth, G, relay, EMOTES });
const PLUSH = require('./plush').create({ data, save, send, readBody, auth, G, isAdminKey: (req) => !!ADMIN_KEY && req.headers.authorization === `Bearer ${ADMIN_KEY}` });
const PANEL = require('./panel').create({ data, save, send, readBody, readBigBody, auth, webTokens, G });
G.setPlushOf(PLUSH.publicPlushes);
G.setBeltOf(PLUSH.publicBelt);
G.setMeExtra((id) => ({ extensions: EXT.view(id) }));

// ---------- Routen ----------
async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const ipKey = clientIp(req);
  if (ipKey && limited(ipKey)) return send(res, 429, { error: 'Zu viele Anfragen – bitte kurz warten' });
  if (await APP.route(req, res, p)) return;
  if (await GATEWAY.route(req, res, p)) return;
  if (await EXT.route(req, res, p)) return;
  if (await TICKETS.route(req, res, p)) return;
  if (await PARTY.route(req, res, p)) return;
  if (await PLUSH.route(req, res, p)) return;
  if (await CHAT.route(req, res, p)) return;
  // ---- Partner ----
  if (!Array.isArray(data.partners)) data.partners = [];
  if (await PANEL.route(req, res, p)) return;
  if (req.method === 'GET' && p === '/api/partners') {
    return send(res, 200, { partners: data.partners.map((x) => ({ ...x })) });
  }
  if (req.method === 'POST' && p === '/api/admin/partners') {
    if (!isAdminReq(req)) return send(res, 403, { error: 'Kein Zugriff' });
    const b = await readBody(req).catch(() => ({}));
    const clean = (v, n) => String(v || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, n);
    const name = clean(b.name, 40);
    if (!name) return send(res, 400, { error: 'Name fehlt' });
    const url = clean(b.url, 300), image = clean(b.image, 300), ip = clean(b.ip, 80);
    if (url && !/^https:\/\/[^\s"'<>]+$/.test(url)) return send(res, 400, { error: 'Link muss mit https:// beginnen' });
    if (image && !/^https:\/\/[^\s"'<>]+$/.test(image)) return send(res, 400, { error: 'Bild-Link muss mit https:// beginnen' });
    if (ip && !/^[A-Za-z0-9.-]+(:\d{2,5})?$/.test(ip)) return send(res, 400, { error: 'Server-Adresse ungültig' });
    const kinds = ['Server', 'YouTuber', 'Streamer', 'Discord', 'Projekt'];
    const item = { id: crypto.randomBytes(5).toString('hex'), name, desc: clean(b.desc, 300), kind: kinds.includes(b.kind) ? b.kind : 'Projekt', url, image, ip, code: clean(b.code, 30), added: Date.now() };
    if (data.partners.length >= 60) return send(res, 400, { error: 'Zu viele Partner (max. 60)' });
    data.partners.push(item); save();
    return send(res, 200, { ok: true, partners: data.partners });
  }
  const pd = p.match(/^\/api\/admin\/partners\/([a-f0-9]{10})$/);
  if (req.method === 'DELETE' && pd) {
    if (!isAdminReq(req)) return send(res, 403, { error: 'Kein Zugriff' });
    data.partners = data.partners.filter((x) => x.id !== pd[1]); save();
    return send(res, 200, { ok: true, partners: data.partners });
  }

  if (await G.route(req, res, p)) return;

  if (req.method === 'GET' && p === '/') {
    const m = data.maintenance && data.maintenance.on ? { on: true, message: data.maintenance.message || '' } : { on: false };
    return send(res, 200, { name: 'Novara Backend', online: onlineCount(), capes: listCapes().length, maintenance: m });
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
    if (data.users[uuid] && CHAT.isBanned(uuid)) {
      console.log(`[login] ${profile.name} ist gebannt`);
      return send(res, 403, { error: CHAT.banMessage(uuid), banned: true });
    }

    const user = data.users[uuid] || { cape: null };
    // Launcher und Spiel melden sich getrennt an: mehrere gueltige Anmeldungen je Spieler behalten
    // (frueher wurde die alte geloescht -> im Spiel kam ploetzlich "Nicht angemeldet")
    const keep = (Array.isArray(user.tokens) ? user.tokens : user.token ? [user.token] : []).slice(-15);
    for (const t of Array.isArray(user.tokens) ? user.tokens : []) if (!keep.includes(t)) tokens.delete(t);
    user.name = profile.name;
    user.token = crypto.randomBytes(24).toString('hex');
    user.tokens = [...keep, user.token];
    user.lastLogin = new Date().toISOString();
    data.users[uuid] = user;
    tokens.set(user.token, uuid);
    lastSeen.set(uuid, Date.now());
    save();
    console.log(`[login] ${profile.name} (${uuid})`);
    econ(user);
    G.startSession(uuid);
    const meNow = G.me(uuid);
    return send(res, 200, { ...meNow, dailyBonus: 0, token: user.token, uuid, name: profile.name, cape: user.cape || null, hat: user.hat || null, wings: user.wings || null, pet: user.pet || null, aura: user.aura || null, trail: user.trail || null });
  }

  // ---- Lokale Konten: nur fuer den Launcher (Chat, Freunde, Shop, Lobby) – damit kann man KEIN Minecraft spielen ----
  if (req.method === 'POST' && (p === '/api/local/register' || p === '/api/local/login')) {
    const ip = (clientIp(req) || 'lokal') + (p.endsWith('register') ? ':r' : ':l');
    const now = Date.now();
    const hl = (localHits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
    if (hl.length >= (p.endsWith('register') ? 5 : 12)) return send(res, 429, { error: 'Zu viele Versuche – warte ein paar Minuten.' });
    hl.push(now); localHits.set(ip, hl);
    const b = await readBody(req).catch(() => ({}));
    const base = String(b.name || '').trim().replace(/^~/, '');
    if (!/^[A-Za-z0-9_]{3,16}$/.test(base)) return send(res, 400, { error: 'Name: 3–16 Zeichen, nur Buchstaben, Zahlen und _' });
    const pw = String(b.password || '');
    if (pw.length < 8 || pw.length > 128) return send(res, 400, { error: 'Passwort: mindestens 8 Zeichen' });
    const name = '~' + base;
    const low = name.toLowerCase();
    const found = Object.keys(data.users).find((k) => String(data.users[k].name || '').toLowerCase() === low);
    const scrypt = (salt) => new Promise((ok, no) => crypto.scrypt(pw, salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? no(e) : ok(k))));
    let uuid;
    if (p === '/api/local/register') {
      // Lokale Konten koennen nur Teammitglieder anlegen
      const creatorId = auth(req);
      const creator = creatorId && data.users[creatorId];
      if (!creator || !creator.role) return send(res, 403, { error: 'Lokale Konten können nur Teammitglieder anlegen.' });
      if (found) return send(res, 409, { error: 'Diesen Namen gibt es schon' });
      const salt = crypto.randomBytes(16);
      const hash = await scrypt(salt);
      const hex = crypto.randomBytes(16).toString('hex').split('');
      hex[12] = '0'; // Version 0: nie eine echte Minecraft-UUID
      uuid = normUuid(hex.join(''));
      data.users[uuid] = { cape: null, name, local: { salt: salt.toString('hex'), hash: hash.toString('hex') }, created: new Date().toISOString() };
      console.log(`[lokal] neues Konto ${name}`);
    } else {
      const u = found && data.users[found];
      if (!u || !u.local) return send(res, 401, { error: 'Name oder Passwort falsch' });
      const hash = await scrypt(Buffer.from(u.local.salt, 'hex'));
      const ok = crypto.timingSafeEqual(hash, Buffer.from(u.local.hash, 'hex'));
      if (!ok) return send(res, 401, { error: 'Name oder Passwort falsch' });
      uuid = found;
    }
    if (CHAT.isBanned(uuid)) return send(res, 403, { error: CHAT.banMessage(uuid), banned: true });
    const user = data.users[uuid];
    const keep = (Array.isArray(user.tokens) ? user.tokens : []).slice(-5);
    for (const t of Array.isArray(user.tokens) ? user.tokens : []) if (!keep.includes(t)) tokens.delete(t);
    user.token = crypto.randomBytes(24).toString('hex');
    user.tokens = [...keep, user.token];
    user.lastLogin = new Date().toISOString();
    tokens.set(user.token, uuid);
    lastSeen.set(uuid, Date.now());
    save();
    econ(user);
    G.startSession(uuid);
    return send(res, 200, { ...G.me(uuid), token: user.token, uuid, name, local: true });
  }

  // CurseForge fuer den Launcher (der API-Schluessel bleibt auf dem Server)
  if (p.startsWith('/api/cf/')) return curseforge(req, res, req.url.slice(req.url.indexOf('/api/cf/') + 7));

  // Skins fuer Ruestungsstaender: Name -> PNG (ueber Mojang, eine Stunde zwischengespeichert)
  {
    const m = /^\/api\/skin\/([A-Za-z0-9_]{1,16})(\.png|\/info)$/.exec(p);
    if (req.method === 'GET' && m) {
      try {
        const s = await skinOf(m[1]);
        if (m[2] === '/info') return send(res, 200, { name: s.name, slim: s.slim, found: !!s.png });
        if (!s.png) return send(res, 404, { error: 'Skin nicht gefunden' });
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' });
        return res.end(s.png);
      } catch (e) {
        return send(res, 502, { error: 'Mojang nicht erreichbar' });
      }
    }
  }

  if (req.method === 'POST' && p === '/api/heartbeat') {
    const uuid = auth(req);
    if (!uuid) return send(res, 401, { error: 'Nicht angemeldet' });
    const body = await readBody(req).catch(() => ({}));
    lastSeen.set(uuid, Date.now());
    // Nur der Launcher ist offen: zaehlt als online, gibt aber keine Spielzeit-Coins
    if (body && body.launcher) {
      launcherSeen.set(uuid, Date.now());
      return send(res, 200, { ok: true, online: onlineCount() });
    }
    gameSeen.set(uuid, Date.now());
    const t = data.users[uuid] ? G.onlineTick(uuid, body && 'server' in body ? body.server : undefined) : null;
    return send(res, 200, { ok: true, online: onlineCount(), coins: t ? t.coins : 0, earned: t ? t.earned : 0, progressMs: t ? t.progressMs : 0, stepMs: t ? t.stepMs : 0 });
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
        ? { online, name: u.name || null, ...G.wearFilter(id, { cape: u.cape || null, hat: u.hat || null, wings: u.wings || null, pet: u.pet || null, aura: u.aura || null, trail: u.trail || null }), ...G.publicInfo(id) }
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
    return send(res, 200, { ...G.wearFilter(id, { cape: u.cape || null, hat: u.hat || null, wings: u.wings || null, pet: u.pet || null, aura: u.aura || null, trail: u.trail || null }), ...G.publicInfo(id) });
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
        const valid = slot === 'cape' ? (listCapes().some((c) => c.id === value) || G.ownsUpload(uuid, value)) : CATALOG[list].some((c) => c.id === value && allowed(c, uuid));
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

  if (req.method === 'GET' && p === '/api/release') {
    if (!latestRelease) await checkRelease();
    return send(res, latestRelease ? 200 : 503, latestRelease || { error: 'Noch keine Release-Daten' });
  }

  if (req.method === 'GET' && p === '/api/news') {
    return send(res, 200, { news: data.news.slice(0, 20), online: onlineCount(), release: latestRelease });
  }

  // News posten (nur mit ADMIN_KEY):  curl -X POST -H "Authorization: Bearer KEY" -d '{"title":"..","text":".."}'
  if (req.method === 'POST' && p === '/api/news') {
    if (!isAdminReq(req)) return send(res, 403, { error: 'Kein Zugriff' });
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
    data.users[uuid].discord = { id: me.id, name: me.global_name || me.username, verified: true, at: Date.now() };
    save();
    console.log(`[discord] ${data.users[uuid].name} -> ${me.username}`);
    return send(res, 200, { ok: true, discord: data.users[uuid].discord });
  }

  // News loeschen (nur mit ADMIN_KEY): DELETE /api/news/<id oder index>
  const nd = p.match(/^\/api\/news\/([A-Za-z0-9]+)$/);
  if (req.method === 'DELETE' && nd) {
    if (!isAdminReq(req)) return send(res, 403, { error: 'Kein Zugriff' });
    let i = data.news.findIndex((n) => n.id === nd[1]);
    if (i < 0 && /^\d+$/.test(nd[1])) i = Number(nd[1]);
    if (i < 0 || i >= data.news.length) return send(res, 404, { error: 'News nicht gefunden' });
    data.news.splice(i, 1);
    save();
    return send(res, 200, { ok: true });
  }

  // ---- Shop ----
  if (req.method === 'GET' && p === '/api/shop') {
    const uuid = auth(req);
    if (!uuid || !data.users[uuid]) return send(res, 401, { error: 'Nicht angemeldet' });
    const u = econ(data.users[uuid]);
    return send(res, 200, { coins: u.coins, admin: ADMIN_UUIDS.has(uuid), emotes: EMOTES.map((e) => ({ ...e, owned: u.emotes.includes(e.id) })) });
  }
  if (req.method === 'POST' && p === '/api/shop/buy') {
    const uuid = auth(req);
    if (!uuid || !data.users[uuid]) return send(res, 401, { error: 'Nicht angemeldet' });
    const u = econ(data.users[uuid]);
    const body = await readBody(req);
    const e = EMOTES.find((x) => x.id === body.id);
    if (!e) return send(res, 404, { error: 'Unbekanntes Emote' });
    if (u.emotes.includes(e.id)) return send(res, 400, { error: 'Schon gekauft' });
    if (u.coins < e.price) return send(res, 400, { error: `Zu wenig Coins (${u.coins}/${e.price})` });
    u.coins -= e.price;
    u.emotes.push(e.id);
    save();
    console.log(`[shop] ${u.name} kauft ${e.id} (${e.price})`);
    return send(res, 200, { ok: true, coins: u.coins });
  }
  // Emote abspielen (alle Granit-Spieler sehen es)
  if (req.method === 'POST' && p === '/api/emote') {
    const uuid = auth(req);
    if (!uuid || !data.users[uuid]) return send(res, 401, { error: 'Nicht angemeldet' });
    const u = econ(data.users[uuid]);
    const body = await readBody(req);
    if (body.id === null || body.id === '') { liveEmotes.delete(uuid); return send(res, 200, { ok: true }); }
    if (!u.emotes.includes(body.id)) return send(res, 403, { error: 'Emote nicht gekauft' });
    liveEmotes.set(uuid, { id: body.id, at: Date.now() });
    return send(res, 200, { ok: true });
  }
  // Live-Daten: laufende Emotes + Durchsage
  if (req.method === 'GET' && p === '/api/live') {
    const now = Date.now();
    const emotes = {};
    for (const [k, v] of liveEmotes) { if (now - v.at > (v.id === 'sit' ? 2 * 3600000 : 30000)) liveEmotes.delete(k); else emotes[k] = { id: v.id, ago: now - v.at }; }
    return send(res, 200, { emotes, broadcast: broadcast && now - broadcast.at < 120000 ? { text: broadcast.text, id: broadcast.at } : null });
  }

  // ---- Admin (StarCometX2 oder ADMIN_KEY) ----
  if (p.startsWith('/api/admin/') && p !== '/api/admin/check') {
    if (!isAdminReq(req)) return send(res, 403, { error: 'Kein Zugriff' });
    const now = Date.now();
    if (req.method === 'GET' && p === '/api/admin/users') {
      const list = Object.entries(data.users).map(([id, u]) => ({
        uuid: id, name: u.name || '?', coins: econ(u).coins, emotes: u.emotes.length, online: now - (lastSeen.get(id) || 0) < ONLINE_WINDOW_MS,
        lastSeen: lastSeen.get(id) || null, discord: u.discord ? u.discord.name : null, admin: ADMIN_UUIDS.has(id),
      })).sort((a, b) => (b.online - a.online) || a.name.localeCompare(b.name));
      return send(res, 200, { users: list, online: onlineCount(), total: list.length });
    }
    const body = req.method === 'POST' ? await readBody(req) : {};
    if (req.method === 'POST' && p === '/api/admin/coins') {
      const id = findUser(body.target);
      if (!id) return send(res, 404, { error: 'Spieler nicht gefunden' });
      const u = econ(data.users[id]);
      const amt = Math.round(Number(body.amount) || 0);
      u.coins = Math.max(0, body.mode === 'set' ? amt : u.coins + amt);
      save();
      console.log(`[admin] Coins ${u.name}: ${u.coins}`);
      return send(res, 200, { ok: true, name: u.name, coins: u.coins });
    }
    if (req.method === 'POST' && p === '/api/admin/grant') {
      const id = findUser(body.target);
      if (!id) return send(res, 404, { error: 'Spieler nicht gefunden' });
      const u = econ(data.users[id]);
      const ids = body.emote === '*' ? EMOTES.map((e) => e.id) : [String(body.emote)];
      for (const e of ids) if (EMOTES.some((x) => x.id === e) && !u.emotes.includes(e)) u.emotes.push(e);
      save();
      return send(res, 200, { ok: true, name: u.name, emotes: u.emotes.length });
    }
    if (req.method === 'POST' && p === '/api/admin/broadcast') {
      const text = String(body.text || '').trim().slice(0, 200);
      if (!text) return send(res, 400, { error: 'Text fehlt' });
      broadcast = { text, at: now };
      console.log(`[admin] Durchsage: ${text}`);
      return send(res, 200, { ok: true });
    }
    return send(res, 404, { error: 'Unbekannte Admin-Aktion' });
  }

  // Admin-Schluessel pruefen (fuer den Launcher)
  if (req.method === 'POST' && p === '/api/admin/check') {
    const h = req.headers.authorization || '';
    return send(res, 200, { ok: !!ADMIN_KEY && h === `Bearer ${ADMIN_KEY}` });
  }

  return send(res, 404, { error: 'Nicht gefunden' });
}

// ---- Releases: neue Granit-Version automatisch als News melden (Launcher + Website) ----
const RELEASE_REPO = process.env.RELEASE_REPO || 'Therealflutlup/novara-client';
const GITHUB_API = process.env.GITHUB_API || 'https://api.github.com';
let latestRelease = null;
function shortBody(text) {
  const t = String(text || '').replace(/\r/g, '').replace(/[#*`>]/g, '').trim();
  return t.length > 400 ? t.slice(0, 397).trimEnd() + '…' : t;
}
async function checkRelease() {
  try {
    const r = await httpsGet(`${GITHUB_API}/repos/${RELEASE_REPO}/releases/latest`, 0, { Accept: 'application/vnd.github+json' });
    if (r.status !== 200) return;
    const rel = JSON.parse(r.body);
    const version = String(rel.tag_name || '').replace(/^v/, '');
    if (!version) return;
    latestRelease = {
      version, name: rel.name || `Granit ${version}`, publishedAt: rel.published_at, url: rel.html_url, notes: shortBody(rel.body),
      assets: (rel.assets || []).map((a) => ({ name: a.name, size: a.size, url: a.browser_download_url })),
    };
    if (data.lastRelease !== version) {
      const first = !data.lastRelease;
      data.lastRelease = version;
      // Beim allerersten Lauf nur merken, wenn die Version schon aelter als 3 Tage ist
      const fresh = Date.now() - Date.parse(rel.published_at || 0) < 3 * 86400_000;
      if (!first || fresh) {
        data.news.unshift({
          id: crypto.randomBytes(6).toString('hex'),
          title: `Granit ${version} ist da`,
          text: latestRelease.notes || 'Eine neue Version ist verfügbar.',
          date: String(rel.published_at || new Date().toISOString()).slice(0, 10),
          release: version,
        });
        console.log(`[release] News für ${version} angelegt`);
      }
      save();
    }
  } catch (e) {
    console.warn('[release] Prüfung fehlgeschlagen:', e.message || e);
  }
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
server.on('upgrade', (req, socket, head) => {
  try { if (!PANEL.upgrade(req, socket, head) && !relay.upgrade(req, socket, head)) socket.destroy(); } catch (e) { console.error('[welt]', e); socket.destroy(); }
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`Novara Backend läuft auf Port ${PORT}`));
  checkRelease();
  setInterval(checkRelease, 15 * 60_000).unref();
}
module.exports = { server };
