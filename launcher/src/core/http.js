'use strict';
// Hilfsfunktionen fuer Downloads mit Pruefsumme und paralleler Abarbeitung.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');

const UA = 'Therealflutlup/novara-launcher/2.0 (github.com/Therealflutlup/novara-client)';

async function getJson(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { 'User-Agent': UA, Accept: 'application/json', ...(opts.headers || {}) } });
  if (!r.ok) {
    const text = await r.text().catch(() => '');
    const err = new Error(`HTTP ${r.status} bei ${url.split('?')[0]}${text ? ': ' + text.slice(0, 200) : ''}`);
    err.status = r.status;
    err.body = text;
    throw err;
  }
  return r.json();
}

async function postJson(url, body, headers = {}) {
  return getJson(url, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', ...headers } });
}

async function postForm(url, form) {
  return getJson(url, { method: 'POST', body: new URLSearchParams(form).toString(), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
}

async function sha1File(file) {
  try {
    const h = crypto.createHash('sha1');
    await new Promise((resolve, reject) => {
      fs.createReadStream(file).on('data', (d) => h.update(d)).on('end', resolve).on('error', reject);
    });
    return h.digest('hex');
  } catch { return null; }
}

async function download(url, dest, sha1, tries = 3, headers = {}) {
  if (sha1 && (await sha1File(dest)) === sha1) return false; // schon vorhanden
  if (!sha1 && fs.existsSync(dest)) return false;
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, ...headers } });
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${url}`);
      const buf = Buffer.from(await r.arrayBuffer());
      if (sha1) {
        const got = crypto.createHash('sha1').update(buf).digest('hex');
        if (got !== sha1) throw new Error(`Prüfsumme falsch: ${path.basename(dest)}`);
      }
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      await fsp.writeFile(dest + '.part', buf);
      await fsp.rename(dest + '.part', dest);
      return true;
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

/** Viele Downloads parallel. tasks: [{url, dest, sha1}] */
async function downloadAll(tasks, onProgress, concurrency = 16) {
  let done = 0;
  let idx = 0;
  const total = tasks.length;
  async function worker() {
    while (idx < tasks.length) {
      const t = tasks[idx++];
      await download(t.url, t.dest, t.sha1);
      done++;
      if (onProgress) onProgress(done, total);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length || 1) }, worker));
}

async function readJson(file, fallback) {
  try { return JSON.parse(await fsp.readFile(file, 'utf8')); } catch { return fallback; }
}

async function writeJson(file, obj) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await fsp.writeFile(file + '.tmp', JSON.stringify(obj, null, 2));
  await fsp.rename(file + '.tmp', file);
}

module.exports = { UA, getJson, postJson, postForm, download, downloadAll, sha1File, readJson, writeJson };
