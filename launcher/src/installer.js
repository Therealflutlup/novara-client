// Installiert Fabric, die Performance-Mods und den Novara Client in einen eigenen Ordner
// und legt ein Profil im offiziellen Minecraft Launcher an.
'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const GAME_VERSION = '1.21.4';
const UA = 'Therealflutlup/novara-launcher/1.0.0 (github.com/Therealflutlup/novara-client)';

// Für Tests überschreibbar
const API = {
  fabric: process.env.NOVARA_FABRIC_META || 'https://meta.fabricmc.net',
  modrinth: process.env.NOVARA_MODRINTH || 'https://api.modrinth.com',
  github: process.env.NOVARA_GITHUB_API || 'https://api.github.com',
};

/** Mods, die immer installiert werden (Modrinth-Slugs). */
const REQUIRED_MODS = [
  { slug: 'fabric-api', name: 'Fabric API', desc: 'Grundlage für Fabric-Mods' },
  { slug: 'sodium', name: 'Sodium', desc: 'Deutlich mehr FPS durch neuen Renderer' },
  { slug: 'lithium', name: 'Lithium', desc: 'Optimiert Spiellogik und Physik' },
  { slug: 'ferrite-core', name: 'FerriteCore', desc: 'Weniger Arbeitsspeicher' },
  { slug: 'entityculling', name: 'Entity Culling', desc: 'Versteckte Objekte werden nicht gezeichnet' },
  { slug: 'immediatelyfast', name: 'ImmediatelyFast', desc: 'Schnelleres HUD- und Text-Rendering' },
  { slug: 'modmenu', name: 'Mod Menu', desc: 'Liste aller Mods im Hauptmenü' },
];

/** Mods, die man in den Einstellungen an- und abwählen kann. */
const OPTIONAL_MODS = [
  { slug: 'iris', name: 'Iris Shaders', desc: 'Shader-Unterstützung (z. B. BSL, Complementary)', default: true },
  { slug: 'sodium-extra', name: 'Sodium Extra', desc: 'Zusätzliche Grafikoptionen', default: false },
  { slug: 'dynamic-fps', name: 'Dynamic FPS', desc: 'Weniger Last, wenn das Fenster im Hintergrund ist', default: true },
  { slug: 'continuity', name: 'Continuity', desc: 'Verbundene Texturen (z. B. Glas ohne Rahmen)', default: false },
];

function defaultMinecraftDir() {
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), '.minecraft');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'minecraft');
  return path.join(os.homedir(), '.minecraft');
}

function defaultInstanceDir() {
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), '.novara');
  return path.join(os.homedir(), '.novara');
}

async function getJson(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
  return r.json();
}

async function download(url, dest, sha1) {
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`Download fehlgeschlagen (${r.status}): ${url}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (sha1) {
    const got = crypto.createHash('sha1').update(buf).digest('hex');
    if (got !== sha1) throw new Error(`Prüfsumme stimmt nicht: ${path.basename(dest)}`);
  }
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  const tmp = dest + '.part';
  await fsp.writeFile(tmp, buf);
  await fsp.rename(tmp, dest);
}

async function sha1File(file) {
  try {
    return crypto.createHash('sha1').update(await fsp.readFile(file)).digest('hex');
  } catch { return null; }
}

async function readJson(file, fallback) {
  try { return JSON.parse(await fsp.readFile(file, 'utf8')); } catch { return fallback; }
}

async function writeJson(file, obj) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await fsp.writeFile(file + '.tmp', JSON.stringify(obj, null, 2));
  await fsp.rename(file + '.tmp', file);
}

// ---------------- Schritte ----------------

async function installFabric(mcDir) {
  const loaders = await getJson(`${API.fabric}/v2/versions/loader/${GAME_VERSION}`);
  const pick = loaders.find((l) => l.loader && l.loader.stable) || loaders[0];
  if (!pick) throw new Error('Keine Fabric-Version gefunden');
  const loaderVersion = pick.loader.version;
  const profile = await getJson(`${API.fabric}/v2/versions/loader/${GAME_VERSION}/${loaderVersion}/profile/json`);
  const id = profile.id;
  const dir = path.join(mcDir, 'versions', id);
  await writeJson(path.join(dir, `${id}.json`), profile);
  const jar = path.join(dir, `${id}.jar`);
  if (!fs.existsSync(jar)) await fsp.writeFile(jar, Buffer.alloc(0)); // wie der offizielle Fabric-Installer
  return { id, loaderVersion };
}

async function resolveModrinth(slug) {
  const q = `loaders=${encodeURIComponent('["fabric"]')}&game_versions=${encodeURIComponent(`["${GAME_VERSION}"]`)}`;
  const versions = await getJson(`${API.modrinth}/v2/project/${slug}/version?${q}`);
  if (!versions.length) throw new Error(`${slug}: keine Version für ${GAME_VERSION}`);
  const v = versions.find((x) => x.version_type === 'release') || versions[0];
  const file = v.files.find((f) => f.primary) || v.files[0];
  return { url: file.url, filename: file.filename, sha1: file.hashes && file.hashes.sha1, version: v.version_number };
}

async function resolveNovara(settings) {
  if (settings.localModJar && fs.existsSync(settings.localModJar)) {
    return { local: settings.localModJar, filename: path.basename(settings.localModJar), version: 'lokal' };
  }
  if (!settings.githubRepo) throw new Error('Kein GitHub-Repository für den Novara Client eingestellt');
  const rel = await getJson(`${API.github}/repos/${settings.githubRepo}/releases/latest`);
  const asset = (rel.assets || []).find((a) => a.name.endsWith('.jar') && !a.name.includes('sources'));
  if (!asset) throw new Error('Im neuesten GitHub-Release liegt keine .jar-Datei');
  return { url: asset.browser_download_url, filename: asset.name, version: rel.tag_name };
}

async function writeModConfig(instanceDir, backendUrl) {
  const file = path.join(instanceDir, 'config', 'novara', 'config.json');
  const cfg = await readJson(file, {});
  cfg.backendUrl = backendUrl;
  await writeJson(file, cfg);
}

function javaArgs(ramGb) {
  const max = Math.max(2, Math.min(32, Number(ramGb) || 4));
  return `-Xmx${max}G -Xms${Math.min(2, max)}G -XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:G1NewSizePercent=30 -XX:G1MaxNewSizePercent=40 -XX:G1HeapRegionSize=8M -XX:G1ReservePercent=20`;
}

async function writeProfile(mcDir, instanceDir, versionId, settings, iconDataUrl) {
  const file = path.join(mcDir, 'launcher_profiles.json');
  const data = await readJson(file, { profiles: {}, settings: {}, version: 3 });
  data.profiles = data.profiles || {};
  const now = new Date().toISOString();
  const old = data.profiles['novara-client'] || {};
  data.profiles['novara-client'] = {
    ...old,
    name: 'Novara Client',
    type: 'custom',
    created: old.created || now,
    lastUsed: now,
    lastVersionId: versionId,
    gameDir: instanceDir,
    javaArgs: javaArgs(settings.ram),
    icon: iconDataUrl || old.icon || 'Grass',
  };
  await writeJson(file, data);
}

/**
 * Komplette Installation / Aktualisierung.
 * @param {object} settings  { mcDir, instanceDir, ram, backendUrl, githubRepo, localModJar, optional: {slug:bool} }
 * @param {(p:{percent:number,text:string})=>void} progress
 */
async function install(settings, progress = () => {}, iconDataUrl = null) {
  const mcDir = settings.mcDir || defaultMinecraftDir();
  const instanceDir = settings.instanceDir || defaultInstanceDir();
  const modsDir = path.join(instanceDir, 'mods');
  await fsp.mkdir(modsDir, { recursive: true });

  if (!fs.existsSync(mcDir)) {
    throw new Error(`Minecraft-Ordner nicht gefunden (${mcDir}). Bitte einmal den offiziellen Minecraft Launcher installieren und starten.`);
  }

  progress({ percent: 3, text: 'Fabric wird eingerichtet …' });
  const fabric = await installFabric(mcDir);

  const wanted = [...REQUIRED_MODS];
  for (const m of OPTIONAL_MODS) {
    const on = settings.optional && settings.optional[m.slug] !== undefined ? settings.optional[m.slug] : m.default;
    if (on) wanted.push(m);
  }

  const manifestFile = path.join(instanceDir, 'novara-manifest.json');
  const manifest = await readJson(manifestFile, { mods: {} });
  const newManifest = { mods: {}, fabric: fabric.loaderVersion, game: GAME_VERSION };
  const total = wanted.length + 1;
  let done = 0;
  const failed = [];

  for (const m of wanted) {
    progress({ percent: 8 + Math.round((done / total) * 80), text: `${m.name} wird geprüft …` });
    try {
      const info = await resolveModrinth(m.slug);
      const dest = path.join(modsDir, info.filename);
      const have = await sha1File(dest);
      if (have !== info.sha1) {
        progress({ percent: 8 + Math.round((done / total) * 80), text: `${m.name} ${info.version} wird geladen …` });
        await download(info.url, dest, info.sha1);
      }
      const prev = manifest.mods[m.slug];
      if (prev && prev !== info.filename) await fsp.rm(path.join(modsDir, prev), { force: true });
      newManifest.mods[m.slug] = info.filename;
    } catch (e) {
      failed.push(`${m.name}: ${e.message}`);
      if (manifest.mods[m.slug]) newManifest.mods[m.slug] = manifest.mods[m.slug]; // alte Version behalten
    }
    done++;
  }

  // Novara Client selbst
  progress({ percent: 8 + Math.round((done / total) * 80), text: 'Novara Client wird geladen …' });
  let novaraVersion = '?';
  try {
    const nv = await resolveNovara(settings);
    novaraVersion = nv.version;
    const dest = path.join(modsDir, nv.filename);
    if (nv.local) await fsp.copyFile(nv.local, dest);
    else await download(nv.url, dest); // klein – immer frisch laden, damit Updates sicher ankommen
    const prev = manifest.mods.novara;
    if (prev && prev !== nv.filename) await fsp.rm(path.join(modsDir, prev), { force: true });
    newManifest.mods.novara = nv.filename;
  } catch (e) {
    if (manifest.mods.novara && fs.existsSync(path.join(modsDir, manifest.mods.novara))) {
      newManifest.mods.novara = manifest.mods.novara;
      failed.push(`Novara Client (alte Version wird genutzt): ${e.message}`);
    } else {
      throw new Error(`Novara Client konnte nicht geladen werden: ${e.message}`);
    }
  }

  // abgewählte Mods entfernen
  for (const [slug, file] of Object.entries(manifest.mods)) {
    if (!newManifest.mods[slug]) await fsp.rm(path.join(modsDir, file), { force: true });
  }
  newManifest.novara = novaraVersion;
  newManifest.installedAt = new Date().toISOString();
  await writeJson(manifestFile, newManifest);

  progress({ percent: 92, text: 'Einstellungen werden geschrieben …' });
  await writeModConfig(instanceDir, settings.backendUrl || 'https://linux-therealflutlup.tailafcfe1.ts.net:8443');
  await writeProfile(mcDir, instanceDir, fabric.id, settings, iconDataUrl);

  progress({ percent: 100, text: 'Fertig!' });
  return { versionId: fabric.id, loader: fabric.loaderVersion, novara: novaraVersion, failed, instanceDir, mcDir };
}

module.exports = {
  install, REQUIRED_MODS, OPTIONAL_MODS, GAME_VERSION,
  defaultMinecraftDir, defaultInstanceDir, javaArgs,
};
