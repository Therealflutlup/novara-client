// Haelt den SSH-Tunnel zum Weiterleitungs-Server (VPS) offen:
// VPS 127.0.0.1:25570  ->  dieser Rechner 127.0.0.1:25566 (Gateway mit PROXY-Protokoll).
// Auf dem VPS nimmt nginx Port 25565 an und leitet mit PROXY-Header in den Tunnel.
// Einstellungen in tunnel.json: { "host": "1.2.3.4", "user": "tunnel", "key": "/home/flutlup/.ssh/granit_vps" }
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

function start(dir) {
  const file = path.join(dir, 'tunnel.json');
  let cfg;
  try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  if (!cfg || !cfg.host || !/^[A-Za-z0-9.:-]+$/.test(cfg.host)) { console.log('[tunnel] tunnel.json ungültig – kein Tunnel'); return null; }
  const user = /^[a-z_][a-z0-9_-]{0,31}$/.test(cfg.user || '') ? cfg.user : 'tunnel';
  const remote = Number(cfg.remotePort) || 25570, local = Number(cfg.localPort) || 25566;
  let child = null, wait = 2000, stopped = false;
  const run = () => {
    const args = ['-N', '-T', '-o', 'ExitOnForwardFailure=yes', '-o', 'ServerAliveInterval=20', '-o', 'ServerAliveCountMax=3',
      '-o', 'StrictHostKeyChecking=accept-new', '-o', 'BatchMode=yes',
      '-i', cfg.key || path.join(process.env.HOME || '/home/flutlup', '.ssh', 'granit_vps'),
      '-R', `127.0.0.1:${remote}:127.0.0.1:${local}`, `${user}@${cfg.host}`];
    const since = Date.now();
    child = spawn('ssh', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    console.log(`[tunnel] verbinde mit ${cfg.host} …`);
    child.stderr.on('data', (d) => { const t = String(d).trim(); if (t) console.log('[tunnel] ' + t.slice(0, 300)); });
    child.on('exit', (code) => {
      child = null;
      if (stopped) return;
      if (Date.now() - since > 60_000) wait = 2000; else wait = Math.min(wait * 2, 60_000);
      console.log(`[tunnel] getrennt (Code ${code}) – neuer Versuch in ${Math.round(wait / 1000)} s`);
      setTimeout(run, wait).unref();
    });
  };
  run();
  return { stop() { stopped = true; if (child) child.kill(); }, get up() { return !!child; } };
}

module.exports = { start };
