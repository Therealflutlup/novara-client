'use strict';
// Server-Panel auf der Website (granit-client.de/panel.html)
//
// Die Minecraft-Server laufen im Granit-Launcher auf dem PC des Besitzers.
// Der Launcher haelt eine Steuerverbindung offen:  Launcher -> /api/panel/agent (WebSocket)
// Das Panel im Browser ruft normale HTTP-Routen auf; das Backend prueft die Rechte
// und reicht erlaubte Anfragen an den Launcher weiter ({type:'req'} -> {type:'res'}).
//
// Rollen pro Server (der Besitzer darf immer alles):
//   viewer   – Status und Konsole ansehen
//   operator – + Starten/Stoppen/Neustart, Befehle, Spieler
//   manager  – + Dateien, Backups, Plugins, Einstellungen
//   admin    – + Mitglieder verwalten
const crypto = require('crypto');
const { accept, reject } = require('./relay');

const ROLES = ['viewer', 'operator', 'manager', 'admin'];
const ROLE_NAMES = { viewer: 'Zuschauer', operator: 'Operator', manager: 'Verwalter', admin: 'Admin', owner: 'Besitzer' };
const LEVEL = { viewer: 1, operator: 2, manager: 3, admin: 4, owner: 5 };
// Welche Aktion welche Rolle braucht
const OPS = {
  status: 'viewer', console: 'viewer', players: 'viewer',
  start: 'operator', stop: 'operator', restart: 'operator', kill: 'operator', command: 'operator',
  'files.list': 'manager', 'files.read': 'manager', 'files.write': 'manager', 'files.mkdir': 'manager',
  'files.rename': 'manager', 'files.delete': 'manager', 'files.download': 'manager', 'files.unzip': 'manager',
  'backups.list': 'manager', 'backups.create': 'manager', 'backups.restore': 'manager', 'backups.delete': 'manager', 'backups.download': 'manager',
  'settings.get': 'manager', 'settings.save': 'manager',
  'software.types': 'manager', 'software.versions': 'manager', 'software.change': 'manager',
  'plugins.list': 'manager', 'plugins.toggle': 'manager', 'plugins.remove': 'manager',
};
const REQ_TIMEOUT = 60_000;
const LOG_KEEP = 400;

function create({ data, save, send, readBody, readBigBody, auth, webTokens, G, domain }) {
  const DOMAIN = domain || 'granit-client.de';
  if (!data.panel || typeof data.panel !== 'object') data.panel = {};
  if (!data.panel.servers) data.panel.servers = {}; // sid -> { owner, id, name, version, members: {uuid: role}, seen }
  const P = data.panel;
  const agents = new Map();   // owner-uuid -> { ws, servers: Map(localId -> status), pending: Map(rid -> {resolve,reject,t}) }
  const logs = new Map();     // sid -> { lines: [{n, t}], n }
  const codes = new Map();    // code -> { uuid, exp }
  const nameOf = (id) => (data.users[id] && data.users[id].name) || '?';
  const sidOf = (owner, id) => crypto.createHash('sha256').update(owner + '\0' + id).digest('hex').slice(0, 16);

  function roleIn(srv, uuid) {
    if (!srv || !uuid) return null;
    if (srv.owner === uuid) return 'owner';
    const r = srv.members && srv.members[uuid];
    return ROLES.includes(r) ? r : null;
  }
  const may = (role, need) => !!role && LEVEL[role] >= LEVEL[need];

  function liveOf(srv) {
    const a = agents.get(srv.owner);
    if (!a || a.ws.closed) return null;
    return a.servers.get(srv.id) || null;
  }
  function addressOf(owner) {
    const u = data.users[owner];
    if (!u || !u.address || !data.addresses || data.addresses[u.address] !== owner) return null;
    return { address: `${u.address}.${DOMAIN}`, custom: u.customDomain && u.domainOk ? u.customDomain : null };
  }
  function view(sid, srv, uuid) {
    const role = roleIn(srv, uuid);
    const live = liveOf(srv);
    return {
      sid, name: srv.name, version: srv.version || '', owner: { uuid: srv.owner, name: nameOf(srv.owner) },
      role, roleName: ROLE_NAMES[role], online: !!live, status: live ? live.status : { running: false },
      port: live ? live.port : null, ram: live ? live.ram : null, seen: srv.seen || null,
      perms: Object.keys(OPS).filter((op) => may(role, OPS[op])),
      canMembers: may(role, 'admin'), isOwner: role === 'owner', address: addressOf(srv.owner),
    };
  }

  function pushLog(sid, line) {
    let L = logs.get(sid);
    if (!L) logs.set(sid, (L = { lines: [], n: 0 }));
    L.n++;
    L.lines.push({ n: L.n, t: String(line).slice(0, 2000) });
    if (L.lines.length > LOG_KEEP) L.lines.splice(0, L.lines.length - LOG_KEEP);
  }

  // ---------- Launcher-Verbindung ----------
  function upgrade(req, socket, head) {
    const url = new URL(req.url, 'http://x');
    if (url.pathname !== '/api/panel/agent') return false;
    if (!req.headers.authorization && url.searchParams.get('token')) req.headers.authorization = 'Bearer ' + url.searchParams.get('token');
    // Nur echte Launcher-Tokens, keine Web-Panel-Tokens
    if (/^Bearer web-/.test(req.headers.authorization || '')) { reject(socket, 403, 'Nicht erlaubt'); return true; }
    const id = auth(req);
    if (!id) { reject(socket, 401, 'Nicht angemeldet'); return true; }
    const ws = accept(req, socket, head);
    if (!ws) return true;
    const old = agents.get(id);
    if (old) try { old.ws.close(); } catch { /* egal */ }
    const a = { ws, servers: new Map(), pending: new Map(), since: Date.now() };
    agents.set(id, a);
    console.log(`[panel] Launcher von ${nameOf(id)} verbunden`);
    ws.onmessage = (buf) => {
      let m; try { m = JSON.parse(buf.toString()); } catch { return; }
      if (m.type === 'servers' && Array.isArray(m.servers)) {
        a.servers.clear();
        let changed = false;
        for (const s of m.servers.slice(0, 30)) {
          const lid = String(s.id || '').slice(0, 64);
          if (!/^[A-Za-z0-9_-]{1,64}$/.test(lid)) continue;
          const sid = sidOf(id, lid);
          a.servers.set(lid, { status: clean(s.status), port: s.port | 0, ram: s.ram | 0, sid });
          const name = String(s.name || 'Server').replace(/[\u0000-\u001f]/g, ' ').slice(0, 40);
          const version = String(s.version || '').slice(0, 20);
          const cur = P.servers[sid];
          if (!cur) { P.servers[sid] = { owner: id, id: lid, name, version, members: {}, seen: Date.now() }; changed = true; }
          else if (cur.name !== name || cur.version !== version) { cur.name = name; cur.version = version; changed = true; }
          P.servers[sid].seen = Date.now();
        }
        // Server, die es im Launcher nicht mehr gibt, nach 30 Tagen aufraeumen
        for (const [sid, s] of Object.entries(P.servers)) {
          if (s.owner === id && !a.servers.has(s.id) && m.full && Date.now() - (s.seen || 0) > 30 * 864e5) { delete P.servers[sid]; changed = true; }
        }
        if (changed) save();
      } else if (m.type === 'state') {
        const s = a.servers.get(String(m.id));
        if (s) s.status = clean(m.status);
      } else if (m.type === 'log') {
        const s = a.servers.get(String(m.id));
        if (s && typeof m.line === 'string') pushLog(s.sid, m.line);
      } else if (m.type === 'logs') {
        const s = a.servers.get(String(m.id));
        if (s && Array.isArray(m.lines)) { logs.delete(s.sid); for (const l of m.lines.slice(-LOG_KEEP)) pushLog(s.sid, String(l)); }
      } else if (m.type === 'res') {
        const p = a.pending.get(m.rid);
        if (!p) return;
        a.pending.delete(m.rid);
        clearTimeout(p.t);
        if (m.ok) p.resolve(m.data); else p.reject(new Error(String(m.error || 'Fehler').slice(0, 300)));
      }
    };
    ws.onclose = () => {
      if (agents.get(id) === a) agents.delete(id);
      for (const p of a.pending.values()) { clearTimeout(p.t); p.reject(new Error('Launcher getrennt')); }
      console.log(`[panel] Launcher von ${nameOf(id)} getrennt`);
    };
    const ping = setInterval(() => { if (ws.closed) clearInterval(ping); else ws.frame(0x9, Buffer.alloc(0)); }, 25_000);
    ping.unref();
    ws.send({ type: 'hello' });
    return true;
  }
  function clean(st) {
    st = st && typeof st === 'object' ? st : {};
    return { running: !!st.running, ready: !!st.ready, players: Math.max(0, st.players | 0), since: Number(st.since) || null, granit: String(st.granit || '').slice(0, 12), busy: String(st.busy || '').slice(0, 60) };
  }

  function ask(srv, op, args, actor) {
    const a = agents.get(srv.owner);
    if (!a || a.ws.closed) return Promise.reject(new Error('Der Launcher des Besitzers ist gerade nicht geöffnet.'));
    if (!a.servers.has(srv.id)) return Promise.reject(new Error('Der Server ist im Launcher nicht mehr vorhanden.'));
    return new Promise((resolve, rej) => {
      const rid = crypto.randomBytes(8).toString('hex');
      const t = setTimeout(() => { a.pending.delete(rid); rej(new Error('Der Launcher antwortet nicht.')); }, REQ_TIMEOUT);
      a.pending.set(rid, { resolve, reject: rej, t });
      a.ws.send({ type: 'req', rid, id: srv.id, op, args: args || {}, by: nameOf(actor) });
    });
  }

  function myServers(uuid) {
    const out = [];
    for (const [sid, srv] of Object.entries(P.servers)) if (roleIn(srv, uuid)) out.push(view(sid, srv, uuid));
    out.sort((x, y) => (y.isOwner - x.isOwner) || x.name.localeCompare(y.name));
    return out;
  }

  // ---------- HTTP ----------
  async function route(req, res, p) {
    if (!p.startsWith('/api/panel/')) return false;
    const M = req.method;
    const url = new URL(req.url, 'http://x');

    // Code im Launcher erzeugen (nur mit Launcher-Token)
    if (M === 'POST' && p === '/api/panel/code') {
      if (/^Bearer web-/.test(req.headers.authorization || '')) return send(res, 403, { error: 'Codes nur aus dem Launcher' }), true;
      const id = auth(req);
      if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let code = '';
      for (const x of crypto.randomBytes(8)) code += alphabet[x % alphabet.length];
      for (const [k, v] of codes) if (v.uuid === id || v.exp < Date.now()) codes.delete(k);
      codes.set(code, { uuid: id, exp: Date.now() + 5 * 60 * 1000 });
      return send(res, 200, { code: code.slice(0, 4) + '-' + code.slice(4), expiresIn: 300 }), true;
    }
    // Website: mit Code anmelden
    if (M === 'POST' && p === '/api/panel/login') {
      const b = await readBody(req).catch(() => ({}));
      const code = String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const c = codes.get(code);
      if (!c || c.exp < Date.now()) return send(res, 401, { error: 'Code ungültig oder abgelaufen' }), true;
      codes.delete(code);
      const token = 'web-' + crypto.randomBytes(24).toString('hex');
      webTokens.set(token, { uuid: c.uuid, exp: Date.now() + 12 * 60 * 60 * 1000 });
      console.log(`[panel] ${nameOf(c.uuid)} meldet sich im Server-Panel an`);
      return send(res, 200, { token, uuid: c.uuid, name: nameOf(c.uuid) }), true;
    }

    const id = auth(req);
    if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;

    if (M === 'GET' && p === '/api/panel/me') {
      const a = agents.get(id);
      return send(res, 200, { uuid: id, name: nameOf(id), local: !!(data.users[id] && data.users[id].local), launcher: !!(a && !a.ws.closed), servers: myServers(id) }), true;
    }
    if (M === 'GET' && p === '/api/panel/servers') return send(res, 200, { servers: myServers(id) }), true;

    const m = /^\/api\/panel\/servers\/([a-f0-9]{16})(?:\/(.+))?$/.exec(p);
    if (!m) return send(res, 404, { error: 'Unbekannt' }), true;
    const sid = m[1], sub = m[2] || '';
    const srv = P.servers[sid];
    const role = roleIn(srv, id);
    if (!role) return send(res, 404, { error: 'Server nicht gefunden' }), true;

    if (M === 'GET' && sub === '') return send(res, 200, view(sid, srv, id)), true;

    // Konsole lesen (Polling)
    if (M === 'GET' && sub === 'console') {
      const after = Number(url.searchParams.get('after') || 0);
      const L = logs.get(sid) || { lines: [], n: 0 };
      return send(res, 200, { n: L.n, lines: L.lines.filter((l) => l.n > after), live: view(sid, srv, id) }), true;
    }

    // Mitglieder
    if (sub === 'members') {
      if (M === 'GET') {
        return send(res, 200, {
          owner: { uuid: srv.owner, name: nameOf(srv.owner) },
          members: Object.entries(srv.members || {}).map(([u, r]) => ({ uuid: u, name: nameOf(u), role: r, roleName: ROLE_NAMES[r] })),
          roles: ROLES.map((r) => ({ id: r, name: ROLE_NAMES[r] })),
        }), true;
      }
      if (!may(role, 'admin')) return send(res, 403, { error: 'Nur Admins und der Besitzer dürfen Rechte vergeben' }), true;
      const b = await readBody(req).catch(() => ({}));
      const tid = G.findUser(String(b.name || b.uuid || '').trim());
      if (!tid) return send(res, 404, { error: 'Spieler nicht gefunden – er muss Granit einmal benutzt haben' }), true;
      if (tid === srv.owner) return send(res, 400, { error: 'Das ist der Besitzer' }), true;
      srv.members = srv.members || {};
      const cur = srv.members[tid];
      // Admins duerfen keine anderen Admins aendern/entfernen – nur der Besitzer
      if (role !== 'owner' && cur === 'admin' && tid !== id) return send(res, 403, { error: 'Nur der Besitzer kann Admins ändern' }), true;
      if (M === 'DELETE') { delete srv.members[tid]; save(); return send(res, 200, { ok: true }), true; }
      if (M === 'POST') {
        const r = String(b.role || 'viewer');
        if (!ROLES.includes(r)) return send(res, 400, { error: 'Unbekannte Rolle' }), true;
        if (r === 'admin' && role !== 'owner') return send(res, 403, { error: 'Nur der Besitzer kann Admins ernennen' }), true;
        if (!cur && Object.keys(srv.members).length >= 50) return send(res, 400, { error: 'Höchstens 50 Mitglieder' }), true;
        srv.members[tid] = r; save();
        console.log(`[panel] ${nameOf(id)} gibt ${nameOf(tid)} die Rolle ${r} auf „${srv.name}“`);
        return send(res, 200, { ok: true, name: nameOf(tid) }), true;
      }
    }
    // Server verlassen (Mitglied)
    if (M === 'POST' && sub === 'leave') {
      if (role === 'owner') return send(res, 400, { error: 'Der Besitzer kann nicht austreten' }), true;
      delete srv.members[id]; save();
      return send(res, 200, { ok: true }), true;
    }

    // Aktionen beim Launcher
    if (M === 'POST' && sub.startsWith('op/')) {
      const op = sub.slice(3);
      if (!OPS[op]) return send(res, 404, { error: 'Unbekannte Aktion' }), true;
      if (!may(role, OPS[op])) return send(res, 403, { error: 'Dafür fehlen dir die Rechte' }), true;
      let args;
      try { args = await (op === 'files.write' ? readBigBody(req, 6 * 1024 * 1024) : readBody(req)); } catch (e) { return send(res, 400, { error: e.message }), true; }
      try {
        const out = await ask(srv, op, args, id);
        if (['start', 'stop', 'restart', 'kill', 'command', 'files.write', 'files.delete', 'files.rename', 'backups.restore', 'backups.delete', 'settings.save', 'software.change'].includes(op)) {
          const what = op === 'command' ? '/' + String(args.cmd || '').slice(0, 80) : op;
          if (role !== 'owner') pushLog(sid, `[Panel] ${nameOf(id)}: ${what}`);
        }
        return send(res, 200, out === undefined ? { ok: true } : out), true;
      } catch (e) { return send(res, 502, { error: e.message }), true; }
    }
    return send(res, 404, { error: 'Unbekannt' }), true;
  }

  return { route, upgrade };
}

module.exports = { create };
