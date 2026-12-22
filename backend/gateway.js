// Granit-Adressen: jeder Spieler kann sich "name.granit-client.de" sichern.
// Das Backend nimmt normale Minecraft-Verbindungen an (TCP, Port 25565), liest aus dem
// Handshake, welche Adresse gemeint ist, und leitet die Verbindung ueber die bestehende
// Granit-Freigabe (relay.js) an den Server des Besitzers weiter. Keine Portfreigabe beim Besitzer noetig.
'use strict';
const net = require('net');
const dns = require('dns').promises;

const RESERVED = new Set(['www', 'mail', 'smtp', 'imap', 'pop', 'ftp', 'api', 'team', 'admin', 'play', 'mc', 'granit', 'novara', 'server',
  'shop', 'status', 'cdn', 'static', 'dev', 'test', 'staging', 'support', 'help', 'discord', 'download', 'downloads', 'blog', 'news', 'ns1', 'ns2']);

// ---------- Minecraft-Protokoll (nur das Noetigste) ----------
function readVarInt(buf, off) {
  let val = 0, shift = 0, pos = off;
  while (true) {
    if (pos >= buf.length) return null;
    const b = buf[pos++];
    val |= (b & 0x7f) << shift;
    if (!(b & 0x80)) return { value: val, size: pos - off };
    shift += 7;
    if (shift > 35) throw new Error('VarInt zu lang');
  }
}
function writeVarInt(v) {
  const out = [];
  v >>>= 0;
  do { let b = v & 0x7f; v >>>= 7; if (v) b |= 0x80; out.push(b); } while (v);
  return Buffer.from(out);
}
function mcString(s) { const b = Buffer.from(s, 'utf8'); return Buffer.concat([writeVarInt(b.length), b]); }
function packet(id, body) { const inner = Buffer.concat([writeVarInt(id), body]); return Buffer.concat([writeVarInt(inner.length), inner]); }
/** Liest ein Paket ab off; null = noch nicht genug Daten. */
function readPacket(buf, off) {
  const len = readVarInt(buf, off);
  if (!len) return null;
  if (len.value > 32768) throw new Error('Paket zu gross');
  const start = off + len.size, end = start + len.value;
  if (buf.length < end) return null;
  const id = readVarInt(buf, start);
  return { id: id.value, data: buf.subarray(start + id.size, end), end };
}
function readString(buf, off) {
  const l = readVarInt(buf, off);
  if (!l) return null;
  const s = off + l.size;
  if (buf.length < s + l.value) return null;
  return { value: buf.subarray(s, s + l.value).toString('utf8'), end: s + l.value };
}

function create(ctx) {
  const { data, save, send, readBody, auth, relay, G, domain } = ctx;
  const DOMAIN = String(domain || 'granit-client.de').toLowerCase();
  if (!data.addresses || typeof data.addresses !== 'object') data.addresses = {}; // name -> uuid
  if (!data.domains || typeof data.domains !== 'object') data.domains = {}; // eigene Domain -> uuid
  const user = (id) => (id && data.users[id]) || null;
  const nameOf = (id) => (user(id) && user(id).name) || '?';
  const addressOf = (id) => { const u = user(id); return u && u.address && data.addresses[u.address] === id ? u.address : null; };
  const fullOf = (name) => `${name}.${DOMAIN}`;

  function checkName(n) {
    const name = String(n || '').trim().toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]{1,18}[a-z0-9])$/.test(name)) return { error: '3–20 Zeichen: Buchstaben, Zahlen und Bindestrich (nicht am Anfang/Ende)' };
    if (name.includes('--')) return { error: 'Keine zwei Bindestriche hintereinander' };
    if (RESERVED.has(name)) return { error: 'Diese Adresse ist reserviert' };
    return { name };
  }
  // ---------- Eigene Domain (z. B. play.meinserver.de) ----------
  function checkDomain(d) {
    const dom = String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/:].*$/, '').replace(/\.$/, '');
    if (!dom) return { error: 'Bitte eine Domain eingeben' };
    if (dom.length > 253 || !/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(dom)) return { error: 'Das ist keine gültige Domain (z. B. play.meinserver.de)' };
    if (dom === DOMAIN || dom.endsWith('.' + DOMAIN)) return { error: `Für ${DOMAIN} nutzt du einfach deine Granit-Adresse` };
    return { dom };
  }
  const domainOf = (id) => { const u = user(id); return u && u.customDomain && data.domains[u.customDomain] === id ? u.customDomain : null; };
  let lastIp = process.env.MC_PUBLIC_IP || null;
  dns.resolve4('granit-test-x.' + DOMAIN).then((l) => { if (l.length && !lastIp) lastIp = l[0]; }).catch(() => {});
  /** Prüft, ob die Domain per CNAME auf name.granit-client.de oder per A-Eintrag auf dieselbe IP zeigt. */
  async function verifyDomain(dom, sub) {
    const target = fullOf(sub);
    try {
      const c = await dns.resolveCname(dom);
      if (c.some((x) => x.replace(/\.$/, '').toLowerCase() === target)) return { ok: true, how: 'CNAME' };
    } catch { /* kein CNAME */ }
    let mine = [];
    try { mine = await dns.resolve4(target); } catch { /* Wildcard fehlt */ }
    if (mine.length) lastIp = mine[0];
    if (!mine.length) return { ok: false, why: `${target} ist im DNS noch nicht eingerichtet.` };
    let theirs = [];
    try { theirs = await dns.resolve4(dom); } catch { /* noch nichts */ }
    if (!theirs.length) return { ok: false, why: `${dom} zeigt noch nirgendwo hin. DNS-Änderungen brauchen manchmal bis zu einer Stunde.` };
    if (theirs.some((ip) => mine.includes(ip))) return { ok: true, how: 'A' };
    return { ok: false, why: `${dom} zeigt auf ${theirs.join(', ')} statt auf ${mine.join(', ')}.` };
  }
  async function recheck(id) {
    const u = user(id), dom = domainOf(id), sub = addressOf(id);
    if (!u || !dom) return;
    if (!sub) { u.domainOk = false; u.domainWhy = 'Erst eine Granit-Adresse sichern.'; return; }
    const r = await verifyDomain(dom, sub);
    u.domainOk = !!r.ok; u.domainWhy = r.ok ? '' : r.why; u.domainChecked = Date.now();
  }
  // Alle 6 Stunden neu prüfen, damit eine umgezogene Domain nicht weiter auf einen fremden Server zeigt
  setInterval(async () => {
    for (const id of new Set(Object.values(data.domains))) { try { await recheck(id); } catch { /* weiter */ } }
    save();
  }, 6 * 3600_000).unref();

  function view(id) {
    const a = addressOf(id), u = user(id);
    const room = relay.rooms.get(id);
    const cd = domainOf(id);
    return { address: a ? fullOf(a) : null, name: a, public: !!(u && u.addressPublic), domain: DOMAIN, online: !!(room && !room.ws.closed),
      custom: cd ? { domain: cd, ok: !!u.domainOk, why: u.domainWhy || '', target: a ? fullOf(a) : null, ip: lastIp } : null };
  }

  // ---------- HTTP ----------
  async function route(req, res, p) {
    const M = req.method;
    if (p === '/api/me/address/domain' || p === '/api/me/address/domain/check') {
      const id = auth(req);
      if (!id || !data.users[id]) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const u = user(id);
      if (M === 'DELETE' && p === '/api/me/address/domain') {
        const old = domainOf(id);
        if (old) delete data.domains[old];
        delete u.customDomain; delete u.domainOk; delete u.domainWhy; save();
        return send(res, 200, view(id)), true;
      }
      if (M !== 'POST') return send(res, 405, { error: 'Nicht erlaubt' }), true;
      if (!addressOf(id)) return send(res, 400, { error: 'Sichere zuerst deine Granit-Adresse.' }), true;
      if (p === '/api/me/address/domain') {
        const b = await readBody(req).catch(() => ({}));
        const c = checkDomain(b.domain);
        if (c.error) return send(res, 400, { error: c.error }), true;
        const owner = data.domains[c.dom];
        if (owner && owner !== id) return send(res, 409, { error: `${c.dom} nutzt schon ein anderer Granit-Spieler` }), true;
        const old = domainOf(id);
        if (old && old !== c.dom) delete data.domains[old];
        data.domains[c.dom] = id; u.customDomain = c.dom;
        console.log(`[domain] ${u.name} -> ${c.dom}`);
      }
      await recheck(id).catch(() => {});
      save();
      return send(res, 200, view(id)), true;
    }
    if (p === '/api/me/address' || p === '/api/me/address/public') {
      const id = auth(req);
      if (!id || !data.users[id]) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      if (M === 'GET' && p === '/api/me/address') return send(res, 200, view(id)), true;
      const b = await readBody(req).catch(() => ({}));
      const u = user(id);
      if (M === 'POST' && p === '/api/me/address/public') {
        u.addressPublic = !!b.public; save();
        return send(res, 200, view(id)), true;
      }
      if (M === 'POST' && p === '/api/me/address') {
        const c = checkName(b.name);
        if (c.error) return send(res, 400, { error: c.error }), true;
        const owner = data.addresses[c.name];
        if (owner && owner !== id) return send(res, 409, { error: `${fullOf(c.name)} ist schon vergeben` }), true;
        if (u.address && data.addresses[u.address] === id && u.address !== c.name) delete data.addresses[u.address];
        data.addresses[c.name] = id; u.address = c.name;
        save();
        console.log(`[adresse] ${u.name} -> ${fullOf(c.name)}`);
        if (domainOf(id)) recheck(id).then(save).catch(() => {});
        return send(res, 200, view(id)), true;
      }
      if (M === 'DELETE' && p === '/api/me/address') {
        if (u.address && data.addresses[u.address] === id) delete data.addresses[u.address];
        delete u.address; save();
        return send(res, 200, view(id)), true;
      }
    }
    if (M === 'POST' && p === '/api/admin/address/remove') {
      const actor = auth(req);
      const role = actor ? G.roleOf(actor) : (ctx.isAdminKey(req) ? 'owner' : null);
      if (!role || !(G.PERMS[role] || []).includes('ban')) return send(res, 403, { error: 'Kein Zugriff' }), true;
      const b = await readBody(req).catch(() => ({}));
      const tid = G.findUser(b.target);
      if (!tid) return send(res, 404, { error: 'Spieler nicht gefunden' }), true;
      const u = user(tid);
      if (u.address && data.addresses[u.address] === tid) delete data.addresses[u.address];
      const old = u.address; delete u.address; save();
      if (ctx.log) ctx.log(actor, 'Adresse entfernt', tid, { detail: old ? fullOf(old) : '' });
      return send(res, 200, { ok: true }), true;
    }
    return false;
  }

  // ---------- Minecraft-Gateway ----------
  const perIp = new Map(); // ip -> [Zeitpunkte]
  function tooMany(ip) {
    const now = Date.now();
    const l = (perIp.get(ip) || []).filter((t) => now - t < 10_000);
    l.push(now); perIp.set(ip, l);
    return l.length > 20;
  }
  setInterval(() => { const now = Date.now(); for (const [k, v] of perIp) if (!v.some((t) => now - t < 10_000)) perIp.delete(k); }, 60_000).unref();

  const json = (o) => JSON.stringify(o);
  const kickLogin = (sock, text) => { try { sock.end(packet(0x00, mcString(json({ text })))); } catch { /* egal */ } };

  function statusReply(sock, buf, off, protocol, motd, sub) {
    // Status-Anfrage (0x00) beantworten, dann Ping (0x01) zurueckspiegeln
    const status = { version: { name: '§cOffline', protocol: -1 }, players: { max: 0, online: 0 }, description: { text: motd + (sub ? '\n§7' + sub : '') } };
    let answered = false;
    let rest = buf.subarray(off);
    const handle = () => {
      while (true) {
        let pk;
        try { pk = readPacket(rest, 0); } catch { sock.destroy(); return; }
        if (!pk) return;
        rest = rest.subarray(pk.end);
        if (pk.id === 0x00 && !answered) { answered = true; sock.write(packet(0x00, mcString(json(status)))); }
        else if (pk.id === 0x01) { sock.end(packet(0x01, pk.data)); return; }
      }
    };
    sock.removeAllListeners('data');
    sock.on('data', (d) => { rest = Buffer.concat([rest, d]); handle(); });
    handle();
    void protocol;
  }

  function onConnection(sock, viaProxy) {
    const ip = (viaProxy && viaProxy.ip) || String(sock.remoteAddress || '').replace(/^::ffff:/, '');
    if (tooMany(ip)) { sock.destroy(); return; }
    sock.setNoDelay(true);
    sock.setTimeout(8000, () => sock.destroy());
    let buf = Buffer.alloc(0), done = false;
    sock.on('error', () => {});
    const onData = (d) => {
      if (done) return;
      buf = Buffer.concat([buf, d]);
      if (buf.length > 4096) { sock.destroy(); return; }
      if (buf[0] === 0xfe) { sock.destroy(); return; } // alter Ping (vor 1.7)
      let hs, ls;
      try {
        hs = readPacket(buf, 0);
        if (!hs) return;
        if (hs.id !== 0x00) { sock.destroy(); return; }
        const proto = readVarInt(hs.data, 0);
        const host = readString(hs.data, proto.size);
        if (!host) { sock.destroy(); return; }
        const next = readVarInt(hs.data, host.end + 2);
        const state = next ? next.value : 0;
        const raw = host.value.split('\0')[0].replace(/\.$/, '').toLowerCase();
        let sub = null;
        if (raw.endsWith('.' + DOMAIN)) { const s = raw.slice(0, -DOMAIN.length - 1); if (!s.includes('.')) sub = s; }
        else if (data.domains[raw]) {
          // Eigene Domain: nur wenn sie geprüft auf diesen Server zeigt
          const did = data.domains[raw], du = user(did);
          if (du && du.domainOk && du.customDomain === raw) sub = addressOf(did);
        }
        if (state === 1) {
          done = true;
          const ownerId = sub && data.addresses[sub];
          const room = ownerId && relay.rooms.get(ownerId);
          if (!room || room.ws.closed) return statusReply(sock, buf, hs.end, proto.value, sub ? (ownerId ? '§eDer Server ist gerade offline' : '§cDiese Granit-Adresse gibt es nicht') : '§6Granit §7– nutze deine Adresse name.' + DOMAIN, sub ? fullOf(sub) : '');
          sock.setTimeout(0);
          if (!relay.openTcp(ownerId, sock, buf, 'status', '')) sock.destroy();
          return;
        }
        if (state !== 2 && state !== 3) { sock.destroy(); return; }
        // Login: Namen lesen (fuer "nur Freunde")
        ls = readPacket(buf, hs.end);
        if (!ls) return;
        done = true;
        const nm = ls.id === 0x00 ? readString(ls.data, 0) : null;
        const player = nm ? nm.value.slice(0, 16) : '?';
        if (!sub) return kickLogin(sock, `Verbinde dich über deine Granit-Adresse, z. B. name.${DOMAIN}`);
        const ownerId = data.addresses[sub];
        if (!ownerId) return kickLogin(sock, `Die Adresse ${fullOf(sub)} gibt es nicht.`);
        const room = relay.rooms.get(ownerId);
        if (!room || room.ws.closed) return kickLogin(sock, `Der Server ${fullOf(sub)} ist gerade offline.\nDer Besitzer muss ihn im Granit Launcher starten.`);
        const owner = user(ownerId);
        if (!owner.addressPublic) {
          const low = player.toLowerCase();
          const pid = Object.keys(data.users).find((k) => String(data.users[k].name || '').toLowerCase() === low);
          const ok = pid && (pid === ownerId || (Array.isArray(owner.friends) && owner.friends.includes(pid)));
          if (!ok) return kickLogin(sock, `Dieser Server ist nur für Granit-Freunde von ${owner.name}.\nFreunde dich im Granit Launcher mit ${owner.name} an.`);
        }
        sock.setTimeout(0);
        console.log(`[adresse] ${player} -> ${fullOf(sub)} (${nameOf(ownerId)})`);
        if (!relay.openTcp(ownerId, sock, buf, 'join', player)) kickLogin(sock, 'Server nicht erreichbar');
      } catch { sock.destroy(); }
    };
    sock.on('data', onData);
    if (viaProxy && viaProxy.rest && viaProxy.rest.length) onData(viaProxy.rest);
  }

  // Verbindungen ueber den Weiterleitungs-Server (VPS): dort setzt nginx einen PROXY-Header (v1)
  // davor, damit hier die echte Spieler-IP ankommt. Nur von 127.0.0.1 (SSH-Tunnel) angenommen.
  function onProxyConnection(sock) {
    const from = String(sock.remoteAddress || '').replace(/^::ffff:/, '');
    if (from !== '127.0.0.1' && from !== '::1') { sock.destroy(); return; }
    let head = Buffer.alloc(0);
    sock.setTimeout(8000, () => sock.destroy());
    sock.on('error', () => {});
    const first = (d) => {
      head = Buffer.concat([head, d]);
      const nl = head.indexOf('\r\n');
      if (nl < 0) { if (head.length > 107) sock.destroy(); return; }
      sock.removeListener('data', first);
      const line = head.subarray(0, nl).toString('latin1').split(' ');
      if (line[0] !== 'PROXY') { sock.destroy(); return; }
      const ip = line[1] === 'TCP4' || line[1] === 'TCP6' ? line[2] : null;
      onConnection(sock, { ip: ip || from, rest: head.subarray(nl + 2) });
    };
    sock.on('data', first);
  }

  function listen(port) {
    if (!port) return null;
    const srv = net.createServer(onConnection);
    srv.on('error', (e) => console.error(`[adresse] Minecraft-Port ${port} geht nicht: ${e.message}`));
    srv.listen(port, () => console.log(`[adresse] Minecraft-Gateway läuft auf Port ${port} (*.${DOMAIN})`));
    return srv;
  }

  function listenProxy(port) {
    if (!port) return null;
    const srv = net.createServer(onProxyConnection);
    srv.on('error', (e) => console.error(`[adresse] Tunnel-Port ${port} geht nicht: ${e.message}`));
    srv.listen(port, '127.0.0.1', () => console.log(`[adresse] Tunnel-Eingang (PROXY-Protokoll) auf 127.0.0.1:${port}`));
    return srv;
  }

  return { route, listen, listenProxy, view, addressOf, fullOf };
}

module.exports = { create, readVarInt, writeVarInt, packet, mcString };
