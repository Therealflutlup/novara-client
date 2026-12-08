'use strict';
// Minecraft "Server List Ping": fragt Spielerzahl, MOTD und Server-Icon ab – wie das Mehrspieler-Menue.
const net = require('net');
const dns = require('dns').promises;

function varint(n) {
  const out = [];
  do {
    let b = n & 0x7f;
    n >>>= 7;
    if (n !== 0) b |= 0x80;
    out.push(b);
  } while (n !== 0);
  return Buffer.from(out);
}

function readVarint(buf, off) {
  let num = 0, shift = 0, b;
  do {
    if (off >= buf.length) return null;
    b = buf[off++];
    num |= (b & 0x7f) << shift;
    shift += 7;
    if (shift > 35) throw new Error('VarInt zu lang');
  } while (b & 0x80);
  return { value: num, offset: off };
}

function packet(id, payload) {
  const body = Buffer.concat([varint(id), payload]);
  return Buffer.concat([varint(body.length), body]);
}

function str(s) {
  const b = Buffer.from(s, 'utf8');
  return Buffer.concat([varint(b.length), b]);
}

/** Adresse aufloesen (inkl. SRV-Eintrag _minecraft._tcp). */
async function resolve(address) {
  let [host, port] = address.trim().split(':');
  port = Number(port) || 0;
  if (!port) {
    try {
      const srv = await dns.resolveSrv(`_minecraft._tcp.${host}`);
      if (srv.length) return { host: srv[0].name, port: srv[0].port, display: host };
    } catch { /* kein SRV */ }
    port = 25565;
  }
  return { host, port, display: host };
}

function textOf(desc) {
  if (!desc) return '';
  if (typeof desc === 'string') return desc;
  let t = desc.text || '';
  if (Array.isArray(desc.extra)) t += desc.extra.map(textOf).join('');
  return t;
}

async function ping(address, timeoutMs = 4000) {
  const target = await resolve(address);
  const started = Date.now();
  return new Promise((resolvePing) => {
    const sock = net.connect({ host: target.host, port: target.port });
    let data = Buffer.alloc(0);
    const done = (result) => { sock.destroy(); resolvePing(result); };
    const timer = setTimeout(() => done({ online: false, error: 'Zeitüberschreitung' }), timeoutMs);
    sock.on('error', (e) => { clearTimeout(timer); done({ online: false, error: e.code || e.message }); });
    sock.on('connect', () => {
      const port = Buffer.alloc(2);
      port.writeUInt16BE(target.port);
      // Handshake (Protokollnummer egal fuer Status, naechster Zustand 1 = Status) + Status-Anfrage
      sock.write(packet(0x00, Buffer.concat([varint(767), str(target.display), port, varint(1)])));
      sock.write(packet(0x00, Buffer.alloc(0)));
    });
    sock.on('data', (chunk) => {
      data = Buffer.concat([data, chunk]);
      try {
        const len = readVarint(data, 0);
        if (!len || data.length < len.offset + len.value) return;
        const id = readVarint(data, len.offset);
        const sl = readVarint(data, id.offset);
        const json = JSON.parse(data.slice(sl.offset, sl.offset + sl.value).toString('utf8'));
        clearTimeout(timer);
        done({
          online: true,
          players: json.players ? json.players.online : 0,
          max: json.players ? json.players.max : 0,
          version: json.version ? json.version.name : '',
          motd: textOf(json.description).replace(/§./g, '').trim(),
          favicon: json.favicon || null,
          ping: Date.now() - started,
        });
      } catch (e) {
        clearTimeout(timer);
        done({ online: false, error: 'Ungültige Antwort' });
      }
    });
  });
}

module.exports = { ping };
