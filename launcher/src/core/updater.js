'use strict';
// Auto-Updater: prueft die neueste GitHub-Version, laedt sie herunter und tauscht den Launcher aus.
// Funktioniert fuer die Portable-Exe (Datei wird ersetzt) und die installierte Version (Setup laeuft still).

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { UA } = require('./http');

const REPO = 'Therealflutlup/novara-client';
const API = process.env.NOVARA_GITHUB_API || 'https://api.github.com';

function cmp(a, b) {
  const pa = String(a).replace(/^v/, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b).replace(/^v/, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

const portableFile = () => process.env.PORTABLE_EXECUTABLE_FILE || null;

async function check(current) {
  const r = await fetch(`${API}/repos/${REPO}/releases/latest`, { headers: { 'User-Agent': UA, Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error('Update-Prüfung fehlgeschlagen (' + r.status + ')');
  const rel = await r.json();
  const version = String(rel.tag_name || '').replace(/^v/, '');
  if (!version || cmp(version, current) <= 0) return { available: false, current, latest: version };
  // Nur die Launcher-Dateien nehmen – im selben Release können auch andere Apps (z. B. Admin) liegen
  const want = portableFile() ? /Granit-Launcher-Portable.*\.exe$/i : /Granit-Launcher-Setup.*\.exe$/i;
  const asset = (rel.assets || []).find((a) => want.test(a.name));
  if (!asset) return { available: false, current, latest: version };
  return { available: true, current, version, notes: rel.body || '', url: asset.browser_download_url, size: asset.size, name: asset.name };
}

async function download(info, onProgress) {
  const dir = path.join(os.tmpdir(), 'novara-update');
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, info.name);
  if (fs.existsSync(dest) && fs.statSync(dest).size === info.size) return dest;
  const r = await fetch(info.url, { headers: { 'User-Agent': UA } });
  if (!r.ok || !r.body) throw new Error('Download fehlgeschlagen (' + r.status + ')');
  const total = Number(r.headers.get('content-length')) || info.size || 0;
  const tmp = dest + '.part';
  const out = fs.createWriteStream(tmp);
  let done = 0, last = 0;
  for await (const chunk of r.body) {
    done += chunk.length;
    if (!out.write(chunk)) await new Promise((res) => out.once('drain', res));
    const now = Date.now();
    if (onProgress && (now - last > 200 || done === total)) { last = now; onProgress(done, total); }
  }
  await new Promise((res, rej) => out.end((e) => (e ? rej(e) : res())));
  if (info.size && fs.statSync(tmp).size !== info.size) throw new Error('Download unvollständig');
  fs.renameSync(tmp, dest);
  return dest;
}

/** Startet den Austausch und gibt zurueck; der Aufrufer beendet danach die App. */
function apply(file) {
  const target = portableFile();
  if (target) {
    // Portable: Datei ersetzen, sobald der Launcher beendet ist, dann neu starten
    const script = path.join(path.dirname(file), 'novara-update.cmd');
    fs.writeFileSync(script, [
      '@echo off',
      'set n=0',
      ':retry',
      'timeout /t 1 /nobreak >nul',
      'set /a n+=1',
      `move /Y "${file}" "${target}" >nul 2>&1 || (if %n% LSS 60 goto retry)`,
      `start "" "${target}"`,
      'del "%~f0"',
      '',
    ].join('\r\n'));
    spawn('cmd.exe', ['/c', script], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } else {
    // Installiert: Setup still ausfuehren und danach automatisch starten
    spawn(file, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
  }
}

module.exports = { check, download, apply, cmp };
