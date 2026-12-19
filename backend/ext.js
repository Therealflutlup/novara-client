// Granit-Erweiterungen (nur VIP + Team) und 3D-Models fuer Ruestungsstaender.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CATALOG = [
  { id: 'server', name: 'Eigener Server', beta: true, where: 'Launcher',
    desc: 'Paper-Server auf deinem PC: Plugins, Dateien, Text & Bild – Freunde treten über Granit bei.' },
  { id: 'stand3d', name: '3D-Models auf Rüstungsständern', beta: true, where: 'Launcher + Spiel',
    desc: 'Lade Blockbench-Models hoch und setze sie auf Rüstungsständer. Alle Granit-Spieler sehen sie.' },
  { id: 'phone', name: 'Handy-Menü', beta: false, where: 'Spiel',
    desc: 'Die Modul-Auswahl erscheint als Handy in deiner Hand statt als großes Menü.' },
  { id: 'plus', name: 'Granit+ Kommando-Ansicht', beta: true, where: 'Spiel (Taste G)',
    desc: 'Per Knopfdruck in die Vogelperspektive wie in Minecraft Dungeons: Bäume fällen, Erze abbauen, Gegner angreifen, ein Haus bauen – einfach anklicken. Nur in Einzelspieler- und Granit-Welten.' },
];
const MAX_MODELS = 20;
const MAX_QUADS = 6000;
const MAX_FILE = 2 * 1024 * 1024;

function create(ctx) {
  const { data, save, send, readBody, auth, G } = ctx;
  const DIR = ctx.dir || path.join(__dirname, 'models');
  fs.mkdirSync(DIR, { recursive: true });
  if (!data.models || typeof data.models !== 'object') data.models = {};
  const user = (id) => (id && data.users[id]) || null;

  const allowed = (id) => { const u = user(id); return !!u && (G.vipActive(u) || !!G.roleOf(id)); };
  const enabled = (id, ext) => { const u = user(id); return allowed(id) && !!(u.ext && u.ext[ext]); };
  function view(id) {
    const u = user(id);
    const ok = allowed(id);
    return { allowed: ok, team: !!G.roleOf(id), vip: !!(u && G.vipActive(u)),
      list: CATALOG.map((e) => ({ ...e, enabled: ok && !!(u && u.ext && u.ext[e.id]) })),
      enabled: ok ? CATALOG.filter((e) => u.ext && u.ext[e.id]).map((e) => e.id) : [] };
  }
  function modelInfo(mid) {
    const m = data.models[mid];
    return m ? { id: mid, name: m.name, owner: m.owner, ownerName: m.ownerName, quads: m.quads, size: m.size, at: m.at } : null;
  }

  // Geprueftes, kompaktes Model: { textures:[dataURL], quads:[{t, v:[x,y,z,u,v ×4], n:[x,y,z]}] }
  function cleanModel(b) {
    const tex = Array.isArray(b.textures) ? b.textures : [];
    if (!tex.length || tex.length > 8) throw new Error('1 bis 8 Texturen nötig');
    for (const t of tex) if (typeof t !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(t) || t.length > 700000) throw new Error('Texturen müssen PNG sein (max. ~500 KB)');
    const quads = Array.isArray(b.quads) ? b.quads : [];
    if (!quads.length) throw new Error('Das Model ist leer');
    if (quads.length > MAX_QUADS) throw new Error(`Zu viele Flächen (${quads.length}, max. ${MAX_QUADS})`);
    const num = (x, lim) => { const n = Number(x); if (!Number.isFinite(n) || Math.abs(n) > lim) throw new Error('Ungültige Zahl im Model'); return Math.round(n * 10000) / 10000; };
    const out = quads.map((q) => {
      if (!q || !Array.isArray(q.v) || q.v.length !== 20) throw new Error('Ungültige Fläche');
      const t = Number(q.t) | 0;
      if (t < 0 || t >= tex.length) throw new Error('Ungültige Textur-Nummer');
      const n = Array.isArray(q.n) && q.n.length === 3 ? q.n.map((x) => num(x, 2)) : [0, 1, 0];
      return { t, v: q.v.map((x) => num(x, 256)), n };
    });
    return { textures: tex, quads: out };
  }

  async function route(req, res, p) {
    const M = req.method;
    if (p === '/api/extensions') {
      const id = auth(req);
      if (!id || !user(id)) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      if (M === 'GET') return send(res, 200, view(id)), true;
      if (M === 'POST') {
        const b = await readBody(req).catch(() => ({}));
        if (!allowed(id)) return send(res, 403, { error: 'Erweiterungen gibt es nur für VIPs und das Team' }), true;
        const e = CATALOG.find((x) => x.id === b.id);
        if (!e) return send(res, 404, { error: 'Unbekannte Erweiterung' }), true;
        const u = user(id);
        u.ext = u.ext || {};
        u.ext[e.id] = !!b.enabled;
        save();
        return send(res, 200, view(id)), true;
      }
    }

    if (p === '/api/models' || p === '/api/models/mine' || p.startsWith('/api/models/')) {
      const id = auth(req);
      if (M === 'GET' && p === '/api/models/mine') {
        if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
        const list = Object.keys(data.models).filter((k) => data.models[k].owner === id).map(modelInfo).sort((a, b) => b.at - a.at);
        return send(res, 200, { models: list, max: MAX_MODELS }), true;
      }
      if (M === 'POST' && p === '/api/models') {
        if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
        if (!enabled(id, 'stand3d')) return send(res, 403, { error: 'Schalte zuerst die Erweiterung „3D-Models“ ein (nur VIP & Team)' }), true;
        const b = await ctx.readBigBody(req, MAX_FILE).catch((e) => ({ __err: e.message }));
        if (b.__err) return send(res, 413, { error: b.__err }), true;
        const mine = Object.values(data.models).filter((m) => m.owner === id).length;
        let model;
        try { model = cleanModel(b); } catch (e) { return send(res, 400, { error: e.message }), true; }
        const name = String(b.name || 'Model').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40) || 'Model';
        let mid = b.replace && data.models[b.replace] && data.models[b.replace].owner === id ? b.replace : null;
        if (!mid && mine >= MAX_MODELS) return send(res, 400, { error: `Du hast schon ${MAX_MODELS} Models – lösch erst eins` }), true;
        if (!mid) mid = crypto.randomBytes(6).toString('hex');
        const json = JSON.stringify({ id: mid, name, ...model });
        fs.writeFileSync(path.join(DIR, mid + '.json'), json);
        data.models[mid] = { owner: id, ownerName: user(id).name, name, quads: model.quads.length, size: json.length, at: Date.now() };
        save();
        console.log(`[model] ${user(id).name} lädt „${name}“ hoch (${model.quads.length} Flächen)`);
        return send(res, 200, { ok: true, model: modelInfo(mid) }), true;
      }
      const m = /^\/api\/models\/([0-9a-f]{12})$/.exec(p);
      if (m) {
        const mid = m[1];
        if (!data.models[mid]) return send(res, 404, { error: 'Model nicht gefunden' }), true;
        if (M === 'GET') {
          const file = path.join(DIR, mid + '.json');
          if (!fs.existsSync(file)) return send(res, 404, { error: 'Model nicht gefunden' }), true;
          res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'Access-Control-Allow-Origin': '*' });
          fs.createReadStream(file).pipe(res);
          return true;
        }
        if (M === 'DELETE') {
          if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
          if (data.models[mid].owner !== id && !G.roleOf(id)) return send(res, 403, { error: 'Nicht dein Model' }), true;
          delete data.models[mid];
          try { fs.unlinkSync(path.join(DIR, mid + '.json')); } catch { /* egal */ }
          // von Ruestungsstaendern entfernen
          for (const list of Object.values(data.stands || {})) for (const s of Object.values(list)) if (s.model === mid) delete s.model;
          save();
          return send(res, 200, { ok: true }), true;
        }
      }
      return false;
    }
    return false;
  }

  return { route, view, allowed, enabled, CATALOG };
}

module.exports = { create };
