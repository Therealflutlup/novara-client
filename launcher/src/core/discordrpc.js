'use strict';
// Discord Rich Presence ohne Zusatzpakete: spricht direkt mit dem lokalen Discord-Programm (IPC).
const net = require('net');
const path = require('path');
const os = require('os');

function pipePath(i) {
  if (process.platform === 'win32') return `\\\\?\\pipe\\discord-ipc-${i}`;
  const dir = process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || process.env.TMP || os.tmpdir();
  return path.join(dir, `discord-ipc-${i}`);
}

class DiscordRpc {
  constructor(clientId) {
    this.clientId = clientId;
    this.sock = null;
    this.ready = false;
    this.activity = null;
    this.enabled = false;
    this.timer = null;
    this.buf = Buffer.alloc(0);
  }

  start() {
    if (this.enabled || !this.clientId) return;
    this.enabled = true;
    this._connect(0);
    this.timer = setInterval(() => { if (!this.sock) this._connect(0); }, 15000);
  }

  stop() {
    this.enabled = false;
    clearInterval(this.timer);
    if (this.sock) { try { this._send(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid }, nonce: String(Date.now()) }); } catch { /* egal */ } this.sock.destroy(); }
    this.sock = null; this.ready = false;
  }

  set(activity) {
    this.activity = activity;
    if (this.ready) this._push();
  }

  _connect(i) {
    if (!this.enabled || i > 9) return;
    const s = net.createConnection(pipePath(i));
    s.once('error', () => { s.destroy(); if (this.sock === s) this.sock = null; this._connect(i + 1); });
    s.once('connect', () => {
      this.sock = s;
      this.buf = Buffer.alloc(0);
      s.on('data', (d) => this._data(d));
      s.on('close', () => { if (this.sock === s) { this.sock = null; this.ready = false; } });
      s.removeAllListeners('error');
      s.on('error', () => {});
      this._send(0, { v: 1, client_id: this.clientId });
    });
  }

  _data(d) {
    this.buf = Buffer.concat([this.buf, d]);
    while (this.buf.length >= 8) {
      const op = this.buf.readInt32LE(0), len = this.buf.readInt32LE(4);
      if (this.buf.length < 8 + len) break;
      let msg = {};
      try { msg = JSON.parse(this.buf.slice(8, 8 + len).toString('utf8')); } catch { /* egal */ }
      this.buf = this.buf.slice(8 + len);
      if (op === 3) this._send(4, msg); // Ping -> Pong
      else if (op === 2) { this.sock && this.sock.destroy(); } // Verbindung getrennt
      else if (msg.evt === 'READY') { this.ready = true; this._push(); }
    }
  }

  _push() {
    this._send(1, { cmd: 'SET_ACTIVITY', args: { pid: process.pid, activity: this.activity || undefined }, nonce: String(Date.now()) });
  }

  _send(op, obj) {
    if (!this.sock) return;
    const data = Buffer.from(JSON.stringify(obj), 'utf8');
    const head = Buffer.alloc(8);
    head.writeInt32LE(op, 0);
    head.writeInt32LE(data.length, 4);
    this.sock.write(Buffer.concat([head, data]));
  }
}

module.exports = { DiscordRpc };
