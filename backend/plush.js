// Plüschis: kleine Chibi-Figuren mit beliebigem Minecraft-Skin – als Haustier neben dir oder auf Schulter, Rücken, Kopf, Gürtel.
// Dazu: Spendenseite (PayPal-Link) und Unterstützer-Abzeichen.
'use strict';

const STYLES = [
  { id: 'classic', name: 'Plüschi', price: 0 },
  { id: 'mini', name: 'Mini-Plüschi', price: 300 },
  { id: 'bobble', name: 'Wackelkopf', price: 600 },
  { id: 'heart', name: 'Herz-Plüschi', price: 700 },
  { id: 'party', name: 'Party-Plüschi', price: 800 },
  { id: 'crown', name: 'König-Plüschi', price: 1000 },
  { id: 'angel', name: 'Engel-Plüschi', price: 1200 },
];
const BELTS = [
  { id: 'wood_sword', name: 'Holzschwert', price: 0 },
  { id: 'pouch', name: 'Beutel', price: 300 },
  { id: 'pickaxe', name: 'Spitzhacke', price: 400 },
  { id: 'axe', name: 'Axt', price: 500 },
  { id: 'diamond_sword', name: 'Diamantschwert', price: 600 },
  { id: 'lantern', name: 'Laterne', price: 700 },
  { id: 'neon_sword', name: 'Neon-Schatten-Schwert', price: 1500 },
];
const POSITIONS = { pet: 'Haustier (neben dir)', shoulder: 'Schulter', back: 'Rücken', head: 'Kopf', belt: 'Gürtel / Hand' };

function create(ctx) {
  const { data, save, send, readBody, auth, G } = ctx;
  const user = (id) => (id && data.users[id]) || null;
  if (!data.settings || typeof data.settings !== 'object') data.settings = {};
  const slots = (u) => (G.vipActive(u) ? 3 : 2);
  const owned = (u) => { if (!Array.isArray(u.plushOwned)) u.plushOwned = []; return u.plushOwned; };
  const ownsStyle = (u, s) => { const st = STYLES.find((x) => x.id === s); return !!st && (st.price === 0 || owned(u).includes(s)); };
  const list = (u) => (Array.isArray(u.plushes) ? u.plushes : []).filter((p) => ownsStyle(u, p.style)).slice(0, slots(u));
  const publicPlushes = (id) => { const u = user(id); return u ? list(u).map((p) => ({ style: p.style, skin: p.skin, pos: p.pos, sit: !!p.sit })) : []; };
  const beltOwned = (u) => { if (!Array.isArray(u.beltOwned)) u.beltOwned = []; return u.beltOwned; };
  const ownsBelt = (u, b) => { const it = BELTS.find((x) => x.id === b); return !!it && (it.price === 0 || beltOwned(u).includes(b)); };
  const publicBelt = (id) => { const u = user(id); return u && u.belt && ownsBelt(u, u.belt) ? { id: u.belt, color: u.beltColor || null, pos: u.beltPos || 'left' } : null; };
  function view(id) {
    const u = G.econ(user(id));
    return { coins: u.coins, slots: slots(u), vip: G.vipActive(u), positions: POSITIONS,
      styles: STYLES.map((s) => ({ ...s, owned: ownsStyle(u, s.id) })), plushes: list(u),
      belts: BELTS.map((x) => ({ ...x, owned: ownsBelt(u, x.id) })), belt: publicBelt(id), beltPositions: { left: 'Linke Hüfte', right: 'Rechte Hüfte', back: 'Rücken' } };
  }
  const okUrl = (s) => /^https:\/\/(www\.)?(paypal\.me|paypal\.com)\/[A-Za-z0-9_\-./?=&%]{1,200}$/.test(String(s || ''));

  async function route(req, res, p) {
    const M = req.method;
    if (p === '/api/plushes' || p === '/api/plushes/buy' || p === '/api/plushes/set' || p === '/api/belt/buy' || p === '/api/belt/set') {
      const id = auth(req);
      if (!id || !user(id)) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      if (M === 'GET' && p === '/api/plushes') return send(res, 200, view(id)), true;
      const b = await readBody(req).catch(() => ({}));
      const u = G.econ(user(id));
      if (M === 'POST' && p === '/api/belt/buy') {
        const it = BELTS.find((x) => x.id === b.item);
        if (!it) return send(res, 404, { error: 'Gibt es nicht' }), true;
        if (ownsBelt(u, it.id)) return send(res, 400, { error: 'Hast du schon' }), true;
        if (u.coins < it.price) return send(res, 400, { error: `Zu wenig Coins (${u.coins}/${it.price})` }), true;
        u.coins -= it.price; beltOwned(u).push(it.id); u.belt = it.id;
        save();
        console.log(`[shop] ${u.name} kauft ${it.name}`);
        return send(res, 200, view(id)), true;
      }
      if (M === 'POST' && p === '/api/belt/set') {
        if (b.item && !ownsBelt(u, b.item)) return send(res, 400, { error: 'Das hast du nicht' }), true;
        if ('item' in b) u.belt = b.item || null;
        if ('color' in b) u.beltColor = /^#[0-9a-fA-F]{6}$/.test(String(b.color || '')) ? b.color : null;
        if ('pos' in b) u.beltPos = ['left', 'right', 'back'].includes(b.pos) ? b.pos : 'left';
        save();
        return send(res, 200, view(id)), true;
      }
      if (M === 'POST' && p === '/api/plushes/buy') {
        const st = STYLES.find((x) => x.id === b.style);
        if (!st) return send(res, 404, { error: 'Gibt es nicht' }), true;
        if (ownsStyle(u, st.id)) return send(res, 400, { error: 'Hast du schon' }), true;
        if (u.coins < st.price) return send(res, 400, { error: `Zu wenig Coins (${u.coins}/${st.price})` }), true;
        u.coins -= st.price;
        owned(u).push(st.id);
        save();
        console.log(`[shop] ${u.name} kauft ${st.name}`);
        return send(res, 200, view(id)), true;
      }
      if (M === 'POST' && p === '/api/plushes/set') {
        const arr = Array.isArray(b.plushes) ? b.plushes : [];
        if (arr.length > slots(u)) return send(res, 400, { error: `Höchstens ${slots(u)} Plüschis${G.vipActive(u) ? '' : ' (mit VIP 3)'}` }), true;
        const used = new Set();
        const out = [];
        for (const x of arr) {
          const style = String(x.style || ''), skin = String(x.skin || '').trim(), pos = String(x.pos || '');
          if (!ownsStyle(u, style)) return send(res, 400, { error: 'Den Plüschi-Stil hast du nicht' }), true;
          if (!/^[A-Za-z0-9_]{1,16}$/.test(skin)) return send(res, 400, { error: `„${skin}“ ist kein Minecraft-Name` }), true;
          if (!POSITIONS[pos]) return send(res, 400, { error: 'Unbekannter Platz' }), true;
          if (used.has(pos)) return send(res, 400, { error: `Auf „${POSITIONS[pos]}“ sitzt schon ein Plüschi` }), true;
          used.add(pos);
          out.push({ style, skin, pos, sit: x.sit === undefined ? (pos === 'shoulder' || pos === 'head') : !!x.sit });
        }
        u.plushes = out;
        save();
        return send(res, 200, view(id)), true;
      }
    }

    // ---------- Spenden ----------
    if (M === 'GET' && p === '/api/donate') {
      const s = data.settings;
      return send(res, 200, { url: s.donateUrl || null, text: s.donateText || null,
        supporters: Object.values(data.users).filter((x) => x.supporter).map((x) => x.name).filter(Boolean).slice(0, 60) }), true;
    }
    if (M === 'POST' && p === '/api/admin/donate') {
      const actor = auth(req);
      const role = actor ? G.roleOf(actor) : (ctx.isAdminKey(req) ? 'owner' : null);
      if (role !== 'owner' && role !== 'admin') return send(res, 403, { error: 'Nur Inhaber/Admins' }), true;
      const b = await readBody(req).catch(() => ({}));
      if (b.url && !okUrl(b.url)) return send(res, 400, { error: 'Bitte einen PayPal-Link (https://paypal.me/… oder https://www.paypal.com/…)' }), true;
      data.settings.donateUrl = b.url || null;
      data.settings.donateText = String(b.text || '').slice(0, 400) || null;
      save();
      return send(res, 200, { ok: true }), true;
    }
    if (M === 'POST' && p === '/api/admin/supporter') {
      const actor = auth(req);
      const role = actor ? G.roleOf(actor) : (ctx.isAdminKey(req) ? 'owner' : null);
      if (!role || !(G.PERMS[role] || []).includes('grant') && role !== 'mod') return send(res, 403, { error: 'Kein Zugriff' }), true;
      const b = await readBody(req).catch(() => ({}));
      const tid = G.findUser(b.target);
      if (!tid) return send(res, 404, { error: 'Spieler nicht gefunden' }), true;
      const t = G.econ(user(tid));
      t.supporter = !!b.on;
      if (t.supporter) { if (!t.owned.icons.includes('supporter')) t.owned.icons.push('supporter'); t.icon = 'supporter'; }
      else { t.owned.icons = t.owned.icons.filter((x) => x !== 'supporter'); if (t.icon === 'supporter') t.icon = null; }
      save();
      console.log(`[team] ${t.name} ist ${t.supporter ? 'jetzt' : 'nicht mehr'} Unterstützer`);
      return send(res, 200, { ok: true, supporter: t.supporter }), true;
    }
    return false;
  }
  return { route, publicPlushes, publicBelt, STYLES, BELTS };
}

module.exports = { create };
