'use strict';
// Liest und schreibt die servers.dat (Mehrspieler-Serverliste) im NBT-Format.
const fs = require('fs');
const path = require('path');

function readNbt(buf) {
  let o = 0;
  const u8 = () => buf.readUInt8(o++);
  const i16 = () => { const v = buf.readInt16BE(o); o += 2; return v; };
  const i32 = () => { const v = buf.readInt32BE(o); o += 4; return v; };
  const str = () => { const n = buf.readUInt16BE(o); o += 2; const s = buf.toString('utf8', o, o + n); o += n; return s; };
  function payload(type) {
    switch (type) {
      case 1: { const v = buf.readInt8(o); o += 1; return { type, v }; }
      case 2: return { type, v: i16() };
      case 3: return { type, v: i32() };
      case 4: { const v = buf.readBigInt64BE(o); o += 8; return { type, v }; }
      case 5: { const v = buf.readFloatBE(o); o += 4; return { type, v }; }
      case 6: { const v = buf.readDoubleBE(o); o += 8; return { type, v }; }
      case 7: { const n = i32(); const v = buf.slice(o, o + n); o += n; return { type, v }; }
      case 8: return { type, v: str() };
      case 9: { const et = u8(); const n = i32(); const v = []; for (let i = 0; i < n; i++) v.push(payload(et)); return { type, et, v }; }
      case 10: { const v = {}; for (;;) { const t = u8(); if (t === 0) break; const name = str(); v[name] = payload(t); } return { type, v }; }
      case 11: { const n = i32(); const v = []; for (let i = 0; i < n; i++) v.push(i32()); return { type, v }; }
      case 12: { const n = i32(); const v = []; for (let i = 0; i < n; i++) { v.push(buf.readBigInt64BE(o)); o += 8; } return { type, v }; }
      default: throw new Error('Unbekannter NBT-Typ ' + type);
    }
  }
  const t = u8();
  str();
  return payload(t);
}

function writeNbt(root) {
  const parts = [];
  const push = (b) => parts.push(b);
  const u8 = (v) => { const b = Buffer.alloc(1); b.writeUInt8(v); push(b); };
  const i32 = (v) => { const b = Buffer.alloc(4); b.writeInt32BE(v); push(b); };
  const str = (s) => { const d = Buffer.from(s, 'utf8'); const b = Buffer.alloc(2); b.writeUInt16BE(d.length); push(b); push(d); };
  function payload(tag) {
    const { type, v } = tag;
    switch (type) {
      case 1: { const b = Buffer.alloc(1); b.writeInt8(v); push(b); break; }
      case 2: { const b = Buffer.alloc(2); b.writeInt16BE(v); push(b); break; }
      case 3: i32(v); break;
      case 4: { const b = Buffer.alloc(8); b.writeBigInt64BE(v); push(b); break; }
      case 5: { const b = Buffer.alloc(4); b.writeFloatBE(v); push(b); break; }
      case 6: { const b = Buffer.alloc(8); b.writeDoubleBE(v); push(b); break; }
      case 7: i32(v.length); push(v); break;
      case 8: str(v); break;
      case 9: u8(tag.et || (v[0] ? v[0].type : 10)); i32(v.length); v.forEach(payload); break;
      case 10: for (const [name, t] of Object.entries(v)) { u8(t.type); str(name); payload(t); } u8(0); break;
      case 11: i32(v.length); v.forEach(i32); break;
      case 12: i32(v.length); v.forEach((x) => { const b = Buffer.alloc(8); b.writeBigInt64BE(x); push(b); }); break;
    }
  }
  u8(10); str(''); payload(root);
  return Buffer.concat(parts);
}

/** Fuegt einen Server oben in die Serverliste eines Spielordners ein (falls noch nicht vorhanden). */
function addServer(gameDir, name, ip) {
  const file = path.join(gameDir, 'servers.dat');
  let root = { type: 10, v: { servers: { type: 9, et: 10, v: [] } } };
  try { root = readNbt(fs.readFileSync(file)); } catch { /* neu anlegen */ }
  if (!root.v.servers) root.v.servers = { type: 9, et: 10, v: [] };
  const list = root.v.servers.v;
  if (list.some((s) => s.v.ip && s.v.ip.v.toLowerCase() === ip.toLowerCase())) return false;
  list.unshift({ type: 10, v: { name: { type: 8, v: name }, ip: { type: 8, v: ip } } });
  root.v.servers.et = 10;
  fs.mkdirSync(gameDir, { recursive: true });
  fs.writeFileSync(file, writeNbt(root));
  return true;
}

module.exports = { readNbt, writeNbt, addServer };
