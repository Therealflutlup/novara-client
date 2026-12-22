'use strict';
// Server-Software fuer eigene Server: Paper, Purpur, Folia, Spigot, CraftBukkit, Velocity, Fabric, Vanilla.
// Laedt jeweils eine server.jar in den Server-Ordner. Spigot/CraftBukkit gibt es nur zum Selbstbauen
// (BuildTools von SpigotMC) – dafuer wird bei Bedarf ein JDK von Adoptium geladen.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const P = require('./paths');
const { getJson, download } = require('./http');
const versions = require('./versions');

const FILL = process.env.NOVARA_PAPER_API || 'https://fill.papermc.io';
const PURPUR = 'https://api.purpurmc.org/v2/purpur';
const FABRIC = 'https://meta.fabricmc.net';
const BUILDTOOLS = 'https://hub.spigotmc.org/jenkins/job/BuildTools/lastSuccessfulBuild/artifact/target/BuildTools.jar';
const ADOPTIUM = 'https://api.adoptium.net/v3';

const TYPES = {
  paper: { name: 'Paper', desc: 'Schnell, mit Plugins – für die meisten Server die beste Wahl', plugins: true, bedrock: true },
  purpur: { name: 'Purpur', desc: 'Wie Paper, mit vielen zusätzlichen Einstellungen', plugins: true, bedrock: true },
  folia: { name: 'Folia', desc: 'Paper für sehr viele Spieler (nutzt alle CPU-Kerne) – nicht jedes Plugin läuft', plugins: true },
  spigot: { name: 'Spigot', desc: 'Der Klassiker für Plugins – wird beim ersten Mal gebaut (10–30 Minuten)', plugins: true, bedrock: true, build: 'spigot' },
  bukkit: { name: 'CraftBukkit (Bukkit)', desc: 'Original-Bukkit ohne Extras – wird beim ersten Mal gebaut (10–30 Minuten)', plugins: true, bedrock: true, build: 'craftbukkit' },
  velocity: { name: 'Velocity', desc: 'Proxy: verbindet mehrere Server zu einem Netzwerk (kein eigenes Spiel)', plugins: true, proxy: true },
  fabric: { name: 'Fabric', desc: 'Mods statt Plugins (z. B. Lithium, Carpet) – Fabric API wird mitinstalliert', mods: true },
  vanilla: { name: 'Vanilla', desc: 'Das Original von Mojang, ohne Plugins und Mods' },
};
const FILL_PROJECT = { paper: 'paper', folia: 'folia', velocity: 'velocity' };

function cmpVersion(a, b) {
  const x = String(a).split(/[.-]/).map((n) => (/^\d+$/.test(n) ? Number(n) : -1)), y = String(b).split(/[.-]/).map((n) => (/^\d+$/.test(n) ? Number(n) : -1));
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return d; }
  return 0;
}
const stable = (v) => /^[0-9][0-9.]*$/.test(v);

async function list(type) {
  const t = TYPES[type];
  if (!t) throw new Error('Unbekannte Server-Software');
  let out = [];
  if (FILL_PROJECT[type]) {
    const res = await getJson(`${FILL}/v3/projects/${FILL_PROJECT[type]}`);
    for (const group of Object.values(res.versions || {})) for (const v of group) out.push(v);
    out = type === 'velocity' ? out : out.filter(stable);
  } else if (type === 'purpur') {
    out = ((await getJson(PURPUR)).versions || []).filter(stable);
  } else if (type === 'fabric') {
    out = (await getJson(`${FABRIC}/v2/versions/game`)).filter((v) => v.stable).map((v) => v.version);
  } else {
    // Vanilla, Spigot, CraftBukkit: Minecraft-Releases (BuildTools ab 1.8)
    out = (await versions.listVersions()).filter((v) => v.type === 'release').map((v) => v.id);
    if (t.build) out = out.filter((v) => !/^1\.[0-7](\.|$)/.test(v));
  }
  const snap = (v) => /SNAPSHOT|pre|rc/i.test(v);
  return [...new Set(out)].sort((a, b) => (snap(a) - snap(b)) || cmpVersion(b, a)).slice(0, 80);
}

const sha = (algo, buf) => crypto.createHash(algo).update(buf).digest('hex');
async function fetchTo(url, dest, check) {
  await download(url, dest + '.part');
  if (check) {
    const buf = await fsp.readFile(dest + '.part');
    if (sha(check.algo, buf) !== check.hash) { await fsp.rm(dest + '.part', { force: true }); throw new Error('Download beschädigt – bitte nochmal versuchen'); }
  }
  await fsp.rename(dest + '.part', dest);
}

/** Laedt die Server-.jar nach dest. Gibt { build } zurueck. */
async function fetchJar(type, version, dest, progress = () => {}, java) {
  const t = TYPES[type];
  if (!t) throw new Error('Unbekannte Server-Software');
  const label = `${t.name} ${version}`;
  progress(`${label} wird gesucht …`);
  if (FILL_PROJECT[type]) {
    const builds = await getJson(`${FILL}/v3/projects/${FILL_PROJECT[type]}/versions/${encodeURIComponent(version)}/builds`);
    const arr = Array.isArray(builds) ? builds : [];
    const b = arr.find((x) => x.channel === 'STABLE') || arr[0];
    const d = b && b.downloads && (b.downloads['server:default'] || Object.values(b.downloads)[0]);
    if (!d || !d.url) throw new Error(`Für ${version} gibt es noch kein ${t.name}`);
    progress(`${label} (Build ${b.id}) wird geladen …`);
    await fetchTo(d.url, dest, d.checksums && d.checksums.sha256 ? { algo: 'sha256', hash: d.checksums.sha256 } : null);
    return { build: String(b.id) };
  }
  if (type === 'purpur') {
    const info = await getJson(`${PURPUR}/${encodeURIComponent(version)}/latest`);
    progress(`${label} (Build ${info.build}) wird geladen …`);
    await fetchTo(`${PURPUR}/${encodeURIComponent(version)}/${encodeURIComponent(info.build)}/download`, dest, info.md5 ? { algo: 'md5', hash: info.md5 } : null);
    return { build: String(info.build) };
  }
  if (type === 'vanilla') {
    const entry = await versions.versionEntry(version);
    const vj = await getJson(entry.url);
    const s = vj.downloads && vj.downloads.server;
    if (!s) throw new Error(`Für ${version} gibt es keinen Vanilla-Server`);
    progress(`${label} wird geladen …`);
    await fetchTo(s.url, dest, s.sha1 ? { algo: 'sha1', hash: s.sha1 } : null);
    return { build: '' };
  }
  if (type === 'fabric') {
    const loaders = await getJson(`${FABRIC}/v2/versions/loader/${encodeURIComponent(version)}`);
    const loader = (loaders.find((l) => l.loader && l.loader.stable) || loaders[0] || {}).loader;
    const installers = await getJson(`${FABRIC}/v2/versions/installer`);
    const inst = installers.find((i) => i.stable) || installers[0];
    if (!loader || !inst) throw new Error(`Für ${version} gibt es noch kein Fabric`);
    progress(`Fabric ${loader.version} für ${version} wird geladen …`);
    await fetchTo(`${FABRIC}/v2/versions/loader/${encodeURIComponent(version)}/${encodeURIComponent(loader.version)}/${encodeURIComponent(inst.version)}/server/jar`, dest);
    return { build: loader.version };
  }
  if (t.build) return buildSpigot(t.build, version, dest, progress);
  throw new Error('Unbekannte Server-Software');
}

// ---------- Spigot / CraftBukkit mit BuildTools ----------
function jdkFor(version) {
  if (/^2\d\./.test(version)) return 25;
  const [, minor, patch] = String(version).split('.').map(Number);
  if (minor > 20 || (minor === 20 && (patch || 0) >= 5)) return 21;
  if (minor >= 17) return 17;
  return 8;
}
async function ensureJdk(major, progress) {
  const base = path.join(P.root(), 'jdk', String(major));
  const exe = (dir) => path.join(dir, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
  const find = async () => {
    if (!fs.existsSync(base)) return null;
    for (const d of await fsp.readdir(base)) if (fs.existsSync(exe(path.join(base, d)))) return exe(path.join(base, d));
    return null;
  };
  const have = await find();
  if (have) return have;
  const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
  const arch = process.arch === 'arm64' ? 'aarch64' : 'x64';
  const rel = await getJson(`${ADOPTIUM}/assets/latest/${major}/hotspot?architecture=${arch}&image_type=jdk&os=${os}&vendor=eclipse`);
  const pkg = rel[0] && rel[0].binary && rel[0].binary.package;
  if (!pkg) throw new Error(`Kein JDK ${major} für dieses System gefunden`);
  progress(`Java-Entwicklungspaket (JDK ${major}, ${Math.round(pkg.size / 1048576)} MB) wird geladen …`);
  await fsp.mkdir(base, { recursive: true });
  const file = path.join(base, pkg.name);
  await fetchTo(pkg.link, file, pkg.checksum ? { algo: 'sha256', hash: pkg.checksum } : null);
  progress(`JDK ${major} wird entpackt …`);
  if (/\.zip$/i.test(pkg.name)) {
    try { await run(process.platform === 'win32' ? 'tar.exe' : 'tar', ['-x', '-f', file, '-C', base], base); } catch {
      const AdmZip = require('adm-zip'); new AdmZip(file).extractAllTo(base, true);
    }
  } else await run('tar', ['-x', '-z', '-f', file, '-C', base], base);
  await fsp.rm(file, { force: true });
  const j = await find();
  if (!j) throw new Error('JDK konnte nicht entpackt werden');
  return j;
}
function run(cmd, args, cwd, onLine) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, windowsHide: true });
    let tail = '';
    const on = (d) => {
      const s = d.toString();
      tail = (tail + s).slice(-4000);
      if (onLine) for (const l of s.split(/\r?\n/)) if (l.trim()) onLine(l.trim());
    };
    p.stdout.on('data', on); p.stderr.on('data', on);
    p.on('error', reject);
    p.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(tail.trim().split('\n').slice(-3).join(' ').slice(0, 300) || 'Fehler ' + code))));
  });
}
async function buildSpigot(kind, version, dest, progress) {
  const name = kind === 'spigot' ? 'Spigot' : 'CraftBukkit';
  const work = path.join(P.root(), 'buildtools');
  await fsp.mkdir(work, { recursive: true });
  const cache = path.join(work, 'out', `${kind}-${version}.jar`);
  if (!fs.existsSync(cache)) {
    const java = await ensureJdk(jdkFor(version), progress);
    progress('BuildTools wird geladen …');
    await download(BUILDTOOLS, path.join(work, 'BuildTools.jar.part'));
    await fsp.rename(path.join(work, 'BuildTools.jar.part'), path.join(work, 'BuildTools.jar'));
    progress(`${name} ${version} wird gebaut – das dauert beim ersten Mal 10–30 Minuten …`);
    let last = 0;
    await run(java, ['-Xmx2G', '-jar', 'BuildTools.jar', '--rev', version, '--compile', kind, '--output-dir', path.join(work, 'out'), '--disable-java-check'], work, (l) => {
      if (Date.now() - last > 1500) { last = Date.now(); progress(`${name} wird gebaut: ${l.slice(0, 90)}`); }
    });
    if (!fs.existsSync(cache)) {
      const f = (await fsp.readdir(path.join(work, 'out'))).find((x) => x.startsWith(kind + '-') && x.includes(version) && x.endsWith('.jar'));
      if (!f) throw new Error(`${name} wurde nicht gebaut – BuildTools hat keine .jar erzeugt`);
      await fsp.rename(path.join(work, 'out', f), cache);
    }
  }
  progress(`${name} ${version} wird in den Server kopiert …`);
  await fsp.copyFile(cache, dest);
  return { build: 'BuildTools' };
}

/** Software am Ordner erkennen (fuer importierte Server). */
async function detect(dir, jarName) {
  const has = (f) => fs.existsSync(path.join(dir, f));
  if (has('velocity.toml')) return 'velocity';
  if (has('.fabric') || has('fabric-server-launch.jar') || /fabric/i.test(jarName || '')) return 'fabric';
  if (has('config/folia-global.yml') || /folia/i.test(jarName || '')) return 'folia';
  if (has('purpur.yml') || /purpur/i.test(jarName || '')) return 'purpur';
  if (has('config/paper-global.yml') || has('paper.yml') || /paper/i.test(jarName || '')) return 'paper';
  if (has('spigot.yml')) return 'spigot';
  if (has('bukkit.yml')) return 'bukkit';
  return 'paper';
}

module.exports = { TYPES, list, fetchJar, detect, cmpVersion };
