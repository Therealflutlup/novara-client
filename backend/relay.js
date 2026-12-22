// Welt-Freigabe fuer Freunde: leitet Minecraft-Verbindungen ueber das Backend weiter,
// damit Freunde einer Einzelspielerwelt beitreten koennen, ohne Portfreigabe am Router.
//
// Ablauf
//   Gastgeber  -> /api/relay/host?world=..&version=..   (Steuerverbindung, bleibt offen)
//   Freund     -> /api/relay/join?host=<uuid>           (Datenverbindung)
//   Backend    -> meldet dem Gastgeber {"type":"conn","id":..}
//   Gastgeber  -> /api/relay/accept?id=..               (Datenverbindung zur eigenen Welt)
//   Backend    -> verbindet beide Datenverbindungen 1:1
//
// WebSocket ist hier von Hand umgesetzt (keine Abhaengigkeiten).
const crypto = require('crypto');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME = 4 * 1024 * 1024;
const PENDING_MS = 20_000;

/** Kleiner WebSocket-Wrapper um einen Socket nach dem Upgrade. */
class Ws {
  constructor(socket, head) {
    this.socket = socket;
    this.buf = head && head.length ? Buffer.from(head) : Buffer.alloc(0);
    this.frag = [];
    this.fragOp = 0;
    this.closed = false;
    this.onmessage = null; // (data: Buffer, binary: boolean)
    this.onclose = null;
    socket.setNoDelay(true);
    socket.on('data', (d) => { this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d; this.parse(); });
    socket.on('close', () => this.finish());
    socket.on('error', () => this.finish());
    if (this.buf.length) setImmediate(() => this.parse());
  }

  parse() {
    while (this.buf.length >= 2) {
      const b0 = this.buf[0], b1 = this.buf[1];
      const fin = (b0 & 0x80) !== 0, op = b0 & 0x0f, masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (this.buf.length < 10) return; len = Number(this.buf.readBigUInt64BE(2)); off = 10; }
      if (len > MAX_FRAME) return this.close(1009);
      const need = off + (masked ? 4 : 0) + len;
      if (this.buf.length < need) return;
      let payload = this.buf.subarray(off + (masked ? 4 : 0), need);
      if (masked) {
        const k = this.buf.subarray(off, off + 4);
        payload = Buffer.from(payload);
        for (let i = 0; i < payload.length; i++) payload[i] ^= k[i & 3];
      }
      this.buf = this.buf.subarray(need);
      if (op === 0x8) return this.close();
      if (op === 0x9) { this.frame(0xA, payload); continue; }
      if (op === 0xA) continue;
      if (op === 0x1 || op === 0x2) { this.fragOp = op; this.frag = [payload]; }
      else if (op === 0x0) this.frag.push(payload);
      else continue;
      if (fin) {
        const data = this.frag.length === 1 ? this.frag[0] : Buffer.concat(this.frag);
        this.frag = [];
        if (this.onmessage) this.onmessage(data, this.fragOp === 0x2);
      }
    }
  }

  frame(op, data) {
    if (this.closed) return false;
    const len = data.length;
    let head;
    if (len < 126) { head = Buffer.alloc(2); head[1] = len; }
    else if (len < 65536) { head = Buffer.alloc(4); head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head = Buffer.alloc(10); head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
    head[0] = 0x80 | op;
    this.socket.write(head);
    return this.socket.write(data);
  }

  send(obj) { return this.frame(0x1, Buffer.from(JSON.stringify(obj))); }
  sendBinary(buf) { return this.frame(0x2, buf); }

  close(code = 1000) {
    if (this.closed) return;
    try { const b = Buffer.alloc(2); b.writeUInt16BE(code); this.frame(0x8, b); } catch { /* egal */ }
    this.finish();
    try { this.socket.end(); } catch { /* egal */ }
    setTimeout(() => { try { this.socket.destroy(); } catch { /* egal */ } }, 1000).unref();
  }

  finish() {
    if (this.closed) return;
    this.closed = true;
    if (this.onclose) this.onclose();
  }
}

/** Rohe TCP-Verbindung (Minecraft ueber die Granit-Adresse), sieht fuer pipe() aus wie ein Ws. */
class TcpSide {
  constructor(socket) {
    this.socket = socket; this.closed = false; this.onmessage = null; this.onclose = null;
    socket.on('data', (d) => { if (this.onmessage) this.onmessage(d, true); });
    socket.on('close', () => this.finish());
    socket.on('error', () => this.finish());
  }
  parse() {}
  sendBinary(buf) { if (this.closed) return false; return this.socket.write(buf); }
  close() { if (this.closed) return; this.finish(); try { this.socket.end(); } catch { /* egal */ } setTimeout(() => { try { this.socket.destroy(); } catch { /* egal */ } }, 1000).unref(); }
  finish() { if (this.closed) return; this.closed = true; if (this.onclose) this.onclose(); }
}

function accept(req, socket, head) {
  const key = req.headers['sec-websocket-key'];
  if (!key || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') { socket.destroy(); return null; }
  const acc = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${acc}\r\n\r\n`);
  return new Ws(socket, head);
}

function reject(socket, code, text) {
  try { socket.end(`HTTP/1.1 ${code} ${text}\r\nContent-Type: text/plain; charset=utf-8\r\nConnection: close\r\n\r\n${text}`); } catch { /* egal */ }
}

/** Verbindet zwei Datenverbindungen, mit Drosselung, falls eine Seite nicht hinterherkommt. */
function pipe(a, b) {
  const link = (from, to) => {
    from.onmessage = (data) => {
      if (!to.sendBinary(data)) { from.socket.pause(); to.socket.once('drain', () => from.socket.resume()); }
    };
    from.onclose = () => to.close();
  };
  link(a, b);
  link(b, a);
}

function create({ auth, data, onChange }) {
  const rooms = new Map();    // host-uuid -> { ws, world, version, since, players }
  const pending = new Map();  // conn-id -> { ws, host, guest, at }

  const friendsOf = (id) => (data.users[id] && Array.isArray(data.users[id].friends) ? data.users[id].friends : []);
  const nameOf = (id) => (data.users[id] && data.users[id].name) || '?';
  let extraAllow = () => false; // z. B. gleiche Party
  const mayJoin = (viewer, host) => viewer === host || friendsOf(host).includes(viewer) || !!extraAllow(viewer, host);

  function roomFor(viewer, host) {
    const r = rooms.get(host);
    if (!r || r.ws.closed) return null;
    if (!mayJoin(viewer, host)) return null;
    return { world: r.world, version: r.version, since: r.since, players: r.players, desc: r.desc || null, icon: r.icon || null, server: !!r.server };
  }

  /** Minecraft-Verbindung von der Granit-Adresse an den Gastgeber weiterreichen. first = schon gelesene Bytes. */
  function openTcp(host, socket, first, kind, label) {
    const room = rooms.get(host);
    if (!room || room.ws.closed) return false;
    const side = new TcpSide(socket);
    const cid = crypto.randomBytes(12).toString('hex');
    const queue = [Buffer.from(first)];
    pending.set(cid, { ws: side, host, guest: null, label, kind, at: Date.now(), queue });
    side.onmessage = (d) => { queue.push(d); if (queue.length > 64) socket.pause(); };
    side.onclose = () => pending.delete(cid);
    room.ws.send({ type: 'conn', id: cid, guest: label || '', kind, via: 'adresse' });
    setTimeout(() => { const x = pending.get(cid); if (x) { pending.delete(cid); x.ws.close(); } }, PENDING_MS).unref();
    return true;
  }

  function upgrade(req, socket, head) {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    if (!p.startsWith('/api/relay/')) return false;
    // Anmeldung: Bearer-Header oder ?token= (die Java-WebSocket-Klasse kann beides)
    if (!req.headers.authorization && url.searchParams.get('token')) req.headers.authorization = 'Bearer ' + url.searchParams.get('token');
    const id = auth(req);
    if (!id) { reject(socket, 401, 'Nicht angemeldet'); return true; }

    if (p === '/api/relay/host') {
      const old = rooms.get(id);
      if (old) old.ws.close();
      const ws = accept(req, socket, head);
      if (!ws) return true;
      const room = {
        ws, since: Date.now(), players: 0,
        world: String(url.searchParams.get('world') || 'Welt').slice(0, 40),
        version: String(url.searchParams.get('version') || '').slice(0, 20),
      };
      rooms.set(id, room);
      console.log(`[welt] ${nameOf(id)} öffnet „${room.world}“ (${room.version}) für Freunde`);
      ws.send({ type: 'ready' });
      ws.onmessage = (buf) => {
        try {
          const m = JSON.parse(buf.toString());
          if (m.type === 'players') room.players = Math.max(0, Math.min(999, m.count | 0));
          if (m.type === 'info') {
            room.desc = String(m.desc || '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 140);
            room.icon = typeof m.icon === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(m.icon) && m.icon.length < 60000 ? m.icon : null;
            room.server = !!m.server;
            if (onChange) onChange(id);
          }
        } catch { /* egal */ }
      };
      ws.onclose = () => {
        if (rooms.get(id) === room) rooms.delete(id);
        console.log(`[welt] ${nameOf(id)} hat die Welt geschlossen`);
        if (onChange) onChange(id);
      };
      // Verbindung lebendig halten (Funnel/Proxys trennen sonst ruhige Verbindungen)
      const ping = setInterval(() => { if (ws.closed) clearInterval(ping); else ws.frame(0x9, Buffer.alloc(0)); }, 25_000);
      ping.unref();
      if (onChange) onChange(id);
      return true;
    }

    if (p === '/api/relay/join') {
      const host = String(url.searchParams.get('host') || '');
      const room = rooms.get(host);
      if (!room || room.ws.closed) { reject(socket, 404, 'Die Welt ist nicht mehr offen'); return true; }
      if (!mayJoin(id, host)) { reject(socket, 403, 'Nur Freunde können beitreten'); return true; }
      const ws = accept(req, socket, head);
      if (!ws) return true;
      const cid = crypto.randomBytes(12).toString('hex');
      const queue = [];
      pending.set(cid, { ws, host, guest: id, at: Date.now(), queue });
      ws.onmessage = (d) => { queue.push(d); if (queue.length > 64) ws.socket.pause(); }; // bis der Gastgeber annimmt
      ws.onclose = () => pending.delete(cid);
      room.ws.send({ type: 'conn', id: cid, guest: nameOf(id) });
      setTimeout(() => { const x = pending.get(cid); if (x) { pending.delete(cid); x.ws.close(1011); } }, PENDING_MS).unref();
      return true;
    }

    if (p === '/api/relay/accept') {
      const cid = String(url.searchParams.get('id') || '');
      const x = pending.get(cid);
      if (!x || x.host !== id) { reject(socket, 404, 'Unbekannte Verbindung'); return true; }
      pending.delete(cid);
      const ws = accept(req, socket, head);
      if (!ws) { x.ws.close(); return true; }
      if (x.kind !== 'status') console.log(`[welt] ${x.guest ? nameOf(x.guest) : x.label} betritt die Welt von ${nameOf(id)}${x.kind ? ' (über die Adresse)' : ''}`);
      for (const d of x.queue) ws.sendBinary(d);
      pipe(x.ws, ws);
      x.ws.socket.resume();
      x.ws.parse();
      const room = rooms.get(id);
      if (room && x.kind !== 'status') room.players++;
      return true;
    }

    reject(socket, 404, 'Unbekannt');
    return true;
  }

  return { upgrade, roomFor, rooms, openTcp, setAllow: (fn) => { extraAllow = fn; } };
}

module.exports = { create, Ws, accept, reject };
