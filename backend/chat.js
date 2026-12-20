// Granit-Chat: globaler Raum + Privatchats unter Freunden, dazu Bann/Mute und Web-Login fuers Team-Panel.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const GLOBAL_KEEP = 300;   // so viele Nachrichten bleiben im globalen Chat
const DM_KEEP = 150;       // so viele je Privatchat
const MAX_LEN = 240;
// ---- Fotos & Clips aus dem Spiel ----
// Format "GRM1": 4 Byte Magic, u16 Anzahl Bilder, u16 fps, dann je Bild u32 Laenge + JPEG
const MEDIA_MAX = 8 * 1024 * 1024;     // max. 8 MB pro Upload
const MEDIA_FRAMES = 80;               // max. 80 Bilder (8 s bei 10 fps)
const MEDIA_MAX_DIM = 1920;
const MEDIA_KEEP_DAYS = 14;
const MEDIA_TOTAL = 1024 * 1024 * 1024; // insgesamt max. 1 GB, aelteste fliegen raus

function jpegSize(b) {
  // sucht den SOF-Marker und liefert {w,h}; null wenn kein gueltiges JPEG
  if (b.length < 4 || b[0] !== 0xFF || b[1] !== 0xD8 || b[2] !== 0xFF) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xFF) return null;
    const mk = b[i + 1];
    if (mk === 0xD8 || (mk >= 0xD0 && mk <= 0xD7) || mk === 0x01) { i += 2; continue; }
    const len = b.readUInt16BE(i + 2);
    if (len < 2) return null;
    if ((mk >= 0xC0 && mk <= 0xC3) || (mk >= 0xC5 && mk <= 0xC7) || (mk >= 0xC9 && mk <= 0xCB) || (mk >= 0xCD && mk <= 0xCF)) {
      return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}
function parseMedia(buf) {
  if (buf.length < 8 || buf.toString('latin1', 0, 4) !== 'GRM1') return { error: 'Ungültiges Format' };
  const n = buf.readUInt16BE(4), fps = buf.readUInt16BE(6);
  if (n < 1 || n > MEDIA_FRAMES) return { error: 'Zu viele Bilder' };
  if (n > 1 && (fps < 1 || fps > 20)) return { error: 'Ungültige Bildrate' };
  let o = 8, w = 0, h = 0;
  for (let k = 0; k < n; k++) {
    if (o + 4 > buf.length) return { error: 'Datei abgeschnitten' };
    const len = buf.readUInt32BE(o); o += 4;
    if (len < 100 || o + len > buf.length) return { error: 'Datei abgeschnitten' };
    const f = buf.subarray(o, o + len); o += len;
    if (f[len - 2] !== 0xFF || f[len - 1] !== 0xD9) return { error: 'Kein gültiges Bild' };
    const d = jpegSize(f);
    if (!d || d.w < 16 || d.h < 16 || d.w > MEDIA_MAX_DIM || d.h > MEDIA_MAX_DIM) return { error: 'Kein gültiges Bild' };
    if (k === 0) { w = d.w; h = d.h; }
  }
  if (o !== buf.length) return { error: 'Ungültiges Format' };
  return { frames: n, fps: n > 1 ? fps : 0, w, h };
}
function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('Datei zu groß (max. 8 MB)')); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const DAY = 24 * 60 * 60 * 1000;

function create(ctx) {
  const { data, save, send, readBody, auth, G, normUuid } = ctx;
  if (!data.chat || typeof data.chat !== 'object') data.chat = {};
  const C = data.chat;
  if (!Array.isArray(C.global)) C.global = [];
  if (!C.dm || typeof C.dm !== 'object') C.dm = {};
  if (typeof C.seq !== 'number') C.seq = Date.now();
  if (!Array.isArray(data.modlog)) data.modlog = [];
  if (!data.chatMedia || typeof data.chatMedia !== 'object') data.chatMedia = {};
  const MEDIA = data.chatMedia; // id -> { owner, at, size, frames, fps, w, h, conv }
  const mediaDir = ctx.mediaDir;
  try { fs.mkdirSync(mediaDir, { recursive: true }); } catch { /* egal */ }
  const mediaFile = (mid) => path.join(mediaDir, mid + '.grm');
  const mediaRate = new Map(); // uuid -> [Zeitpunkte]
  function dropMedia(mid) {
    if (!mid || !MEDIA[mid]) return;
    delete MEDIA[mid];
    fs.unlink(mediaFile(mid), () => {});
  }
  function cleanMedia() {
    const now = Date.now();
    let total = 0;
    const ids = Object.keys(MEDIA).sort((a, b) => MEDIA[a].at - MEDIA[b].at);
    for (const mid of ids) {
      const m = MEDIA[mid];
      // nie angehaengt (nach 1 h) oder zu alt -> weg
      if ((!m.conv && now - m.at > 3600000) || now - m.at > MEDIA_KEEP_DAYS * DAY) dropMedia(mid);
      else total += m.size;
    }
    for (const mid of ids) { if (total <= MEDIA_TOTAL) break; if (MEDIA[mid]) { total -= MEDIA[mid].size; dropMedia(mid); } }
  }
  setInterval(() => { cleanMedia(); save(); }, 30 * 60 * 1000).unref();
  const dropMsgMedia = (m) => { if (m && m.media) dropMedia(m.media); };

  const webCodes = new Map(); // code -> { uuid, exp }
  const webTokens = ctx.webTokens; // token -> { uuid, exp }
  const rate = new Map();     // uuid -> [Zeitpunkte]
  let removedLog = [];        // { id, at } – geloeschte Nachrichten, damit Clients sie ausblenden

  const pairKey = (a, b) => [a, b].sort().join('|');
  const user = (id) => (id && data.users[id]) || null;
  const nameOf = (id) => (user(id) && user(id).name) || '?';
  const clean = (s) => String(s || '').replace(/[§\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_LEN);

  function banInfo(u) {
    if (!u || !u.ban) return null;
    if (u.ban.until && u.ban.until < Date.now()) { delete u.ban; return null; }
    return u.ban;
  }
  function muteInfo(u) {
    if (!u || !u.mute) return null;
    if (u.mute.until && u.mute.until < Date.now()) { delete u.mute; return null; }
    return u.mute;
  }
  const isBanned = (id) => !!banInfo(user(id));
  function untilText(t) {
    if (!t) return 'für immer';
    return 'bis ' + new Date(t).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function banMessage(id) {
    const b = banInfo(user(id));
    if (b && b.timeout) return `Du hast einen Timeout (${untilText(b.until)})${b.reason ? ': ' + b.reason : ''}`;
    return b ? `Du bist von Granit gebannt (${untilText(b.until)})${b.reason ? ': ' + b.reason : ''}` : null;
  }
  function log(actor, action, target, extra) {
    data.modlog.unshift({ at: Date.now(), by: actor ? nameOf(actor) : 'Admin-Key', action, target: target ? nameOf(target) : null, ...extra });
    if (data.modlog.length > 300) data.modlog.length = 300;
  }

  function view(m, me) {
    const r = G.roleOf(m.from);
    const md = m.media && MEDIA[m.media];
    return { id: m.id, from: m.from, name: m.name, text: m.text, at: m.at, to: m.to || 'global',
      role: r || null, mine: me ? m.from === me : undefined,
      media: md ? { id: m.media, type: md.frames > 1 ? 'clip' : 'photo', frames: md.frames, fps: md.fps, w: md.w, h: md.h } : undefined };
  }
  function push(list, keep, m) { list.push(m); if (list.length > keep) for (const old of list.splice(0, list.length - keep)) dropMsgMedia(old); }
  function friendsOf(id) { const u = user(id); return u && Array.isArray(u.friends) ? u.friends : []; }

  function limitedChat(id) {
    const now = Date.now();
    const arr = (rate.get(id) || []).filter((t) => now - t < 30000);
    if (arr.length && now - arr[arr.length - 1] < 700) return 'Nicht so schnell';
    if (arr.length >= 12) return 'Zu viele Nachrichten – kurz warten';
    arr.push(now); rate.set(id, arr);
    return null;
  }
  function durationMs(v) {
    const m = /^(\d{1,4})\s*([mhdw])$/i.exec(String(v || '').trim());
    if (!m) return null;
    const n = Number(m[1]);
    return n * { m: 60000, h: 3600000, d: DAY, w: 7 * DAY }[m[2].toLowerCase()];
  }

  // Liefert alle Unterhaltungen eines Spielers (fuer Uebersicht / ungelesen)
  function conversations(id) {
    const out = [];
    const g = C.global[C.global.length - 1];
    out.push({ with: 'global', name: 'Granit-Chat', last: g ? view(g, id) : null });
    for (const f of friendsOf(id)) {
      const list = C.dm[pairKey(id, f)] || [];
      const l = list[list.length - 1];
      out.push({ with: f, name: nameOf(f), online: G.isOnline ? G.isOnline(f) : false, last: l ? view(l, id) : null });
    }
    return out;
  }

  async function route(req, res, p) {
    const M = req.method;

    // ---- Website: mit Code aus dem Launcher anmelden ----
    if (M === 'POST' && p === '/api/web/login') {
      const b = await readBody(req).catch(() => ({}));
      const code = String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const c = webCodes.get(code);
      if (!c || c.exp < Date.now()) return send(res, 401, { error: 'Code ungültig oder abgelaufen' }), true;
      webCodes.delete(code);
      if (!G.roleOf(c.uuid)) return send(res, 403, { error: 'Kein Team-Mitglied' }), true;
      const token = 'web-' + crypto.randomBytes(24).toString('hex');
      webTokens.set(token, { uuid: c.uuid, exp: Date.now() + 12 * 60 * 60 * 1000 });
      console.log(`[team] ${nameOf(c.uuid)} meldet sich im Web-Panel an`);
      const r = G.roleOf(c.uuid);
      return send(res, 200, { token, uuid: c.uuid, name: nameOf(c.uuid), role: r, perms: G.PERMS[r] }), true;
    }
    if (M === 'GET' && p === '/api/web/me') {
      const id = auth(req);
      const r = id && G.roleOf(id);
      if (!r) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      return send(res, 200, { uuid: id, name: nameOf(id), role: r, perms: G.PERMS[r] }), true;
    }
    if (M === 'POST' && p === '/api/web/logout') {
      const h = req.headers.authorization || '';
      webTokens.delete(h.slice(7));
      return send(res, 200, { ok: true }), true;
    }

    // ---- Chat ----
    if (p.startsWith('/api/chat/')) {
      const id = auth(req);
      if (!id || !data.users[id]) return send(res, 401, { error: banMessage(ctx.rawAuth(req)) || 'Nicht angemeldet' }), true;
      const url = new URL(req.url, 'http://x');

      // Foto/Clip hochladen (wird danach mit /api/chat/send verschickt)
      if (M === 'POST' && p === '/api/chat/media') {
        const mu = muteInfo(user(id));
        if (mu) return send(res, 403, { error: 'Du bist im Chat stummgeschaltet' }), true;
        const now = Date.now();
        const arr = (mediaRate.get(id) || []).filter((t) => now - t < 10 * 60 * 1000);
        if (arr.length >= 10) return send(res, 429, { error: 'Zu viele Uploads – warte ein paar Minuten' }), true;
        let buf;
        try { buf = await readRaw(req, MEDIA_MAX); } catch (e) { return send(res, 413, { error: e.message }), true; }
        const info = parseMedia(buf);
        if (info.error) return send(res, 400, { error: info.error }), true;
        arr.push(now); mediaRate.set(id, arr);
        const mid = crypto.randomBytes(16).toString('hex');
        try { fs.writeFileSync(mediaFile(mid), buf); } catch { return send(res, 500, { error: 'Speichern fehlgeschlagen' }), true; }
        MEDIA[mid] = { owner: id, at: now, size: buf.length, frames: info.frames, fps: info.fps, w: info.w, h: info.h, conv: null };
        cleanMedia();
        save();
        return send(res, 200, { id: mid, frames: info.frames }), true;
      }
      // Foto/Clip abrufen – nur wer die Unterhaltung sehen darf
      const mm = /^\/api\/chat\/media\/([0-9a-f]{32})$/.exec(p);
      if (M === 'GET' && mm) {
        const md = MEDIA[mm[1]];
        const ok = md && (md.owner === id || md.conv === 'global' || (md.conv && md.conv.split('|').includes(id)) || G.roleOf(id));
        if (!ok) return send(res, 404, { error: 'Nicht gefunden' }), true;
        let buf;
        try { buf = fs.readFileSync(mediaFile(mm[1])); } catch { return send(res, 404, { error: 'Nicht gefunden' }), true; }
        return send(res, 200, buf, { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400', 'Content-Disposition': 'attachment; filename="granit.grm"' }), true;
      }

      if (M === 'GET' && p === '/api/chat/conversations') return send(res, 200, { conversations: conversations(id), muted: muteInfo(user(id)) ? untilText(user(id).mute.until) : null }), true;

      if (M === 'GET' && p === '/api/chat/history') {
        const w = url.searchParams.get('with') || 'global';
        let list;
        if (w === 'global') list = C.global;
        else {
          const other = normUuid(w);
          if (!other || !friendsOf(id).includes(other)) return send(res, 403, { error: 'Nur mit Freunden' }), true;
          list = C.dm[pairKey(id, other)] || [];
        }
        return send(res, 200, { messages: list.slice(-100).map((m) => view(m, id)), seq: C.seq }), true;
      }

      // Neue Nachrichten seit "since" (global + eigene Privatchats)
      if (M === 'GET' && p === '/api/chat/poll') {
        const since = Number(url.searchParams.get('since') || 0);
        const out = [];
        if (since > 0) {
          for (const m of C.global) if (m.id > since) out.push(view(m, id));
          for (const f of friendsOf(id)) for (const m of C.dm[pairKey(id, f)] || []) if (m.id > since) out.push(view(m, id));
          out.sort((a, b) => a.id - b.id);
        }
        const now = Date.now();
        removedLog = removedLog.filter((x) => now - x.at < 10 * 60 * 1000);
        return send(res, 200, { messages: out.slice(-100), seq: C.seq, removed: removedLog.map((x) => x.id) }), true;
      }

      if (M === 'POST' && p === '/api/chat/send') {
        const b = await readBody(req).catch(() => ({}));
        const u = user(id);
        const mu = muteInfo(u);
        if (mu) return send(res, 403, { error: `Du bist im Chat stummgeschaltet (${untilText(mu.until)})${mu.reason ? ': ' + mu.reason : ''}` }), true;
        const text = clean(b.text);
        const mediaId = b.media ? String(b.media) : null;
        let md = null;
        if (mediaId) {
          md = /^[0-9a-f]{32}$/.test(mediaId) ? MEDIA[mediaId] : null;
          if (!md || md.owner !== id || md.conv) return send(res, 400, { error: 'Foto/Clip nicht gefunden – nochmal aufnehmen' }), true;
        }
        if (!text && !md) return send(res, 400, { error: 'Leere Nachricht' }), true;
        const lim = limitedChat(id);
        if (lim) return send(res, 429, { error: lim }), true;
        const to = String(b.to || 'global');
        const m = { id: ++C.seq, from: id, name: u.name || '?', text, at: Date.now() };
        if (md) m.media = mediaId;
        if (to === 'global') { if (md) md.conv = 'global'; push(C.global, GLOBAL_KEEP, m); }
        else {
          const other = normUuid(to);
          if (!other || !friendsOf(id).includes(other)) return send(res, 403, { error: 'Privatnachrichten nur an Freunde' }), true;
          m.to = other;
          const k = pairKey(id, other);
          if (md) md.conv = k;
          if (!C.dm[k]) C.dm[k] = [];
          push(C.dm[k], DM_KEEP, m);
        }
        save();
        return send(res, 200, { ok: true, message: view(m, id) }), true;
      }
      return send(res, 404, { error: 'Unbekannt' }), true;
    }

    // ---- Discord-Bot holt Strafen ab (Timeout) ----
    if (p === '/api/bot/actions' || p === '/api/bot/actions/done') {
      if (!G.isBot(req)) return send(res, 403, { error: 'Nur für den Bot' }), true;
      if (!Array.isArray(data.discordActions)) data.discordActions = [];
      if (M === 'GET') return send(res, 200, { actions: data.discordActions.slice(0, 20) }), true;
      const b = await readBody(req).catch(() => ({}));
      const ids = new Set(Array.isArray(b.ids) ? b.ids : []);
      data.discordActions = data.discordActions.filter((a) => !ids.has(a.id));
      save();
      return send(res, 200, { ok: true }), true;
    }

    // ---- Team: Web-Login-Code, Bann, Mute, Chat-Moderation, Protokoll ----
    if (p.startsWith('/api/admin/') && /^\/api\/admin\/(weblogin|ban|unban|timeout|mute|unmute|chat|chat\/delete|chat\/clear|modlog|user)$/.test(p)) {
      const actor = auth(req);
      const isKey = ctx.isAdminKey(req);
      const role = actor ? G.roleOf(actor) : (isKey ? 'owner' : null);
      if (!role) return send(res, 403, { error: 'Kein Zugriff' }), true;
      const perms = G.PERMS[role] || [];
      const need = (perm) => perms.includes(perm);
      const url = new URL(req.url, 'http://x');

      if (M === 'POST' && p === '/api/admin/weblogin') {
        if (!actor) return send(res, 400, { error: 'Nur mit deinem Granit-Konto' }), true;
        if (String(req.headers.authorization || '').startsWith('Bearer web-')) return send(res, 403, { error: 'Codes nur aus dem Launcher' }), true;
        const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let code = '';
        for (const x of crypto.randomBytes(8)) code += alphabet[x % alphabet.length];
        for (const [k, v] of webCodes) if (v.uuid === actor || v.exp < Date.now()) webCodes.delete(k);
        webCodes.set(code, { uuid: actor, exp: Date.now() + 5 * 60 * 1000 });
        return send(res, 200, { code: code.slice(0, 4) + '-' + code.slice(4), expiresIn: 300 }), true;
      }

      if (M === 'GET' && p === '/api/admin/user') {
        if (!need('users')) return send(res, 403, { error: 'Kein Zugriff' }), true;
        const tid = G.findUser(url.searchParams.get('target'));
        if (!tid) return send(res, 404, { error: 'Spieler nicht gefunden' }), true;
        const u = G.econ(user(tid));
        const r = G.roleOf(tid);
        const owned = {};
        for (const [k, v] of Object.entries(u.owned || {})) owned[k] = v.length;
        return send(res, 200, {
          uuid: tid, name: u.name, coins: u.coins, role: r, vip: G.vipActive(u), online: G.isOnline(tid),
          lastLogin: u.lastLogin || null, discord: u.discord ? u.discord.name : null, friends: (u.friends || []).length,
          ban: banInfo(u) ? { ...u.ban, untilText: untilText(u.ban.until) } : null,
          mute: muteInfo(u) ? { ...u.mute, untilText: untilText(u.mute.until) } : null,
          owned, equipped: { cape: u.cape || null, hat: u.hat || null, wings: u.wings || null, pet: u.pet || null, aura: u.aura || null, trail: u.trail || null },
          address: u.address && data.addresses && data.addresses[u.address] === tid ? `${u.address}.${process.env.GRANIT_DOMAIN || 'granit-client.de'}` : null, addressPublic: !!u.addressPublic,
          creator: u.creator || null, onlineHours: Math.round((u.onlineMs || 0) / 360000) / 10,
          messages: C.global.filter((m) => m.from === tid).slice(-20).map((m) => view(m)),
        }), true;
      }

      if (M === 'GET' && p === '/api/admin/modlog') {
        if (!need('users')) return send(res, 403, { error: 'Kein Zugriff' }), true;
        return send(res, 200, { log: data.modlog.slice(0, 150) }), true;
      }
      if (M === 'GET' && p === '/api/admin/chat') {
        if (!need('chat')) return send(res, 403, { error: 'Kein Zugriff' }), true;
        return send(res, 200, { messages: C.global.slice(-150).map((m) => view(m)) }), true;
      }

      const b = M === 'POST' ? await readBody(req).catch(() => ({})) : {};
      if (M === 'POST' && p === '/api/admin/chat/delete') {
        if (!need('chat')) return send(res, 403, { error: 'Kein Zugriff' }), true;
        const mid = Number(b.id);
        let found = null;
        const i = C.global.findIndex((m) => m.id === mid);
        if (i >= 0) found = C.global.splice(i, 1)[0];
        if (!found) return send(res, 404, { error: 'Nachricht nicht gefunden' }), true;
        removedLog.push({ id: mid, at: Date.now() });
        dropMsgMedia(found);
        log(actor, 'Nachricht gelöscht', found.from, { detail: (found.text || (found.media ? '[Foto/Clip]' : '')).slice(0, 80) });
        save();
        return send(res, 200, { ok: true }), true;
      }
      if (M === 'POST' && p === '/api/admin/chat/clear') {
        if (!need('ban')) return send(res, 403, { error: 'Kein Zugriff' }), true;
        for (const m of C.global) { removedLog.push({ id: m.id, at: Date.now() }); dropMsgMedia(m); }
        C.global = [];
        log(actor, 'Globalen Chat geleert', null, {});
        save();
        return send(res, 200, { ok: true }), true;
      }

      const tid = G.findUser(b.target);
      if (!tid) return send(res, 404, { error: 'Spieler nicht gefunden' }), true;
      const t = user(tid);
      const tRole = G.roleOf(tid);
      // Teamler duerfen nur Leute ohne hoehere/gleiche Rolle bestrafen
      const rank = { owner: 4, admin: 3, mod: 2, supporter: 1 };
      if (tRole && (rank[tRole] || 0) >= (rank[role] || 0)) return send(res, 403, { error: 'Diesen Spieler kannst du nicht bestrafen' }), true;
      const reason = clean(b.reason).slice(0, 120);

      if (M === 'POST' && (p === '/api/admin/ban' || p === '/api/admin/mute')) {
        const isBan = p === '/api/admin/ban';
        if (!need(isBan ? 'ban' : 'mute')) return send(res, 403, { error: 'Kein Zugriff' }), true;
        let until = null;
        if (b.duration && b.duration !== 'perm') {
          const ms = durationMs(b.duration);
          if (!ms) return send(res, 400, { error: 'Dauer z. B. 30m, 12h, 7d, 2w oder perm' }), true;
          until = Date.now() + ms;
        } else if (isBan && role === 'mod') return send(res, 403, { error: 'Mods dürfen nur zeitlich bannen' }), true;
        const entry = { until, reason: reason || null, by: actor ? nameOf(actor) : 'Admin-Key', at: Date.now() };
        if (isBan) {
          t.ban = entry;
          ctx.kick(tid);
        } else t.mute = entry;
        log(actor, isBan ? 'Gebannt' : 'Stummgeschaltet', tid, { detail: `${untilText(until)}${reason ? ' – ' + reason : ''}` });
        save();
        console.log(`[team] ${t.name} ${isBan ? 'gebannt' : 'gemutet'} (${untilText(until)}) von ${entry.by}`);
        return send(res, 200, { ok: true, name: t.name, until, untilText: untilText(until) }), true;
      }
      if (M === 'POST' && p === '/api/admin/timeout') {
        if (!need('mute')) return send(res, 403, { error: 'Kein Zugriff' }), true;
        const min = Math.max(1, Math.min(10080, Math.round(Number(b.minutes) || 0)));
        if (!b.minutes) return send(res, 400, { error: 'Dauer fehlt' }), true;
        const until = Date.now() + min * 60000;
        const entry = { until, reason: reason || 'Timeout', by: actor ? nameOf(actor) : 'Admin-Key', at: Date.now(), timeout: true };
        t.ban = entry;
        ctx.kick(tid);
        let discord = false;
        if (t.discord && t.discord.id && t.discord.verified) {
          if (!Array.isArray(data.discordActions)) data.discordActions = [];
          data.discordActions.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: 'timeout', discordId: t.discord.id, minutes: Math.min(min, 40320), reason: reason || 'Granit-Timeout' });
          discord = true;
        }
        log(actor, 'Timeout', tid, { detail: `${min} min${reason ? ' – ' + reason : ''}${discord ? ' (+ Discord)' : ''}` });
        save();
        console.log(`[team] Timeout für ${t.name}: ${min} min von ${entry.by}`);
        return send(res, 200, { ok: true, name: t.name, minutes: min, discord }), true;
      }
      if (M === 'POST' && (p === '/api/admin/unban' || p === '/api/admin/unmute')) {
        const isBan = p === '/api/admin/unban';
        if (!need(isBan ? 'ban' : 'mute')) return send(res, 403, { error: 'Kein Zugriff' }), true;
        if (isBan) delete t.ban; else delete t.mute;
        log(actor, isBan ? 'Entbannt' : 'Stummschaltung aufgehoben', tid, {});
        save();
        return send(res, 200, { ok: true, name: t.name }), true;
      }
      return send(res, 404, { error: 'Unbekannt' }), true;
    }
    return false;
  }

  return { route, isBanned, banMessage, banInfo, muteInfo };
}

module.exports = { create };
