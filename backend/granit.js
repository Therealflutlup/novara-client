'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
// Granit 2.0: Rollen, VIP, Tagesbelohnungen, Online-Coins, Shop mit Kategorien, Freunde, Anpassungen.
// Wird von server.js eingebunden: route() gibt true zurueck, wenn die Anfrage hier beantwortet wurde.

const DAY = 24 * 60 * 60 * 1000;
const START_COINS = 200;
const ONLINE_STEP_MS = 30 * 60 * 1000;   // alle 30 Minuten online ...
const ONLINE_REWARD = 50;                // ... gibt es 50 Coins (VIP: 75)
const VIP_ONLINE_BONUS = 1.5;
const DAILY = [100, 150, 200, 250, 300, 400, 750]; // 7-Tage-Kalender (Coins), VIP bekommt das Doppelte
// Extras im Kalender: emote = zufaelliges Emote, cosmetic = zufaelliges Cosmetic, vip = 1 Tag VIP auf Probe, mystery = Mystery-Box
const DAILY_EXTRA = [null, 'emote', null, 'mystery', 'cosmetic', 'vip', 'mystery'];
const EXTRA_NAMES = { emote: 'Zufälliges Emote', cosmetic: 'Zufälliges Cosmetic', vip: '1 Tag VIP', mystery: 'Mystery-Box' };
const MYSTERY_COSMETIC_MAX = 2000; // teurere Sachen gibt es nur im Shop
const VIP_PRICES = { '30d': 5000, lifetime: 50000 };
const ROLES = ['admin', 'mod', 'supporter'];
const ROLE_NAMES = { owner: 'Inhaber', admin: 'Admin', mod: 'Moderator', supporter: 'Supporter' };
const MAX_FRIENDS = 100;

// Was welche Rolle darf
const PERMS = {
  owner: ['users', 'broadcast', 'coins', 'grant', 'news', 'roles', 'vip', 'mods', 'creators', 'capes', 'ban', 'mute', 'chat'],
  admin: ['users', 'broadcast', 'coins', 'grant', 'news', 'roles', 'vip', 'mods', 'creators', 'capes', 'ban', 'mute', 'chat'],
  mod: ['users', 'broadcast', 'coins_small', 'news', 'capes', 'ban', 'mute', 'chat'],
  supporter: ['users', 'mute', 'chat'],
};

// Nametag-Logos (Zeichen muessen in der Minecraft-Schrift vorhanden sein)
const ICONS = [
  { id: 'supporter', name: 'Unterstützer', glyph: '♥', price: null, grantOnly: true },
  { id: 'granit', name: 'Granit-G', glyph: 'G', price: 0 },
  { id: 'pickaxe', name: 'Spitzhacke', glyph: '⛏', price: 0 },
  { id: 'star', name: 'Stern', glyph: '★', price: 300 },
  { id: 'heart', name: 'Herz', glyph: '❤', price: 300 },
  { id: 'note', name: 'Note', glyph: '♫', price: 300 },
  { id: 'sun', name: 'Sonne', glyph: '☀', price: 300 },
  { id: 'flower', name: 'Blume', glyph: '✿', price: 300 },
  { id: 'snowman', name: 'Schneemann', glyph: '☃', price: 400 },
  { id: 'clover', name: 'Kleeblatt', glyph: '☘', price: 400 },
  { id: 'anchor', name: 'Anker', glyph: '⚓', price: 400 },
  { id: 'plane', name: 'Flieger', glyph: '✈', price: 400 },
  { id: 'yinyang', name: 'Yin & Yang', glyph: '☯', price: 500 },
  { id: 'lightning', name: 'Blitz', glyph: '⚡', price: 500 },
  { id: 'swords', name: 'Schwerter', glyph: '⚔', price: 500 },
  { id: 'skull', name: 'Totenkopf', glyph: '☠', price: 600 },
  { id: 'diamond', name: 'Diamant', glyph: '◆', price: 800 },
  { id: 'spade', name: 'Pik', glyph: '♠', price: 800 },
  { id: 'sparkle', name: 'Funkeln', glyph: '✦', price: 1000 },
  { id: 'crown', name: 'Krone', glyph: '♛', price: 1500 },
  { id: 'vip', name: 'VIP-Stern', glyph: '✪', price: 0, vipOnly: true },
];

// Preise fuer Cosmetics. Nicht aufgefuehrte IDs kosten DEFAULT_PRICE; 0 = kostenlos fuer alle.
const DEFAULT_PRICE = { hats: 400, wings: 1200, pets: 800, auras: 600, trails: 500, capes: 600 };
const PRICES = {
  hats: { cowboy: 500, mushroom: 400, propeller: 300, witch: 700, graduation: 600, reindeer: 500, dino: 800, sombrero: 700, samurai: 1600, beanie: 200, headband: 400, frog: 500, pirate: 700, unicorn: 1200, astronaut: 1800, cap: 0, partyhat: 0, catears: 0, santa: 200, bunnyears: 200, headphones: 300, flowercrown: 300, antenna: 300, chefhat: 300, tophat: 500, horns: 600, viking: 600, wizard: 700, halo: 800, crown: 1500, starcrown: 1200 },
  wings: { emerald: 2200, rainbow: 3000, void: 2600, lava: 2400, leaf: 1600, starlight: 3200, butterfly: 0, bat: 800, fairy: 900, angel: 1200, ice: 1200, demon: 1500, dragon: 2000, phoenix: 2500, mech: 3000, neonshadow: 2800, crystal: 2400, golden: 3500, sakura: 1800, toxic: 2200, konstellation: 2900 },
  pets: { chicken: 0, rabbit: 0, pig: 300, sheep: 300, cat: 500, dog: 500, frog: 500, turtle: 600, bee: 600, parrot: 700, fox: 800, axolotl: 900, panda: 900, ocelot: 900, goat: 900, armadillo: 1000, bat: 1000, mooshroom: 1200, camel: 1200, snowgolem: 1200, allay: 1500, strider: 1500, sniffer: 2000, vex: 2000, firefly: 900 },
  auras: { fireworks: 900, ink: 400, glowink: 800, reverse: 1000, tears: 700, dolphin: 600, trial: 1100, mist: 300, hearts: 0, notes: 0, snow: 300, happy: 300, stars: 500, cherry: 600, glow: 600, sparks: 700, magic: 800, flames: 900, totem: 1000, portal: 1000, souls: 1200, sculk: 1500, ash: 400, spores: 500, wax: 500, nautilus: 900, crits: 1000, aurora: 1500, prism: 2000, meteor: 2400 },
  trails: { fireworks: 800, ink: 300, smallflame: 400, copper: 600, mycel: 400, tears: 600, glowink: 700, cloud: 0, bubbles: 0, snow: 300, hearts: 400, notes: 400, cherry: 500, stars: 600, flame: 700, enchant: 800, soul: 900, leaf: 300, honey: 500, crit: 700, stardust: 700, shootingstar: 1700 },
  capes: { granitblock: 0, plasma: 2000, herbst: 500, diamant: 1600, tiger: 700, tiefsee: 1400, feuerwerk: 1800, zuckerstange: 600, lebkuchen: 600, glitch: 2200, honig: 500, novara: 0, schachbrett: 0, forest: 300, ocean: 300, sunset: 400, midnight: 400, eis: 500, tarnmuster: 500, gold: 800, kirschbluete: 800, weihnachten: 800, regenbogen: 1000, sternennacht: 1000, feuer: 1200, lava: 1500, blitz: 1500, matrix: 1500, galaxie: 1800, aurora: 2000, puls: 2000, schneefall: 2000, neonschatten: 1500, sakura: 900, drachenschuppen: 1200, pixelherz: 1400, ozeanwelle: 1800, cyber: 2200, sternbild: 1600 },
};
const VIP_ITEMS = { capes: ['vip'] }; // nur mit VIP
const TEAM_ITEMS = { capes: ['granitadmin'] }; // nur fuers Team (Neon-Flügel sind jetzt fuer alle)

// Seltenheitsgrade (vom Preis abgeleitet, mit Sonderfaellen). Reihenfolge = schlecht -> gut.
const RARITY_ORDER = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const RARITY_NAMES = { common: 'Gewöhnlich', uncommon: 'Ungewöhnlich', rare: 'Selten', epic: 'Episch', legendary: 'Legendär', vip: 'VIP', team: 'Team', limited: 'Limitiert' };
// Lootboxen: Grundchance je Kiste; kleine Wahrscheinlichkeit auf hoehere Stufen.
const LOOTBOXES = [
  { id: 'common', name: 'Holzkiste', price: 400, weights: { common: 68, uncommon: 24, rare: 6, epic: 1.6, legendary: 0.4 } },
  { id: 'rare', name: 'Eisenkiste', price: 1000, weights: { common: 26, uncommon: 40, rare: 24, epic: 8, legendary: 2 } },
  { id: 'legendary', name: 'Diamantkiste', price: 2600, weights: { common: 0, uncommon: 16, rare: 40, epic: 31, legendary: 13 } },
];
const SEASON = 2; // aktuelle Saison

const COLORS = ['', '#E8833A', '#F5B041', '#E5484D', '#FF6BB5', '#B57BFF', '#5B8CFF', '#3DD6F5', '#3DDC84', '#A6E22E', '#FFFFFF', '#8F9098', '#2B2B2B'];

const SLOT_CAT = { cape: 'capes', hat: 'hats', wings: 'wings', pet: 'pets', aura: 'auras', trail: 'trails' };
const CAT_NAMES = { emotes: 'Emotes', hats: 'Hüte', wings: 'Flügel', pets: 'Haustiere', auras: 'Auren', trails: 'Spuren', capes: 'Capes', icons: 'Nametag-Logos', vip: 'VIP' };

const today = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);

function create(ctx) {
  const { data, save, send, readBody, auth, normUuid, ADMIN_UUIDS, ADMIN_KEY, CATALOG, EMOTES, listCapes, lastSeen, ONLINE_WINDOW_MS, allowed } = ctx;
  const gameSeen = ctx.gameSeen || new Map(), launcherSeen = ctx.launcherSeen || new Map();
  const relay = ctx.relay || null;
  const servers = new Map(); // uuid -> { address, at }

  // ---------- Exklusive Mods (nur ueber Granit) ----------
  const MOD_DIR = ctx.modDir || path.join(__dirname, 'exclusive');
  const MAX_MOD_SIZE = 60 * 1024 * 1024;
  if (!Array.isArray(data.exclusiveMods)) data.exclusiveMods = [];
  const modFile = (id) => path.join(MOD_DIR, id + '.jar');
  const slug = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  function modInfo(m) {
    return { id: m.id, name: m.name, description: m.description, mcVersion: m.mcVersion, loader: m.loader || 'fabric', author: m.author,
      version: m.version || '', size: m.size || 0, sha1: m.sha1 || null, fileName: m.fileName || (m.id + '.jar'), updatedAt: m.updatedAt || null,
      vipOnly: !!m.vipOnly, ready: !!m.size };
  }
  function readRaw(req, limit) {
    return new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('Datei zu groß (max. 60 MB)')); req.destroy(); return; } chunks.push(c); });
      req.on('end', () => resolve(Buffer.concat(chunks)));
      req.on('error', reject);
    });
  }

  // ---------- Grundlagen ----------
  function econ(u) {
    if (typeof u.coins !== 'number') u.coins = START_COINS;
    if (!Array.isArray(u.emotes)) u.emotes = ['wave'];
    if (!u.owned || typeof u.owned !== 'object') {
      // Umstellung: was jemand vorher trug, behaelt er
      u.owned = {};
      for (const [slot, cat] of Object.entries(SLOT_CAT)) if (u[slot]) u.owned[cat] = [u[slot]];
    }
    for (const cat of Object.values(SLOT_CAT).concat('icons')) if (!Array.isArray(u.owned[cat])) u.owned[cat] = [];
    if (!u.icon || (u.icon === 'pickaxe' && !u.iconChosen)) u.icon = 'granit'; // Standard: das G vor dem Namen
    if (!u.custom || typeof u.custom !== 'object') u.custom = {};
    if (!u.daily || typeof u.daily !== 'object') u.daily = { streak: 0, last: null };
    if (!Array.isArray(u.friends)) u.friends = [];
    if (!Array.isArray(u.friendIn)) u.friendIn = [];
    if (!Array.isArray(u.friendOut)) u.friendOut = [];
    if (typeof u.onlineMs !== 'number') u.onlineMs = 0;
    return u;
  }
  const user = (id) => (id && data.users[id] ? econ(data.users[id]) : null);

  // Einmalig: Weihnachtsmuetze an alle, die es jetzt schon gibt. Danach ist sie limitiert und nicht mehr erhaeltlich.
  if (!data.santaGranted) {
    let n = 0;
    for (const u of Object.values(data.users)) { econ(u); if (!u.owned.hats.includes('santa')) { u.owned.hats.push('santa'); n++; } }
    data.santaGranted = Date.now();
    console.log(`[weihnacht] Weihnachtsmuetze an ${n} Konten vergeben – ab jetzt limitiert`);
    save();
  }
  if (typeof data.season !== 'number' || data.season < SEASON) data.season = SEASON;
  const isOnline = (id) => Date.now() - (lastSeen.get(id) || 0) < ONLINE_WINDOW_MS;
  /** 'game' = spielt gerade, 'launcher' = nur der Launcher ist offen, null = offline */
  const presence = (id) => {
    if (!isOnline(id)) return null;
    const now = Date.now();
    if (now - (gameSeen.get(id) || 0) < ONLINE_WINDOW_MS) return 'game';
    if (now - (launcherSeen.get(id) || 0) < ONLINE_WINDOW_MS) return 'launcher';
    return 'game';
  };

  function vipActive(u) {
    if (!u || !u.vip) return false;
    return !!u.vip.lifetime || (u.vip.until || 0) > Date.now();
  }
  function roleOf(id) {
    if (ADMIN_UUIDS.has(id)) return 'owner';
    const u = data.users[id];
    return u && ROLES.includes(u.role) ? u.role : null;
  }
  function can(req, perm) {
    const h = req.headers.authorization || '';
    if (ADMIN_KEY && h === `Bearer ${ADMIN_KEY}`) return true;
    const id = auth(req);
    const r = id && roleOf(id);
    return !!r && PERMS[r].includes(perm);
  }
  function findUser(target) {
    const t = String(target || '').trim();
    const id = normUuid(t);
    if (id && data.users[id]) return id;
    const low = t.toLowerCase();
    return Object.keys(data.users).find((k) => String(data.users[k].name || '').toLowerCase() === low) || null;
  }

  // ---------- Preise / Besitz ----------
  function priceOf(cat, id) {
    if (cat === 'icons') { const i = ICONS.find((x) => x.id === id); return i ? i.price : null; }
    if (cat === 'emotes') { const e = EMOTES.find((x) => x.id === id); return e ? e.price : null; }
    const p = PRICES[cat] && PRICES[cat][id];
    return typeof p === 'number' ? p : DEFAULT_PRICE[cat];
  }
  function vipOnly(cat, id) {
    if (cat === 'icons') { const i = ICONS.find((x) => x.id === id); return !!(i && i.vipOnly); }
    return !!(VIP_ITEMS[cat] && VIP_ITEMS[cat].includes(id));
  }
  const teamOnly = (cat, id) => !!(TEAM_ITEMS[cat] && TEAM_ITEMS[cat].includes(id));
  function rarityOf(cat, id) {
    if (teamOnly(cat, id)) return 'team';
    if (cat === 'hats' && id === 'santa') return 'limited';
    if (vipOnly(cat, id)) return 'vip';
    const p = priceOf(cat, id);
    if (p == null || p < 500) return 'common';
    if (p < 1000) return 'uncommon';
    if (p < 1800) return 'rare';
    if (p < 2800) return 'epic';
    return 'legendary';
  }
  // Nicht mehr erhaeltlich (nur wer es hat, behaelt es): limitierte/gesperrte Items.
  const obtainable = (cat, id) => !(cat === 'hats' && id === 'santa');
  const uuidOf = (u) => u.uuid || Object.keys(data.users).find((k) => data.users[k] === u);
  /** Team-Sachen sind nur fuer Teamler sichtbar/tragbar – auch wer sie frueher gekauft hat, verliert sie. */
  function wearFilter(id, w) {
    const team = !!roleOf(id);
    if (team) return w;
    const out = { ...w };
    for (const [slot, cat] of Object.entries(SLOT_CAT)) if (out[slot] && teamOnly(cat, out[slot])) out[slot] = null;
    return out;
  }
  function owns(u, cat, id, uuid) {
    if (teamOnly(cat, id)) return !!roleOf(uuid || uuidOf(u));
    if (cat === 'icons' && id === 'supporter') return !!u.supporter;
    if (cat === 'emotes') return u.emotes.includes(id);
    if (cat === 'capes' && String(id).startsWith('u-')) return ownsUpload(uuid || u.uuid, id);
    if (vipOnly(cat, id)) return vipActive(u);
    if (cat === 'icons' && vipActive(u)) return true; // VIP: alle Logos
    if (priceOf(cat, id) === 0) return true;
    if (cat !== 'icons' && cat !== 'capes') {
      const item = (CATALOG[cat] || []).find((c) => c.id === id);
      if (item && item.owners) return allowed(item, uuid); // exklusive Sachen
    }
    return u.owned[cat].includes(id);
  }
  function itemsOf(cat, uuid) {
    if (cat === 'emotes') return EMOTES.map((e) => ({ id: e.id, name: e.name }));
    if (cat === 'icons') return ICONS.filter((i) => !i.grantOnly || (uuid && data.users[uuid] && data.users[uuid].supporter)).map((i) => ({ id: i.id, name: i.name, glyph: i.glyph }));
    if (cat === 'capes') {
      const team = !!roleOf(uuid);
      const list = listCapes().filter((c) => team || !teamOnly('capes', c.id)).map((c) => ({ id: c.id, name: c.name, animated: c.animated }));
      for (const up of data.capeUploads) if (up.uuid === uuid && up.status === 'approved') list.push({ id: up.id, name: up.title + ' (eigenes)', animated: false, own: true });
      return list;
    }
    return (CATALOG[cat] || []).filter((i) => allowed(i, uuid) && obtainable(cat, i.id)).map((i) => ({ id: i.id, name: i.name, exclusive: !!i.owners }));
  }
  function equippedIn(u, cat) {
    if (cat === 'icons') return u.icon;
    const slot = Object.keys(SLOT_CAT).find((s) => SLOT_CAT[s] === cat);
    return slot ? u[slot] || null : null;
  }

  // ---------- Oeffentliche Darstellung (Nametag, Tabliste) ----------
  function iconGlyph(u) {
    const i = ICONS.find((x) => x.id === u.icon);
    if (!i || (!owns(u, 'icons', i.id))) return '⛏';
    return i.glyph;
  }
  function publicInfo(id) {
    const u = user(id);
    if (!u) return null;
    const r = roleOf(id);
    return {
      icon: iconGlyph(u), role: r, roleName: r ? ROLE_NAMES[r] : null, vip: vipActive(u),
      hatColor: u.custom.hatColor || null, wingsColor: u.custom.wingsColor || null, petName: u.custom.petName || null,
      supporter: !!u.supporter, plushes: plushOf ? plushOf(id) : [], belt: beltOf ? beltOf(id) : null,
    };
  }

  // ---------- Konto-Uebersicht ----------
  function dailyState(u) {
    const t = today();
    const y = today(Date.now() - DAY);
    const claimedToday = u.daily.last === t;
    const continues = u.daily.last === y || claimedToday;
    const streak = continues ? u.daily.streak : 0;
    const nextDay = claimedToday ? streak : (streak % DAILY.length) + 1; // 1..7
    const rewards = DAILY.map((c) => (vipActive(u) ? c * 2 : c));
    // Seit 2.6 zufaellig: Coins schwanken, das Extra wird beim Abholen ausgelost (Tag 7: immer grosse Mystery-Box)
    const plan = rewards.map((coins, i) => ({ day: i + 1, coins, random: true, extra: i === 6 ? 'mystery' : 'random', extraName: i === 6 ? 'Große Mystery-Box' : 'Überraschung' }));
    return { claimedToday, streak, nextDay, rewards, plan, last: u.daily.lastReward || null };
  }

  // ---------- Belohnungen verteilen ----------
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  function giveEmote(u) {
    const free = EMOTES.filter((e) => !u.emotes.includes(e.id));
    if (!free.length) return null;
    const e = pick(free);
    u.emotes.push(e.id);
    return { type: 'emote', id: e.id, name: e.name };
  }
  function giveCosmetic(u, uuid) {
    const pool = [];
    for (const cat of ['capes', 'hats', 'wings', 'pets', 'auras', 'trails']) {
      for (const it of itemsOf(cat, uuid)) {
        if (it.exclusive || vipOnly(cat, it.id) || teamOnly(cat, it.id) || owns(u, cat, it.id, uuid)) continue;
        const price = priceOf(cat, it.id);
        if (price > 0 && price <= MYSTERY_COSMETIC_MAX) pool.push({ cat, it, price });
      }
    }
    if (!pool.length) return null;
    // guenstigere Sachen sind etwas haeufiger
    const weights = pool.map((x) => 1 / Math.sqrt(x.price));
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    let c = pool[pool.length - 1];
    for (let i = 0; i < pool.length; i++) { r -= weights[i]; if (r <= 0) { c = pool[i]; break; } }
    u.owned[c.cat].push(c.it.id);
    return { type: 'cosmetic', category: c.cat, categoryName: CAT_NAMES[c.cat], id: c.it.id, name: c.it.name, price: c.price };
  }
  function giveVip(u, days) {
    if (u.vip && u.vip.lifetime) return null;
    const until = Math.max(Date.now(), (u.vip && u.vip.until) || 0) + days * DAY;
    u.vip = { until, trial: !vipActive(u) || !!(u.vip && u.vip.trial) };
    return { type: 'vip', days, until };
  }
  function giveCoins(u, amount) { u.coins += amount; return { type: 'coins', amount }; }
  function mysteryBox(u, uuid, big) {
    const r = Math.random();
    let got = null;
    if (r < (big ? 0.06 : 0.04)) got = giveVip(u, big ? 3 : 2);
    else if (r < 0.34) got = giveCosmetic(u, uuid);
    else if (r < 0.56) got = giveEmote(u);
    if (!got) got = giveCoins(u, (big ? 300 : 150) + Math.floor(Math.random() * (big ? 9 : 5)) * 50);
    return { type: 'mystery', big: !!big, inner: got };
  }
  function describe(it) {
    if (!it) return '';
    if (it.type === 'coins') return `+${it.amount} Coins`;
    if (it.type === 'emote') return `Emote „${it.name}“`;
    if (it.type === 'cosmetic') return `${it.categoryName}: „${it.name}“`;
    if (it.type === 'vip') return `${it.days} ${it.days === 1 ? 'Tag' : 'Tage'} VIP`;
    if (it.type === 'mystery') return `Mystery-Box: ${describe(it.inner)}`;
    return '';
  }

  // ---------- Season 2: Battle Pass & Wochen-Challenges ----------
  const PASS_PER_LEVEL = 1000;   // XP je Stufe
  const PASS_MAX = 30;           // Stufen pro Saison
  function passReward(level) {
    // Gratis-Spur (alle) je Stufe, Premium-Spur (VIP) als Bonus
    const free = level % 6 === 0 ? { kind: 'cosmetic', name: 'Zufälliges Cosmetic' }
      : level % 3 === 0 ? { kind: 'emote', name: 'Zufälliges Emote' }
        : { kind: 'coins', amount: 100 + level * 15, name: `${100 + level * 15} Coins` };
    let prem;
    if (level % 10 === 0) prem = { kind: 'vip', days: 3, name: '3 Tage VIP' };
    else if (level % 5 === 0) prem = { kind: 'mystery', big: true, name: 'Große Mystery-Box' };
    else if (level % 2 === 0) prem = { kind: 'cosmetic', name: 'Zufälliges Cosmetic' };
    else prem = { kind: 'coins', amount: 120, name: '120 Coins' };
    return { free, prem };
  }
  function ensurePass(u) {
    if (!u.pass || typeof u.pass !== 'object' || u.pass.s !== data.season) u.pass = { s: data.season, xp: 0, cf: [], cp: [] };
    if (!Array.isArray(u.pass.cf)) u.pass.cf = [];
    if (!Array.isArray(u.pass.cp)) u.pass.cp = [];
    return u.pass;
  }
  const passLevel = (xp) => Math.min(PASS_MAX, Math.floor(xp / PASS_PER_LEVEL));
  function addPassXp(u, amount) {
    if (!(amount > 0)) return;
    ensurePass(u).xp += Math.round(amount);
  }
  function passState(u) {
    const p = ensurePass(u);
    const level = passLevel(p.xp);
    const vip = vipActive(u);
    const levels = [];
    for (let l = 1; l <= PASS_MAX; l++) {
      const r = passReward(l);
      levels.push({
        level: l, reached: level >= l,
        free: { ...r.free, claimed: p.cf.includes(l), claimable: level >= l && !p.cf.includes(l) },
        prem: { ...r.prem, claimed: p.cp.includes(l), claimable: level >= l && vip && !p.cp.includes(l), locked: !vip },
      });
    }
    return { season: data.season, xp: p.xp, level, maxLevel: PASS_MAX, perLevel: PASS_PER_LEVEL, inLevel: p.xp - level * PASS_PER_LEVEL, vip, levels };
  }
  function grantReward(u, uuid, r) {
    if (r.kind === 'coins') return giveCoins(u, r.amount);
    if (r.kind === 'emote') return giveEmote(u) || giveCoins(u, 200);
    if (r.kind === 'cosmetic') return giveCosmetic(u, uuid) || giveCoins(u, 400);
    if (r.kind === 'vip') return giveVip(u, r.days) || giveCoins(u, 1000);
    if (r.kind === 'mystery') return mysteryBox(u, uuid, !!r.big);
    return giveCoins(u, 100);
  }

  // Wochen-Challenges: 3 pro Woche, deterministisch aus dem Pool gewählt
  const WEEK_MS = 7 * DAY;
  const weekId = () => Math.floor(Date.now() / WEEK_MS);
  const WEEK_POOL = [
    { id: 'play2h', name: '2 Stunden spielen', metric: 'ms', goal: 2 * 60 * 60 * 1000, xp: 800, coins: 300 },
    { id: 'earn1500', name: '1500 Coins verdienen', metric: 'coins', goal: 1500, xp: 800, coins: 300 },
    { id: 'daily4', name: '4× Daily abholen', metric: 'daily', goal: 4, xp: 1000, coins: 400 },
    { id: 'play5h', name: '5 Stunden spielen', metric: 'ms', goal: 5 * 60 * 60 * 1000, xp: 1600, coins: 600 },
    { id: 'earn4000', name: '4000 Coins verdienen', metric: 'coins', goal: 4000, xp: 1600, coins: 600 },
    { id: 'daily7', name: 'Jeden Tag Daily abholen', metric: 'daily', goal: 7, xp: 2000, coins: 800 },
  ];
  function weekPicks() {
    let seed = weekId();
    const pool = WEEK_POOL.map((_, i) => i);
    const idx = [];
    for (let k = 0; k < 3 && pool.length; k++) {
      seed = (seed * 9301 + 49297) % 233280;
      idx.push(pool.splice(Math.floor((seed / 233280) * pool.length), 1)[0]);
    }
    return idx;
  }
  function ensureWeek(u) {
    const wid = weekId();
    if (!u.week || u.week.id !== wid) u.week = { id: wid, ms: 0, coins: 0, daily: 0, done: [] };
    if (!Array.isArray(u.week.done)) u.week.done = [];
    return u.week;
  }
  function weekTrack(u, metric, amount) {
    if (!(amount > 0)) return;
    const w = ensureWeek(u);
    if (metric === 'ms') w.ms += amount;
    else if (metric === 'coins') w.coins += amount;
    else if (metric === 'daily') w.daily += amount;
  }
  function weekState(u) {
    const w = ensureWeek(u);
    const prog = { ms: w.ms, coins: w.coins, daily: w.daily };
    const list = weekPicks().map((i) => {
      const c = WEEK_POOL[i];
      const have = prog[c.metric] || 0;
      return { id: c.id, name: c.name, goal: c.goal, have: Math.min(have, c.goal), metric: c.metric, done: have >= c.goal, claimed: w.done.includes(c.id), xp: c.xp, coins: c.coins };
    });
    return { list, resetIn: (weekId() + 1) * WEEK_MS - Date.now() };
  }

  // ---------- Creator-Codes ----------
  if (!Array.isArray(data.creators)) data.creators = [];
  const normCode = (c) => String(c || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
  const findCreator = (code) => { const c = normCode(code); return c ? data.creators.find((x) => x.code === c && x.active !== false) || null : null; };
  function creatorPublic(c) { return c ? { code: c.code, name: c.name, discount: c.discount } : null; }
  /** Code, den der Spieler gerade unterstuetzt (abgelaufene/geloeschte Codes zaehlen nicht). */
  function supportOf(u) {
    const c = u.creatorCode ? findCreator(u.creatorCode) : null;
    return c || null;
  }
  /** Preis nach Creator-Rabatt. */
  function discounted(u, price) {
    const c = supportOf(u);
    if (!c || !price) return { price, creator: null };
    return { price: Math.max(0, Math.round(price * (100 - c.discount) / 100)), creator: c };
  }
  /** Nach einem Kauf: Creator bekommt seinen Anteil. */
  function payCreator(c, buyer, paid, what) {
    if (!c) return;
    c.uses = (c.uses || 0) + 1;
    c.revenue = (c.revenue || 0) + paid;
    const cut = Math.floor(paid * (c.share || 0) / 100);
    if (cut > 0 && data.users[c.uuid]) {
      user(c.uuid).coins += cut;
      c.earned = (c.earned || 0) + cut;
    }
    c.log = [{ at: Date.now(), buyer: buyer.name || '?', what, paid, cut }, ...(c.log || [])].slice(0, 50);
  }
  function creatorStats(id) {
    const c = data.creators.find((x) => x.uuid === id);
    return c ? { code: c.code, discount: c.discount, share: c.share, uses: c.uses || 0, earned: c.earned || 0, revenue: c.revenue || 0, active: c.active !== false,
      supporters: Object.values(data.users).filter((x) => x.creatorCode === c.code).length } : null;
  }

  // ---------- Shop-Pool, Tagesangebot, Lootboxen ----------
  function catalogItems(uuid) {
    const out = [];
    for (const cat of ['capes', 'hats', 'wings', 'pets', 'auras', 'trails', 'icons', 'emotes']) {
      for (const it of itemsOf(cat, uuid)) {
        if (it.own) continue; // eigene Cape-Uploads nicht im Shop/Lootpool
        out.push({ cat, id: it.id, name: it.name, glyph: it.glyph || null, animated: !!it.animated, price: priceOf(cat, it.id), rarity: rarityOf(cat, it.id), vipOnly: vipOnly(cat, it.id) });
      }
    }
    return out;
  }
  function seededRnd(seed) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
    return () => { h += 0x6D2B79F5; let t = h >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // Jeden Tag eine andere Auswahl, nie alles. Deterministisch pro Datum.
  function dailyShop(uuid) {
    const day = today();
    const rnd = seededRnd('granit-shop-' + day);
    const pool = catalogItems(uuid).filter((x) => x.price > 0 && !x.vipOnly);
    const arr = pool.map((x) => ({ x, k: rnd() })).sort((a, b) => a.k - b.k).map((o) => o.x);
    const perR = { common: 4, uncommon: 3, rare: 2, epic: 2, legendary: 1 };
    const cnt = {}; const picked = [];
    for (const x of arr) { cnt[x.rarity] = cnt[x.rarity] || 0; if (cnt[x.rarity] < (perR[x.rarity] || 0)) { picked.push(x); cnt[x.rarity]++; } if (picked.length >= 10) break; }
    return { day, items: picked };
  }
  function msUntilMidnight() { const d = new Date(); const n = new Date(d); n.setHours(24, 0, 0, 0); return n - d; }
  function openBox(u, uuid, boxId) {
    const box = LOOTBOXES.find((b) => b.id === boxId);
    if (!box) throw new Error('Unbekannte Kiste');
    const entries = Object.entries(box.weights);
    const total = entries.reduce((a, [, w]) => a + w, 0);
    let r = Math.random() * total, rarity = 'common';
    for (const [rar, w] of entries) { r -= w; if (r <= 0) { rarity = rar; break; } }
    const ownedNot = (x) => !owns(u, x.cat, x.id, uuid);
    const poolFor = (rar) => catalogItems(uuid).filter((x) => x.price > 0 && !x.vipOnly && x.rarity === rar && ownedNot(x));
    let pool = poolFor(rarity);
    if (!pool.length) { // alles aus der Stufe schon da: naechste Stufen absuchen
      const idx = RARITY_ORDER.indexOf(rarity);
      for (let d = 1; d < RARITY_ORDER.length && !pool.length; d++) {
        for (const j of [idx - d, idx + d]) { if (RARITY_ORDER[j]) { const pp = poolFor(RARITY_ORDER[j]); if (pp.length) { pool = pp; rarity = RARITY_ORDER[j]; break; } } }
      }
    }
    if (!pool.length) { const back = Math.round(box.price * 0.6); u.coins += back; return { box: box.id, boxName: box.name, rarity, coins: back, item: null }; }
    const got = pool[Math.floor(Math.random() * pool.length)];
    if (got.cat === 'emotes') u.emotes.push(got.id); else u.owned[got.cat].push(got.id);
    return { box: box.id, boxName: box.name, rarity, item: { category: got.cat, categoryName: CAT_NAMES[got.cat], id: got.id, name: got.name, glyph: got.glyph, animated: got.animated, rarity: got.rarity } };
  }

  // Was jemand wirklich besitzt (inkl. kostenloser, limitierter und Team-Sachen) – fuer die Cosmetics-Seite.
  function wardrobe(uuid) {
    const u = user(uuid); if (!u) return {};
    const out = {};
    const sources = { capes: listCapes().map((c) => c.id), hats: (CATALOG.hats || []).map((i) => i.id),
      wings: (CATALOG.wings || []).map((i) => i.id), pets: (CATALOG.pets || []).map((i) => i.id),
      auras: (CATALOG.auras || []).map((i) => i.id), trails: (CATALOG.trails || []).map((i) => i.id),
      icons: ICONS.map((i) => i.id), emotes: EMOTES.map((e) => e.id) };
    for (const [cat, ids] of Object.entries(sources)) out[cat] = ids.filter((id) => owns(u, cat, id, uuid));
    for (const up of data.capeUploads) if (up.uuid === uuid && up.status === 'approved' && !out.capes.includes(up.id)) out.capes.push(up.id);
    return out;
  }

  let meExtra = null, plushOf = null, beltOf = null;
  function me(id) {
    const u = user(id);
    const extra = meExtra ? meExtra(id) : {};
    const r = roleOf(id);
    return {
      uuid: id, name: u.name, coins: u.coins,
      vip: { active: vipActive(u), lifetime: !!(u.vip && u.vip.lifetime), until: u.vip && !u.vip.lifetime ? u.vip.until || null : null, prices: VIP_PRICES },
      role: r, roleName: r ? ROLE_NAMES[r] : null, perms: r ? PERMS[r] : [], admin: !!r && PERMS[r].includes('roles'),
      daily: dailyState(u),
      online: { stepMs: ONLINE_STEP_MS, progressMs: u.onlineMs, reward: Math.round(ONLINE_REWARD * (vipActive(u) ? VIP_ONLINE_BONUS : 1)) },
      icon: u.icon, iconGlyph: iconGlyph(u), custom: u.custom, colors: COLORS,
      showServer: u.showServer !== false,
      friendRequests: u.friendIn.length,
      season: { current: data.season, intro: (u.seenSeasonIntro || 0) < data.season },
      pass: passState(u),
      challenges: weekState(u),
      wardrobe: wardrobe(id),
      creator: creatorPublic(supportOf(u)), creatorStats: creatorStats(id),
      ...extra,
    };
  }

  // ---------- Online-Zeit (wird vom Heartbeat aufgerufen) ----------
  function onlineTick(id, server) {
    const u = user(id);
    if (!u) return null;
    const now = Date.now();
    const gap = now - (u.lastBeat || now);
    u.lastBeat = now;
    if (gap > 0) u.onlineMs += Math.min(gap, 2 * 60 * 1000); // Luecken (Spiel zu) zaehlen nicht
    if (gap > 0) { const add = Math.min(gap, 2 * 60 * 1000); u.playMs = (u.playMs || 0) + add; weekTrack(u, 'ms', add); } // fuer die Bestenliste + Wochen-Challenge
    let earned = 0;
    while (u.onlineMs >= ONLINE_STEP_MS) {
      u.onlineMs -= ONLINE_STEP_MS;
      const c = Math.round(ONLINE_REWARD * (vipActive(u) ? VIP_ONLINE_BONUS : 1));
      u.coins += c; earned += c;
      addPassXp(u, c); weekTrack(u, 'coins', c); // Battle-Pass-XP + Wochen-Challenge
    }
    if (server !== undefined) {
      const s = String(server || '').slice(0, 80);
      if (s) servers.set(id, { address: s, at: now }); else servers.delete(id);
    }
    save();
    return { coins: u.coins, earned, progressMs: u.onlineMs, stepMs: ONLINE_STEP_MS };
  }
  function startSession(id) {
    const u = user(id);
    if (u) { u.lastBeat = Date.now(); save(); }
  }

  // ---------- Freunde ----------
  function friendEntry(fid, viewer) {
    const f = user(fid);
    if (!f) return null;
    const online = isOnline(fid);
    const srv = servers.get(fid);
    const showServer = f.showServer !== false && online && srv && Date.now() - srv.at < 5 * 60 * 1000;
    const pres = presence(fid);
    const world = relay && viewer ? relay.roomFor(viewer, fid) : null;
    return { world, uuid: fid, name: f.name || '?', online, presence: pres, status: world ? `Spielt in „${world.world}“ – du kannst beitreten` : pres === 'launcher' ? 'Im Launcher' : pres === 'game' ? (showServer ? `Spielt auf ${srv.address}` : 'Im Spiel') : 'Offline', lastSeen: lastSeen.get(fid) || null, server: showServer ? srv.address : null, ...publicInfo(fid) };
  }
  function unlink(a, b) {
    const ua = user(a), ub = user(b);
    if (ua) for (const k of ['friends', 'friendIn', 'friendOut']) ua[k] = ua[k].filter((x) => x !== b);
    if (ub) for (const k of ['friends', 'friendIn', 'friendOut']) ub[k] = ub[k].filter((x) => x !== a);
  }

  // ---------- Routen ----------

  // ---------- Eigene Capes (PNG hochladen, Team prueft vorher) ----------
  if (!Array.isArray(data.capeUploads)) data.capeUploads = [];
  const UPLOAD_DIR = path.join(process.env.CAPES_DIR || path.join(__dirname, 'capes'), 'uploads');
  const MAX_OWN_CAPES = 5;
  function ownsUpload(uuid, id) {
    return data.capeUploads.some((x) => x.id === id && x.uuid === uuid && x.status === 'approved');
  }
  function pngInfo(buf) {
    if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47 || buf.toString('ascii', 12, 16) !== 'IHDR') return null;
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  }
  function readRaw(req, limit) {
    return new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('zu groß')); req.destroy(); return; } chunks.push(c); });
      req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new Error('ungültiges JSON')); } });
      req.on('error', reject);
    });
  }
  function uploadView(x, withImage) {
    const v = { id: x.id, title: x.title, status: x.status, reason: x.reason || null, at: x.at, uuid: x.uuid, name: x.name, w: x.w, h: x.h };
    if (withImage) { try { v.image = 'data:image/png;base64,' + fs.readFileSync(path.join(UPLOAD_DIR, x.id + '.png')).toString('base64'); } catch { v.image = null; } }
    return v;
  }


  // ---------- Discord-Verknuepfung per /verify-Code ----------
  // Der Bot laeuft auf demselben Rechner und liest den Schluessel aus .bot_key (wird hier automatisch erzeugt).
  const BOT_KEY_FILE = process.env.BOT_KEY_FILE || path.join(path.dirname(process.env.DATA_FILE || path.join(__dirname, 'data.json')), '.bot_key');
  let BOT_KEY = process.env.BOT_KEY || '';
  if (!BOT_KEY) {
    try { BOT_KEY = fs.readFileSync(BOT_KEY_FILE, 'utf8').trim(); } catch { /* neu */ }
    if (!BOT_KEY) { BOT_KEY = crypto.randomBytes(24).toString('hex'); try { fs.writeFileSync(BOT_KEY_FILE, BOT_KEY, { mode: 0o600 }); } catch { /* egal */ } }
  }
  const verifyCodes = new Map(); // code -> { discordId, discordName, at, uuid }
  const CODE_TTL = 10 * 60 * 1000;
  function isBot(req) {
    const h = String(req.headers['x-granit-bot'] || '');
    return !!BOT_KEY && h.length === BOT_KEY.length && crypto.timingSafeEqual(Buffer.from(h), Buffer.from(BOT_KEY));
  }
  function discordRoles(id) {
    const u = user(id);
    if (!u) return [];
    const r = [];
    const role = roleOf(id);
    if (role) r.push(role);
    if (vipActive(u)) r.push('vip');
    if (data.creators.some((c) => c.uuid === id && c.active !== false)) r.push('creator');
    return r;
  }
  function newVerifyCode() {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let c;
    do { c = Array.from(crypto.randomBytes(6), (b) => A[b % A.length]).join(''); } while (verifyCodes.has(c));
    return c;
  }


  // ---------- Adventskalender (1.–24. Dezember, Zeitzone Berlin) ----------
  const berlinDate = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }); // JJJJ-MM-TT
  function adventToday() {
    const [y, m, d] = berlinDate().split('-').map(Number);
    return { year: y, day: m === 12 && d <= 24 ? d : m === 12 ? 25 : 0 };
  }
  const ADVENT_SPECIAL = { 6: 'Nikolaus', 24: 'Heiligabend' };
  // Jedes Tuerchen: 50 Coins, Heiligabend: 150 Coins (Vorschlag aus der Community)
  function adventGift(u, uuid, day) {
    return [giveCoins(u, day === 24 ? 150 : 50)];
  }
  function adventState(u) {
    const { year, day } = adventToday();
    if (!u.advent || u.advent.year !== year) u.advent = { year, opened: {} };
    const doors = [];
    for (let d = 1; d <= 24; d++) {
      const o = u.advent.opened[d];
      doors.push({ day: d, opened: !!o, text: o ? o.text : null, open: !o && day >= d && day <= 24, locked: day < d, special: ADVENT_SPECIAL[d] || null });
    }
    return { active: day >= 1 && day <= 24, today: day, year, doors, openable: doors.filter((x) => x.open).length };
  }

  async function route(req, res, p) {
    const M = req.method;
    const needUser = () => { const id = auth(req); return id && data.users[id] ? id : null; };


    // Freigegebene eigene Capes ausliefern (Mod laedt /capes/<id>.png)
    const upm = p.match(/^\/capes\/(u-[a-z0-9]+)\.png$/);
    if (M === 'GET' && upm) {
      const up = data.capeUploads.find((x) => x.id === upm[1] && x.status === 'approved');
      if (!up) return send(res, 404, { error: 'Nicht gefunden' }), true;
      try { return send(res, 200, fs.readFileSync(path.join(UPLOAD_DIR, up.id + '.png')), { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=300' }), true; }
      catch { return send(res, 404, { error: 'Nicht gefunden' }), true; }
    }
    if (p === '/api/me/capes' || p.startsWith('/api/me/capes/')) {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const mine = () => data.capeUploads.filter((x) => x.uuid === id);
      if (M === 'GET' && p === '/api/me/capes') return send(res, 200, { uploads: mine().map((x) => uploadView(x, true)), max: MAX_OWN_CAPES }), true;
      if (M === 'POST' && p === '/api/me/capes') {
        let b;
        try { b = await readRaw(req, 1.5 * 1024 * 1024); } catch (e) { return send(res, 413, { error: 'Bild ist zu groß (max. 1 MB)' }), true; }
        const title = String(b.title || '').replace(/[^\p{L}\p{N} _\-!.]/gu, '').trim().slice(0, 24);
        if (title.length < 2) return send(res, 400, { error: 'Gib dem Cape einen Namen (mind. 2 Zeichen)' }), true;
        const b64 = String(b.png || '').replace(/^data:image\/png;base64,/, '');
        const buf = Buffer.from(b64, 'base64');
        if (buf.length > 1024 * 1024) return send(res, 413, { error: 'Bild ist zu groß (max. 1 MB)' }), true;
        const info = pngInfo(buf);
        if (!info) return send(res, 400, { error: 'Das ist kein PNG-Bild' }), true;
        if (![64, 128, 256, 512, 1024].includes(info.w) || info.h !== info.w / 2) return send(res, 400, { error: `Cape-Bilder müssen 64×32, 128×64, 256×128, 512×256 oder 1024×512 groß sein (deins: ${info.w}×${info.h})` }), true;
        if (mine().some((x) => x.status === 'pending')) return send(res, 400, { error: 'Du hast schon ein Cape in Prüfung – warte bitte, bis das Team es angesehen hat' }), true;
        if (mine().filter((x) => x.status === 'approved').length >= MAX_OWN_CAPES) return send(res, 400, { error: `Du hast schon ${MAX_OWN_CAPES} eigene Capes – lösche erst eins` }), true;
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
        const up = { id: 'u-' + crypto.randomBytes(5).toString('hex'), uuid: id, name: user(id).name || '?', title, status: 'pending', at: Date.now(), w: info.w, h: info.h };
        fs.writeFileSync(path.join(UPLOAD_DIR, up.id + '.png'), buf);
        data.capeUploads.push(up); save();
        return send(res, 200, { ok: true, upload: uploadView(up, false), message: 'Hochgeladen! Das Team prüft dein Cape – danach findest du es bei deinen Capes.' }), true;
      }
      const dm = p.match(/^\/api\/me\/capes\/(u-[a-z0-9]+)$/);
      if (M === 'DELETE' && dm) {
        const up = data.capeUploads.find((x) => x.id === dm[1] && x.uuid === id);
        if (!up) return send(res, 404, { error: 'Nicht gefunden' }), true;
        data.capeUploads = data.capeUploads.filter((x) => x !== up);
        try { fs.unlinkSync(path.join(UPLOAD_DIR, up.id + '.png')); } catch {}
        if (user(id).cape === up.id) user(id).cape = null;
        save();
        return send(res, 200, { ok: true }), true;
      }
    }
    if (p === '/api/admin/capes' || p.startsWith('/api/admin/capes/')) {
      if (!can(req, 'capes')) return send(res, 403, { error: 'Kein Zugriff auf Cape-Prüfung' }), true;
      if (M === 'GET' && p === '/api/admin/capes') {
        const pending = data.capeUploads.filter((x) => x.status === 'pending').map((x) => uploadView(x, true));
        const recent = data.capeUploads.filter((x) => x.status !== 'pending').sort((a, b) => (b.decidedAt || 0) - (a.decidedAt || 0)).slice(0, 20).map((x) => ({ ...uploadView(x, false), by: x.by || null }));
        return send(res, 200, { pending, recent }), true;
      }
      const am = p.match(/^\/api\/admin\/capes\/(u-[a-z0-9]+)$/);
      if (M === 'POST' && am) {
        const b = await readBody(req);
        const up = data.capeUploads.find((x) => x.id === am[1]);
        if (!up) return send(res, 404, { error: 'Nicht gefunden' }), true;
        if (b.action !== 'approve' && b.action !== 'reject') return send(res, 400, { error: 'action: approve oder reject' }), true;
        const reviewer = auth(req);
        up.status = b.action === 'approve' ? 'approved' : 'rejected';
        up.reason = b.action === 'reject' ? String(b.reason || '').slice(0, 120) || 'Passt nicht zu den Regeln' : null;
        up.decidedAt = Date.now(); up.by = reviewer ? (user(reviewer) && user(reviewer).name) || '?' : 'Admin-Key';
        if (up.status === 'rejected') { try { fs.unlinkSync(path.join(UPLOAD_DIR, up.id + '.png')); } catch {} const o = user(up.uuid); if (o && o.cape === up.id) o.cape = null; }
        save();
        return send(res, 200, { ok: true, upload: uploadView(up, false) }), true;
      }
    }




    if (p === '/api/advent' || p === '/api/advent/open') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      if (M === 'GET' && p === '/api/advent') return send(res, 200, adventState(u)), true;
      if (M === 'POST' && p === '/api/advent/open') {
        const b = await readBody(req);
        const st = adventState(u);
        const d = Math.round(Number(b.day) || st.today);
        const door = st.doors.find((x) => x.day === d);
        if (!st.active || !door) return send(res, 400, { error: 'Der Adventskalender ist nur vom 1. bis 24. Dezember offen' }), true;
        if (door.opened) return send(res, 400, { error: 'Dieses Türchen ist schon offen' }), true;
        if (door.locked) return send(res, 400, { error: `Türchen ${d} geht erst am ${d}. Dezember auf` }), true;
        const items = adventGift(u, id, d);
        const text = items.map(describe).join(' · ');
        u.advent.opened[d] = { at: Date.now(), text, items };
        save();
        console.log(`[advent] ${u.name} öffnet Türchen ${d}: ${text}`);
        return send(res, 200, { ok: true, day: d, items, text, coins: u.coins, advent: adventState(u) }), true;
      }
    }

    // --- Discord-Bot ---
    if (p.startsWith('/api/discord/bot/')) {
      if (!isBot(req)) return send(res, 403, { error: 'Kein Zugriff' }), true;
      const now = Date.now();
      for (const [k, v] of verifyCodes) if (now - v.at > CODE_TTL) verifyCodes.delete(k);
      if (M === 'POST' && p === '/api/discord/bot/code') {
        const b = await readBody(req);
        const did = String(b.discordId || '');
        if (!/^\d{5,25}$/.test(did)) return send(res, 400, { error: 'discordId fehlt' }), true;
        for (const [k, v] of verifyCodes) if (v.discordId === did) verifyCodes.delete(k);
        const code = newVerifyCode();
        verifyCodes.set(code, { discordId: did, discordName: String(b.discordName || '').slice(0, 40), at: now });
        const already = Object.keys(data.users).find((k) => data.users[k].discord && data.users[k].discord.id === did);
        return send(res, 200, { code, expiresIn: CODE_TTL / 1000, linkedTo: already ? data.users[already].name || null : null }), true;
      }
      const cm = p.match(/^\/api\/discord\/bot\/code\/([A-Z0-9]{6})$/);
      if (M === 'GET' && cm) {
        const v = verifyCodes.get(cm[1]);
        if (!v) return send(res, 200, { status: 'expired' }), true;
        if (!v.uuid) return send(res, 200, { status: 'waiting' }), true;
        verifyCodes.delete(cm[1]);
        return send(res, 200, { status: 'linked', name: user(v.uuid) ? user(v.uuid).name : null, roles: discordRoles(v.uuid) }), true;
      }
      if (M === 'GET' && p === '/api/discord/bot/links') {
        const links = Object.entries(data.users).filter(([, u]) => u.discord && u.discord.id && u.discord.verified)
          .map(([id, u]) => ({ discordId: u.discord.id, name: u.name || null, roles: discordRoles(id) }));
        return send(res, 200, { links }), true;
      }
      return send(res, 404, { error: 'Nicht gefunden' }), true;
    }
    if (p === '/api/me/discord') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = data.users[id];
      if (M === 'GET') return send(res, 200, { discord: u.discord && u.discord.verified ? { name: u.discord.name } : null, roles: discordRoles(id) }), true;
      if (M === 'POST') {
        const b = await readBody(req);
        const code = String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const v = verifyCodes.get(code);
        if (!v || Date.now() - v.at > CODE_TTL || v.uuid) return send(res, 400, { error: 'Code ungültig oder abgelaufen – schreib im Discord nochmal /verify' }), true;
        for (const other of Object.values(data.users)) if (other !== u && other.discord && other.discord.id === v.discordId) other.discord = null;
        u.discord = { id: v.discordId, name: v.discordName || 'Discord', verified: true, at: Date.now() };
        v.uuid = id; save();
        console.log(`[discord] ${u.name} verifiziert -> ${v.discordName}`);
        return send(res, 200, { ok: true, discord: { name: u.discord.name }, roles: discordRoles(id) }), true;
      }
      if (M === 'DELETE') { u.discord = null; save(); return send(res, 200, { ok: true }), true; }
    }

    // Bestenliste (Coins, Spielzeit, Login-Serie)
    if (M === 'GET' && p === '/api/leaderboard') {
      const me = auth(req);
      const y = today(Date.now() - DAY), t = today();
      const run = (u) => (u.daily && (u.daily.last === t || u.daily.last === y) ? u.daily.run || u.daily.streak || 0 : 0);
      const all = Object.entries(data.users).filter(([, u]) => u.name && !u.hideLeaderboard).map(([id, raw]) => {
        const u = econ(raw);
        return { uuid: id, name: u.name, coins: u.coins || 0, playMs: u.playMs || 0, streak: run(u), icon: iconGlyph(u), vip: vipActive(u), role: roleOf(id) };
      });
      const board = (key) => {
        const sorted = all.filter((x) => x[key] > 0).sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name));
        const top = sorted.slice(0, 25).map((x, i) => ({ rank: i + 1, ...x }));
        const mi = me ? sorted.findIndex((x) => x.uuid === me) : -1;
        return { top, me: mi >= 0 ? { rank: mi + 1, ...sorted[mi] } : null, total: sorted.length };
      };
      return send(res, 200, { coins: board('coins'), playtime: board('playMs'), streak: board('streak'), at: Date.now() }), true;
    }

    if (M === 'GET' && p === '/api/exclusive-mods') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const vip = vipActive(user(id)) || !!roleOf(id);
      return send(res, 200, { mods: data.exclusiveMods.map(modInfo).map((m) => ({ ...m, locked: m.vipOnly && !vip })) }), true;
    }
    {
      const dm = /^\/api\/exclusive-mods\/([a-z0-9-]+)\/download$/.exec(p);
      if (M === 'GET' && dm) {
        const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
        const m = data.exclusiveMods.find((x) => x.id === dm[1]);
        if (!m || !m.size || !fs.existsSync(modFile(m.id))) return send(res, 404, { error: 'Mod nicht gefunden' }), true;
        if (m.vipOnly && !vipActive(user(id)) && !roleOf(id)) return send(res, 403, { error: 'Nur für VIP' }), true;
        res.writeHead(200, { 'Content-Type': 'application/java-archive', 'Content-Length': m.size, 'Content-Disposition': `attachment; filename="${m.fileName || m.id + '.jar'}"`, 'Access-Control-Allow-Origin': '*' });
        fs.createReadStream(modFile(m.id)).pipe(res);
        return true;
      }
    }

    if (M === 'GET' && p === '/api/me') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      return send(res, 200, me(id)), true;
    }

    // Shop mit Kategorien (alte Clients lesen weiter "emotes")
    if (M === 'GET' && p === '/api/shop') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      const cats = ['emotes', 'capes', 'hats', 'wings', 'pets', 'auras', 'trails', 'icons'].map((cat) => ({
        id: cat, name: CAT_NAMES[cat],
        items: itemsOf(cat, id).filter((it) => !it.own).map((it) => ({ ...it, price: discounted(u, priceOf(cat, it.id)).price, basePrice: priceOf(cat, it.id), owned: owns(u, cat, it.id, id), vipOnly: vipOnly(cat, it.id), teamOnly: teamOnly(cat, it.id), rarity: rarityOf(cat, it.id), equipped: equippedIn(u, cat) === it.id })),
      }));
      const r = roleOf(id);
      return send(res, 200, {
        coins: u.coins, admin: !!r && PERMS[r].includes('roles'), role: r,
        emotes: EMOTES.map((e) => ({ ...e, price: discounted(u, e.price).price, basePrice: e.price, owned: u.emotes.includes(e.id) })),
        categories: cats, vip: { ...me(id).vip, prices: Object.fromEntries(Object.entries(VIP_PRICES).map(([k, v]) => [k, discounted(u, v).price])), basePrices: VIP_PRICES },
        creator: creatorPublic(supportOf(u)),
      }), true;
    }
    if (M === 'POST' && p === '/api/shop/buy') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      const b = await readBody(req);
      const cat = String(b.category || 'emotes');
      const item = String(b.id || '');
      if (cat === 'vip') {
        if (!VIP_PRICES[item]) return send(res, 404, { error: 'Unbekannter VIP-Pass' }), true;
        const { price, creator } = discounted(u, VIP_PRICES[item]);
        if (u.vip && u.vip.lifetime) return send(res, 400, { error: 'Du hast schon VIP auf Lebenszeit' }), true;
        if (u.coins < price) return send(res, 400, { error: `Zu wenig Coins (${u.coins}/${price})` }), true;
        u.coins -= price;
        if (item === 'lifetime') u.vip = { lifetime: true };
        else u.vip = { until: Math.max(Date.now(), (u.vip && u.vip.until) || 0) + 30 * DAY };
        payCreator(creator, u, price, 'VIP ' + item);
        save();
        console.log(`[shop] ${u.name} kauft VIP ${item}`);
        return send(res, 200, { ok: true, coins: u.coins, vip: me(id).vip }), true;
      }
      if (!CAT_NAMES[cat]) return send(res, 400, { error: 'Unbekannte Kategorie' }), true;
      if (!itemsOf(cat, id).some((x) => x.id === item)) return send(res, 404, { error: 'Unbekannter Artikel' }), true;
      if (vipOnly(cat, item)) return send(res, 400, { error: 'Nur mit VIP' }), true;
      if (teamOnly(cat, item)) return send(res, 400, { error: 'Nur für das Team' }), true;
      if (owns(u, cat, item, id)) return send(res, 400, { error: 'Schon gekauft' }), true;
      const { price, creator } = discounted(u, priceOf(cat, item));
      if (u.coins < price) return send(res, 400, { error: `Zu wenig Coins (${u.coins}/${price})` }), true;
      u.coins -= price;
      if (cat === 'emotes') u.emotes.push(item); else u.owned[cat].push(item);
      payCreator(creator, u, price, cat + '/' + item);
      save();
      console.log(`[shop] ${u.name} kauft ${cat}/${item} (${price})`);
      return send(res, 200, { ok: true, coins: u.coins }), true;
    }

    // Tagesangebot: wechselt jeden Tag, zeigt nie alles
    if (M === 'GET' && p === '/api/shop/daily') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      const { day, items } = dailyShop(id);
      const out = items.map((x) => ({ category: x.cat, id: x.id, name: x.name, glyph: x.glyph, animated: x.animated, rarity: x.rarity,
        price: discounted(u, x.price).price, basePrice: x.price, owned: owns(u, x.cat, x.id, id), equipped: equippedIn(u, x.cat) === x.id }));
      const boxes = LOOTBOXES.map((b) => ({ id: b.id, name: b.name, price: discounted(u, b.price).price, basePrice: b.price,
        odds: Object.fromEntries(Object.entries(b.weights).map(([k, v]) => [k, Math.round(v / Object.values(b.weights).reduce((a, c) => a + c, 0) * 1000) / 10])) }));
      const r = roleOf(id);
      return send(res, 200, { coins: u.coins, day, resetsIn: msUntilMidnight(), items: out, boxes,
        rarityNames: RARITY_NAMES, rarityOrder: RARITY_ORDER,
        vip: { ...me(id).vip, prices: Object.fromEntries(Object.entries(VIP_PRICES).map(([k, v]) => [k, discounted(u, v).price])), basePrices: VIP_PRICES },
        creator: creatorPublic(supportOf(u)), admin: !!r && PERMS[r].includes('roles') }), true;
    }
    // Lootbox oeffnen
    if (M === 'POST' && p === '/api/shop/lootbox') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      const b = await readBody(req);
      const box = LOOTBOXES.find((x) => x.id === String(b.id || ''));
      if (!box) return send(res, 404, { error: 'Unbekannte Kiste' }), true;
      const { price, creator } = discounted(u, box.price);
      if (u.coins < price) return send(res, 400, { error: `Zu wenig Coins (${u.coins}/${price})` }), true;
      u.coins -= price;
      const result = openBox(u, id, box.id);
      payCreator(creator, u, price, 'lootbox/' + box.id);
      save();
      console.log(`[shop] ${u.name} oeffnet ${box.id} -> ${result.item ? result.item.category + '/' + result.item.id + ' (' + result.rarity + ')' : '+' + result.coins + ' Coins'}`);
      return send(res, 200, { ok: true, coins: u.coins, result }), true;
    }
    // Season-Intro gesehen
    if (M === 'POST' && p === '/api/me/season/seen') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id); u.seenSeasonIntro = data.season; save();
      return send(res, 200, { ok: true }), true;
    }

    // Cosmetics anlegen: nur Gekauftes
    if (M === 'POST' && p === '/api/cosmetics') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      const b = await readBody(req);
      for (const [slot, cat] of Object.entries(SLOT_CAT)) {
        if (!(slot in b)) continue;
        const value = String(b[slot] || '');
        if (value) {
          // Besessene (auch limitierte/gesperrte) Items darf man weiter tragen, auch wenn sie nicht mehr im Angebot sind.
          if (!owns(u, cat, value, id) && !itemsOf(cat, id).some((x) => x.id === value)) return send(res, 400, { error: `Unbekannt: ${slot} ${value}` }), true;
          if (!owns(u, cat, value, id)) return send(res, 403, { error: teamOnly(cat, value) ? 'Nur für das Granit-Team' : `Noch nicht gekauft – im Shop für ${priceOf(cat, value)} Coins` }), true;
        }
        u[slot] = value || null;
      }
      save();
      return send(res, 200, { ok: true, cape: u.cape || null, hat: u.hat || null, wings: u.wings || null, pet: u.pet || null, aura: u.aura || null, trail: u.trail || null }), true;
    }

    if (M === 'POST' && p === '/api/daily/claim') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      const st = dailyState(u);
      if (st.claimedToday) return send(res, 400, { error: 'Heute schon abgeholt – morgen gibt es mehr!' }), true;
      const day = st.nextDay;
      // Zufaellige Tagesbelohnung: 50 % bis 180 % der Coins des Tages, dazu ein ausgelostes Extra
      const amount = Math.max(50, Math.round((st.rewards[day - 1] * (0.5 + Math.random() * 1.3)) / 10) * 10);
      const items = [giveCoins(u, amount)];
      let bonus = null;
      const roll = Math.random();
      if (day === 7) bonus = mysteryBox(u, id, true);
      else if (roll < 0.40) bonus = null;
      else if (roll < 0.58) bonus = mysteryBox(u, id, false);
      else if (roll < 0.74) bonus = giveEmote(u) || giveCoins(u, 150);
      else if (roll < 0.88) bonus = giveCosmetic(u, id) || giveCoins(u, 300);
      else if (roll < 0.94) bonus = giveVip(u, 1) || giveCoins(u, 300);
      else bonus = giveCoins(u, 500 + Math.floor(Math.random() * 6) * 100); // Glückstreffer
      if (bonus) items.push(bonus);
      addPassXp(u, amount); weekTrack(u, 'coins', amount); weekTrack(u, 'daily', 1); // Battle-Pass + Wochen-Challenge
      const text = items.map(describe).join(' · ');
      const prevRun = u.daily.last === today(Date.now() - DAY) ? (u.daily.run || u.daily.streak || 0) : 0;
      u.daily = { streak: day, run: prevRun + 1, best: Math.max(u.daily.best || 0, prevRun + 1), last: today(), lastReward: { day, text, items } };
      save();
      return send(res, 200, { ok: true, day, amount, coins: u.coins, items, text, vip: vipActive(u), daily: dailyState(u) }), true;
    }

    // ---- Season 2: Battle Pass ----
    if (M === 'GET' && p === '/api/pass') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      return send(res, 200, passState(user(id))), true;
    }
    if (M === 'POST' && p === '/api/pass/claim') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      const b = await readBody(req);
      const level = Math.round(Number(b.level) || 0);
      const track = b.track === 'prem' ? 'prem' : 'free';
      if (level < 1 || level > PASS_MAX) return send(res, 400, { error: 'Ungültige Stufe' }), true;
      const p2 = ensurePass(u);
      if (passLevel(p2.xp) < level) return send(res, 400, { error: 'Stufe noch nicht erreicht' }), true;
      if (track === 'prem' && !vipActive(u)) return send(res, 403, { error: 'Premium-Belohnungen nur mit VIP' }), true;
      const claimed = track === 'prem' ? p2.cp : p2.cf;
      if (claimed.includes(level)) return send(res, 400, { error: 'Schon abgeholt' }), true;
      const got = grantReward(u, id, passReward(level)[track]);
      claimed.push(level);
      save();
      return send(res, 200, { ok: true, reward: got, text: describe(got), coins: u.coins, pass: passState(u) }), true;
    }
    // ---- Season 2: Wochen-Challenges ----
    if (M === 'GET' && p === '/api/challenges') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      return send(res, 200, weekState(user(id))), true;
    }
    if (M === 'POST' && p === '/api/challenges/claim') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      const b = await readBody(req);
      const cid = String(b.id || '');
      const w = ensureWeek(u);
      const c = weekPicks().map((i) => WEEK_POOL[i]).find((x) => x.id === cid);
      if (!c) return send(res, 404, { error: 'Challenge nicht aktiv' }), true;
      const have = c.metric === 'ms' ? w.ms : c.metric === 'coins' ? w.coins : w.daily;
      if (have < c.goal) return send(res, 400, { error: 'Noch nicht geschafft' }), true;
      if (w.done.includes(cid)) return send(res, 400, { error: 'Schon abgeholt' }), true;
      giveCoins(u, c.coins); addPassXp(u, c.xp); w.done.push(cid);
      save();
      return send(res, 200, { ok: true, coins: u.coins, reward: { coins: c.coins, xp: c.xp }, challenges: weekState(u), pass: passState(u) }), true;
    }

    if (M === 'POST' && p === '/api/me/icon') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      const b = await readBody(req);
      const icon = String(b.icon || 'pickaxe');
      if (!ICONS.some((i) => i.id === icon)) return send(res, 404, { error: 'Unbekanntes Logo' }), true;
      if (!owns(u, 'icons', icon)) return send(res, 403, { error: vipOnly('icons', icon) ? 'Nur mit VIP' : 'Noch nicht gekauft' }), true;
      u.icon = icon; u.iconChosen = true; save();
      return send(res, 200, { ok: true, icon, iconGlyph: iconGlyph(u) }), true;
    }
    if (M === 'POST' && p === '/api/me/custom') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      const b = await readBody(req);
      for (const k of ['hatColor', 'wingsColor']) {
        if (!(k in b)) continue;
        const c = String(b[k] || '');
        if (c && !/^#[0-9A-Fa-f]{6}$/.test(c)) return send(res, 400, { error: 'Ungültige Farbe' }), true;
        u.custom[k] = c || null;
      }
      if ('petName' in b) u.custom.petName = String(b.petName || '').replace(/[§\n\r]/g, '').trim().slice(0, 20) || null;
      if ('showServer' in b) u.showServer = !!b.showServer;
      save();
      return send(res, 200, { ok: true, custom: u.custom, showServer: u.showServer !== false }), true;
    }

    // ---- Rüstungsständer mit Skin, Cosmetics und Pose (für alle Granit-Spieler sichtbar) ----
    if (!data.stands || typeof data.stands !== 'object') data.stands = {};
    const serverKey = (x) => String(x || '').toLowerCase().trim().slice(0, 100);
    if (M === 'GET' && p === '/api/stands') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const key = serverKey(new URL(req.url, 'http://x').searchParams.get('server'));
      return send(res, 200, { stands: (key && data.stands[key]) || {} }), true;
    }
    if (M === 'POST' && p === '/api/stands') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      const b = await readBody(req);
      const key = serverKey(b.server);
      const sid = String(b.uuid || '').toLowerCase();
      if (!key || !/^[0-9a-f-]{32,36}$/.test(sid)) return send(res, 400, { error: 'Ungültiger Rüstungsständer' }), true;
      const list = data.stands[key] || (data.stands[key] = {});
      const old = list[sid];
      const team = !!roleOf(id);
      if (old && old.owner !== id && !team) return send(res, 403, { error: `Den Ständer hat ${old.ownerName} eingerichtet` }), true;
      if (b.remove) {
        delete list[sid];
        if (!Object.keys(list).length) delete data.stands[key];
        save();
        return send(res, 200, { ok: true, removed: true }), true;
      }
      const mine = Object.values(data.stands).reduce((n, l) => n + Object.values(l).filter((x) => x.owner === id).length, 0);
      if (!old && mine >= 100) return send(res, 400, { error: 'Du hast schon 100 Ständer eingerichtet' }), true;
      // Nur Cosmetics, die man selbst besitzt
      const cos = {};
      const slots = { cape: 'capes', hat: 'hats', wings: 'wings' };
      for (const [slot, cat] of Object.entries(slots)) {
        const v = b.cosmetics && b.cosmetics[slot] ? String(b.cosmetics[slot]) : '';
        if (!v) continue;
        if (!itemsOf(cat, id).some((x) => x.id === v) || !owns(u, cat, v, id)) return send(res, 403, { error: `${CAT_NAMES[cat]}: „${v}“ gehört dir nicht` }), true;
        cos[slot] = v;
      }
      const angle = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.round(((n % 360) + 540) % 360 - 180) : 0; };
      const pose = {};
      for (const part of ['head', 'body', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg']) {
        const a = b.pose && Array.isArray(b.pose[part]) ? b.pose[part] : [0, 0, 0];
        pose[part] = [angle(a[0]), angle(a[1]), angle(a[2])];
      }
      const skin = String(b.skin || u.name || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
      let model = null;
      if (b.model) {
        const mm = data.models && data.models[String(b.model)];
        if (!mm) return send(res, 400, { error: 'Das 3D-Model gibt es nicht (mehr)' }), true;
        if (mm.owner !== id && !team) return send(res, 403, { error: 'Nur eigene 3D-Models' }), true;
        if (!(u.ext && u.ext.stand3d) || !(vipActive(u) || team)) return send(res, 403, { error: 'Erweiterung „3D-Models“ ist aus (nur VIP & Team)' }), true;
        model = { id: String(b.model), scale: Math.max(0.1, Math.min(8, Number(b.modelScale) || 1)), rot: (((Number(b.modelRot) || 0) % 360) + 360) % 360, y: Math.max(-32, Math.min(32, Number(b.modelY) || 0)) };
      }
      list[sid] = { owner: old ? old.owner : id, ownerName: old ? old.ownerName : u.name, skin, slim: !!b.slim, cosmetics: cos, pose, model, updatedAt: Date.now() };
      save();
      return send(res, 200, { ok: true, stand: list[sid] }), true;
    }

    // ---- Creator-Code ----
    {
      const cm = /^\/api\/creator\/([A-Za-z0-9_-]{1,20})$/.exec(p);
      if (M === 'GET' && cm) {
        const c = findCreator(cm[1]);
        if (!c) return send(res, 404, { error: 'Diesen Creator-Code gibt es nicht' }), true;
        return send(res, 200, creatorPublic(c)), true;
      }
    }
    if (M === 'POST' && p === '/api/me/creator') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      const b = await readBody(req);
      if (!b.code) { u.creatorCode = null; save(); return send(res, 200, { ok: true, creator: null }), true; }
      const c = findCreator(b.code);
      if (!c) return send(res, 404, { error: 'Diesen Creator-Code gibt es nicht' }), true;
      if (c.uuid === id) return send(res, 400, { error: 'Deinen eigenen Code kannst du nicht nutzen' }), true;
      u.creatorCode = c.code; save();
      return send(res, 200, { ok: true, creator: creatorPublic(c) }), true;
    }

    // ---- Freunde ----
    if (M === 'GET' && p === '/api/friends') {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      const friends = u.friends.map((f) => friendEntry(f, id)).filter(Boolean)
        .sort((a, b) => (b.online - a.online) || a.name.localeCompare(b.name));
      const small = (f) => { const x = user(f); return x ? { uuid: f, name: x.name || '?' } : null; };
      return send(res, 200, { friends, incoming: u.friendIn.map(small).filter(Boolean), outgoing: u.friendOut.map(small).filter(Boolean) }), true;
    }
    if (M === 'POST' && p.startsWith('/api/friends/')) {
      const id = needUser(); if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      const b = await readBody(req);
      const action = p.slice('/api/friends/'.length);
      const other = findUser(b.name || b.uuid);
      if (!other) return send(res, 404, { error: 'Spieler nicht gefunden – er muss Granit schon einmal genutzt haben' }), true;
      if (other === id) return send(res, 400, { error: 'Das bist du selbst' }), true;
      const o = user(other);
      if (action === 'add') {
        if (u.friends.includes(other)) return send(res, 400, { error: `${o.name} ist schon dein Freund` }), true;
        if (u.friends.length >= MAX_FRIENDS) return send(res, 400, { error: 'Freundesliste ist voll' }), true;
        if (u.friendIn.includes(other)) { // Gegenseitig -> sofort Freunde
          unlink(id, other); u.friends.push(other); o.friends.push(id); save();
          return send(res, 200, { ok: true, status: 'friends', name: o.name }), true;
        }
        if (!u.friendOut.includes(other)) u.friendOut.push(other);
        if (!o.friendIn.includes(id)) o.friendIn.push(id);
        save();
        return send(res, 200, { ok: true, status: 'sent', name: o.name }), true;
      }
      if (action === 'accept') {
        if (!u.friendIn.includes(other)) return send(res, 400, { error: 'Keine Anfrage von diesem Spieler' }), true;
        unlink(id, other); u.friends.push(other); o.friends.push(id); save();
        return send(res, 200, { ok: true, status: 'friends', name: o.name }), true;
      }
      if (action === 'decline' || action === 'remove' || action === 'cancel') {
        unlink(id, other); save();
        return send(res, 200, { ok: true, status: 'removed', name: o.name }), true;
      }
      return send(res, 404, { error: 'Unbekannte Aktion' }), true;
    }

    // ---- Team / Admin ----
    if (p.startsWith('/api/admin/') && p !== '/api/admin/check') {
      const now = Date.now();
      const actor = auth(req);
      const actorRole = actor ? roleOf(actor) : (ADMIN_KEY && req.headers.authorization === `Bearer ${ADMIN_KEY}` ? 'owner' : null);
      if (!actorRole) return send(res, 403, { error: 'Kein Zugriff' }), true;
      if (M === 'GET' && p === '/api/admin/users') {
        if (!can(req, 'users')) return send(res, 403, { error: 'Kein Zugriff' }), true;
        const list = Object.keys(data.users).map((uid) => {
          const u = user(uid);
          const r = roleOf(uid);
          return {
            uuid: uid, name: u.name || '?', coins: u.coins, emotes: u.emotes.length, online: isOnline(uid), presence: presence(uid),
            lastSeen: lastSeen.get(uid) || null, discord: u.discord ? u.discord.name : null,
            role: r, roleName: r ? ROLE_NAMES[r] : null, admin: r === 'owner' || r === 'admin', vip: vipActive(u), vipLifetime: !!(u.vip && u.vip.lifetime),
            supporter: !!u.supporter, banned: !!(u.ban && (!u.ban.until || u.ban.until > now)), muted: !!(u.mute && (!u.mute.until || u.mute.until > now)),
          };
        }).sort((a, b) => (b.online - a.online) || a.name.localeCompare(b.name));
        return send(res, 200, { users: list, online: list.filter((x) => x.online).length, total: list.length, myRole: actorRole, perms: PERMS[actorRole] }), true;
      }
      // Creator-Codes verwalten
      if (p === '/api/admin/creators' || p.startsWith('/api/admin/creators/')) {
        if (!can(req, 'creators')) return send(res, 403, { error: 'Nur Admins dürfen Creator verwalten' }), true;
        if (M === 'GET' && p === '/api/admin/creators') {
          return send(res, 200, { creators: data.creators.map((c) => ({ ...c, supporters: Object.values(data.users).filter((x) => x.creatorCode === c.code).length, log: (c.log || []).slice(0, 15) })) }), true;
        }
        if (M === 'POST' && p === '/api/admin/creators') {
          const b = await readBody(req);
          const code = normCode(b.code);
          if (code.length < 3) return send(res, 400, { error: 'Code braucht mindestens 3 Zeichen (A–Z, 0–9)' }), true;
          const who = findUser(b.player || b.uuid);
          const old = data.creators.find((x) => x.code === normCode(b.oldCode || b.code));
          if (!who && !old) return send(res, 404, { error: 'Spieler nicht gefunden – er muss Granit schon einmal genutzt haben' }), true;
          if (data.creators.some((x) => x.code === code && x !== old)) return send(res, 400, { error: 'Den Code gibt es schon' }), true;
          const clamp = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
          const c = old || { createdAt: Date.now(), uses: 0, earned: 0, revenue: 0, log: [] };
          if (old && old.code !== code) for (const u of Object.values(data.users)) if (u.creatorCode === old.code) u.creatorCode = code;
          Object.assign(c, { code, discount: clamp(b.discount, 50), share: clamp(b.share, 50), active: b.active !== false });
          if (who) { c.uuid = who; c.name = user(who).name || '?'; }
          if (!old) data.creators.push(c);
          save();
          console.log(`[team] Creator ${c.name}: ${c.code} (${c.discount} % Rabatt, ${c.share} % Anteil)`);
          return send(res, 200, { ok: true, creator: c }), true;
        }
        const dm = /^\/api\/admin\/creators\/([A-Z0-9_-]+)$/.exec(p);
        if (M === 'DELETE' && dm) {
          data.creators = data.creators.filter((x) => x.code !== dm[1]);
          for (const u of Object.values(data.users)) if (u.creatorCode === dm[1]) u.creatorCode = null;
          save();
          return send(res, 200, { ok: true }), true;
        }
      }

      // Exklusive Mods verwalten
      {
        const fm = /^\/api\/admin\/exclusive-mods\/([a-z0-9-]+)\/file$/.exec(p);
        const dm = /^\/api\/admin\/exclusive-mods\/([a-z0-9-]+)$/.exec(p);
        if ((fm && M === 'PUT') || (dm && M === 'DELETE')) {
          if (!can(req, 'mods')) return send(res, 403, { error: 'Nur Admins dürfen Mods verwalten' }), true;
          const m = data.exclusiveMods.find((x) => x.id === (fm || dm)[1]);
          if (!m) return send(res, 404, { error: 'Mod nicht gefunden' }), true;
          if (dm) {
            data.exclusiveMods = data.exclusiveMods.filter((x) => x !== m);
            try { fs.unlinkSync(modFile(m.id)); } catch {}
            save();
            return send(res, 200, { ok: true }), true;
          }
          let buf;
          try { buf = await readRaw(req, MAX_MOD_SIZE); } catch (e) { return send(res, 413, { error: e.message }), true; }
          if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) return send(res, 400, { error: 'Das ist keine .jar-Datei' }), true;
          fs.mkdirSync(MOD_DIR, { recursive: true });
          fs.writeFileSync(modFile(m.id) + '.tmp', buf);
          fs.renameSync(modFile(m.id) + '.tmp', modFile(m.id));
          m.size = buf.length; m.sha1 = crypto.createHash('sha1').update(buf).digest('hex'); m.updatedAt = new Date().toISOString();
          const fn = String(req.headers['x-file-name'] || '').replace(/[^\w.\-+]/g, '').slice(0, 80);
          if (fn.endsWith('.jar')) m.fileName = fn;
          save();
          console.log(`[team] Exklusive Mod hochgeladen: ${m.name} (${Math.round(buf.length / 1024)} KB)`);
          return send(res, 200, { ok: true, mod: modInfo(m) }), true;
        }
      }
      if (M === 'GET' && p === '/api/admin/exclusive-mods') {
        if (!can(req, 'mods')) return send(res, 403, { error: 'Kein Zugriff' }), true;
        return send(res, 200, { mods: data.exclusiveMods.map(modInfo) }), true;
      }
      const body = M === 'POST' ? await readBody(req) : {};
      if (M === 'POST' && p === '/api/admin/exclusive-mods') {
        if (!can(req, 'mods')) return send(res, 403, { error: 'Nur Admins dürfen Mods verwalten' }), true;
        const name = String(body.name || '').trim().slice(0, 60);
        if (!name) return send(res, 400, { error: 'Name fehlt' }), true;
        let m = body.id ? data.exclusiveMods.find((x) => x.id === body.id) : null;
        if (!m) {
          let id = slug(name) || 'mod'; let n = 2;
          while (data.exclusiveMods.some((x) => x.id === id)) id = slug(name) + '-' + n++;
          m = { id, createdAt: new Date().toISOString() };
          data.exclusiveMods.push(m);
        }
        m.name = name;
        m.description = String(body.description || '').trim().slice(0, 300);
        m.mcVersion = String(body.mcVersion || '').trim().slice(0, 40);
        m.version = String(body.version || '').trim().slice(0, 30);
        m.author = String(body.author || '').trim().slice(0, 40);
        m.loader = 'fabric';
        m.vipOnly = !!body.vipOnly;
        save();
        return send(res, 200, { ok: true, mod: modInfo(m) }), true;
      }
      if (M === 'POST' && p === '/api/admin/coins') {
        const full = can(req, 'coins');
        if (!full && !can(req, 'coins_small')) return send(res, 403, { error: 'Kein Zugriff' }), true;
        const tid = findUser(body.target);
        if (!tid) return send(res, 404, { error: 'Spieler nicht gefunden' }), true;
        const u = user(tid);
        const amt = Math.round(Number(body.amount) || 0);
        if (!full && (body.mode === 'set' || amt < 0 || amt > 1000)) return send(res, 403, { error: 'Moderatoren dürfen nur bis zu 1000 Coins geben' }), true;
        u.coins = Math.max(0, body.mode === 'set' ? amt : u.coins + amt);
        save();
        console.log(`[team] Coins ${u.name}: ${u.coins}`);
        return send(res, 200, { ok: true, name: u.name, coins: u.coins }), true;
      }
      if (M === 'POST' && p === '/api/admin/grant') {
        if (!can(req, 'grant')) return send(res, 403, { error: 'Kein Zugriff' }), true;
        const tid = findUser(body.target);
        if (!tid) return send(res, 404, { error: 'Spieler nicht gefunden' }), true;
        const u = user(tid);
        const cat = String(body.category || 'emotes');
        const what = body.emote !== undefined ? body.emote : body.id;
        if (cat === 'all') {
          for (const e of EMOTES) if (!u.emotes.includes(e.id)) u.emotes.push(e.id);
          for (const c of ['capes', 'hats', 'wings', 'pets', 'auras', 'trails', 'icons']) for (const it of itemsOf(c, tid)) if (!u.owned[c].includes(it.id) && !vipOnly(c, it.id) && !teamOnly(c, it.id)) u.owned[c].push(it.id);
        } else if (cat === 'emotes') {
          const ids = what === '*' ? EMOTES.map((e) => e.id) : [String(what)];
          for (const e of ids) if (EMOTES.some((x) => x.id === e) && !u.emotes.includes(e)) u.emotes.push(e);
        } else if (CAT_NAMES[cat] && cat !== 'vip') {
          const ids = what === '*' ? itemsOf(cat, tid).map((x) => x.id) : [String(what)];
          for (const e of ids) if (itemsOf(cat, tid).some((x) => x.id === e) && !u.owned[cat].includes(e)) u.owned[cat].push(e);
        } else return send(res, 400, { error: 'Unbekannte Kategorie' }), true;
        save();
        return send(res, 200, { ok: true, name: u.name, emotes: u.emotes.length }), true;
      }
      if (M === 'POST' && p === '/api/admin/broadcast') {
        if (!can(req, 'broadcast')) return send(res, 403, { error: 'Kein Zugriff' }), true;
        const text = String(body.text || '').trim().slice(0, 200);
        if (!text) return send(res, 400, { error: 'Text fehlt' }), true;
        ctx.setBroadcast({ text, at: now });
        console.log(`[team] Durchsage: ${text}`);
        return send(res, 200, { ok: true }), true;
      }
      if (M === 'POST' && p === '/api/admin/role') {
        if (!can(req, 'roles')) return send(res, 403, { error: 'Nur Admins dürfen Rollen vergeben' }), true;
        const tid = findUser(body.target);
        if (!tid) return send(res, 404, { error: 'Spieler nicht gefunden' }), true;
        if (ADMIN_UUIDS.has(tid)) return send(res, 400, { error: 'Inhaber kann man nicht ändern' }), true;
        const role = String(body.role || '');
        if (role === 'admin' && actorRole !== 'owner') return send(res, 403, { error: 'Nur der Inhaber kann Admins ernennen' }), true;
        if (roleOf(tid) === 'admin' && actorRole !== 'owner') return send(res, 403, { error: 'Nur der Inhaber kann Admins ändern' }), true;
        const u = user(tid);
        if (!role || role === 'none') delete u.role;
        else if (ROLES.includes(role)) u.role = role;
        else return send(res, 400, { error: 'Rolle muss admin, mod oder supporter sein' }), true;
        save();
        console.log(`[team] ${u.name} -> ${u.role || 'keine Rolle'}`);
        return send(res, 200, { ok: true, name: u.name, role: u.role || null, roleName: u.role ? ROLE_NAMES[u.role] : null }), true;
      }
      if (M === 'POST' && p === '/api/admin/vip') {
        if (!can(req, 'vip')) return send(res, 403, { error: 'Kein Zugriff' }), true;
        const tid = findUser(body.target);
        if (!tid) return send(res, 404, { error: 'Spieler nicht gefunden' }), true;
        const u = user(tid);
        const mode = String(body.mode || '');
        if (mode === 'lifetime') u.vip = { lifetime: true };
        else if (mode === '30d') u.vip = { until: Math.max(Date.now(), (u.vip && !u.vip.lifetime && u.vip.until) || 0) + 30 * DAY };
        else if (mode === 'remove') delete u.vip;
        else return send(res, 400, { error: 'mode muss 30d, lifetime oder remove sein' }), true;
        save();
        return send(res, 200, { ok: true, name: u.name, vip: vipActive(u) }), true;
      }
      if (M === 'GET' && p === '/api/admin/maintenance') {
        const m = data.maintenance || { on: false, message: '' };
        return send(res, 200, { on: !!m.on, message: m.message || '', at: m.at || null }), true;
      }
      if (M === 'POST' && p === '/api/admin/maintenance') {
        if (actorRole !== 'owner' && actorRole !== 'admin') return send(res, 403, { error: 'Nur Admins dürfen den Wartungsmodus schalten' }), true;
        const on = !!body.on;
        const message = String(body.message || '').trim().slice(0, 200);
        data.maintenance = { on, message, at: now };
        save();
        console.log(`[team] Wartungsmodus: ${on ? 'AN' : 'AUS'}${message ? ' – ' + message : ''}`);
        return send(res, 200, { ok: true, on, message }), true;
      }
      return send(res, 404, { error: 'Unbekannte Team-Aktion' }), true;
    }
    return false;
  }

  return { route, econ, publicInfo, onlineTick, startSession, me, roleOf, vipActive, can, PERMS, ownsUpload, findUser, isOnline, wearFilter, presence, serverOf: (id) => { const x = servers.get(id); return x && Date.now() - x.at < 5 * 60 * 1000 ? x.address : null; }, isBot: isBot, setMeExtra: (fn) => { meExtra = fn; }, setPlushOf: (fn) => { plushOf = fn; }, setBeltOf: (fn) => { beltOf = fn; } };
}

module.exports = { create, ICONS, PRICES, DAILY, DAILY_EXTRA, VIP_PRICES };
