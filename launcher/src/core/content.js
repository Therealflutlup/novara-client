'use strict';
// Sorgt dafuer, dass im Spielordner eines Profils alle Mods liegen:
// Performance-Mods, der Granit Client und die selbst ausgewaehlten Modrinth-Inhalte.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const P = require('./paths');
const modrinth = require('./modrinth');
const { PERFORMANCE_MODS } = require('./profiles');
const { getJson, download, readJson, writeJson } = require('./http');

const GITHUB_API = process.env.NOVARA_GITHUB_API || 'https://api.github.com';
const GITHUB_REPO = 'Therealflutlup/novara-client';

async function latestNovaraJar(mcVersion = '1.21.4') {
  const rel = await getJson(`${GITHUB_API}/repos/${GITHUB_REPO}/releases/latest`);
  const jars = (rel.assets || []).filter((a) => a.name.endsWith('.jar') && !a.name.includes('sources'));
  // 1.21.4: novara-client-<ver>.jar   andere: novara-client-mc<mc>-<ver>.jar
  const asset = mcVersion === '1.21.4'
    ? jars.find((a) => !/-mc\d/.test(a.name))
    : jars.find((a) => a.name.includes(`-mc${mcVersion}-`));
  if (!asset) throw new Error(`Im neuesten Release liegt keine Granit-.jar für ${mcVersion}`);
  return { url: asset.browser_download_url, filename: asset.name, version: rel.tag_name, size: asset.size };
}

async function ensure(profile, backendUrl, progress = () => {}, opts = {}) {
  const dir = P.instance(profile.id);
  const modsDir = path.join(dir, 'mods');
  await fsp.mkdir(modsDir, { recursive: true });
  const manifestFile = path.join(dir, 'novara-managed.json');
  const manifest = await readJson(manifestFile, { files: {} });
  const next = { files: {} };
  const problems = [];

  // 1) Performance-Mods (automatisch aktuell gehalten)
  if (profile.performance) {
    let i = 0;
    for (const slug of PERFORMANCE_MODS) {
      progress(`Mods werden geprüft (${++i}/${PERFORMANCE_MODS.length}) …`);
      if ((profile.mods || []).some((m) => m.slug === slug)) continue; // vom Nutzer selbst installiert
      try {
        const info = await modrinth.resolveVersion(slug, profile.version, profile.loader);
        await download(info.url, path.join(modsDir, info.filename), info.sha1);
        next.files[slug] = info.filename;
      } catch (e) {
        if (manifest.files[slug]) next.files[slug] = manifest.files[slug];
        problems.push(`${slug}: ${e.message}`);
      }
    }
  }

  // 1b) Shader (Iris + Sodium) – per Schalter im Profil bzw. auf der Shader-Seite
  if (profile.shaders && profile.loader === 'fabric') {
    const own = (slug) => (profile.mods || []).some((m) => m.slug === slug);
    const need = [['iris', '__iris']];
    if (!(profile.performance && PERFORMANCE_MODS.includes('sodium')) && !own('sodium')) need.unshift(['sodium', '__sodium']);
    for (const [slug, key] of need) {
      if (own(slug)) continue;
      progress(slug === 'iris' ? 'Shader-Unterstützung (Iris) wird geprüft …' : 'Sodium wird geprüft …');
      try {
        const info = await modrinth.resolveVersion(slug, profile.version, 'fabric');
        await download(info.url, path.join(modsDir, info.filename), info.sha1);
        next.files[key] = info.filename;
      } catch (e) {
        if (manifest.files[key] && fs.existsSync(path.join(modsDir, manifest.files[key]))) next.files[key] = manifest.files[key];
        else problems.push(`Shader (${slug}): ${e.message}`);
      }
    }
  }
  // Iris-Einstellungen: gewaehltes Shaderpack eintragen
  if (profile.loader === 'fabric' && (profile.shaders || fs.existsSync(path.join(dir, 'config', 'iris.properties')))) {
    try {
      const f = path.join(dir, 'config', 'iris.properties');
      const lines = fs.existsSync(f) ? (await fsp.readFile(f, 'utf8')).split(/\r?\n/).filter((l) => l && !/^(shaderPack|enableShaders)=/.test(l)) : ['#Iris + Granit'];
      const on = !!(profile.shaders && profile.shaderPack);
      lines.push('enableShaders=' + on);
      if (profile.shaderPack) lines.push('shaderPack=' + String(profile.shaderPack).replace(/[\r\n]/g, ''));
      await fsp.mkdir(path.dirname(f), { recursive: true });
      await fsp.writeFile(f, lines.join('\n') + '\n');
    } catch (e) { console.warn('[shader] iris.properties:', e.message); }
  }

  // 2) Granit Client
  if (profile.novara) {
    progress('Granit Client wird geprüft …');
    try {
      const nv = await latestNovaraJar(profile.version);
      const dest = path.join(modsDir, nv.filename);
      const stat = fs.existsSync(dest) ? fs.statSync(dest) : null;
      if (!stat || stat.size !== nv.size) await download(nv.url, dest);
      next.files.__novara = nv.filename;
    } catch (e) {
      if (manifest.files.__novara && fs.existsSync(path.join(modsDir, manifest.files.__novara))) {
        next.files.__novara = manifest.files.__novara;
      } else {
        problems.push(`Granit Client: ${e.message}`);
      }
    }
    // Simple Voice Chat (Granit zeigt an, wer spricht) – abschaltbar im Profil
    if (profile.voiceChat !== false && !(profile.mods || []).some((m) => m.slug === 'simple-voice-chat')) {
      progress('Voice-Chat wird geprüft …');
      try {
        const info = await modrinth.resolveVersion('simple-voice-chat', profile.version, 'fabric');
        await download(info.url, path.join(modsDir, info.filename), info.sha1);
        next.files.__voice = info.filename;
      } catch (e) {
        if (manifest.files.__voice && fs.existsSync(path.join(modsDir, manifest.files.__voice))) next.files.__voice = manifest.files.__voice;
        else console.warn('[voice] Simple Voice Chat nicht verfügbar:', e.message);
      }
    }
    // MCEF Modern – Browser-Engine fuer das Web-Display (Sneak+Rechtsklick auf Black Concrete).
    // Nur die kleine Mod-Jar; die eigentliche Chromium-Engine laedt MCEF erst beim ersten Oeffnen nach.
    const MCEF_VERSIONS = ['1.21.10', '1.21.11', '26.1', '26.2', '26.3', '26.4'];
    if (MCEF_VERSIONS.includes(profile.version) && !(profile.mods || []).some((m) => m.slug === 'mcef-modern')) {
      progress('Web-Display (MCEF) wird geprüft …');
      try {
        const info = await modrinth.resolveVersion('mcef-modern', profile.version, 'fabric');
        await download(info.url, path.join(modsDir, info.filename), info.sha1);
        next.files.__mcef = info.filename;
      } catch (e) {
        if (manifest.files.__mcef && fs.existsSync(path.join(modsDir, manifest.files.__mcef))) next.files.__mcef = manifest.files.__mcef;
        else console.warn('[webdisplay] MCEF Modern nicht verfügbar:', e.message);
      }
    }
    // Backend-Adresse fuer die Mod hinterlegen (wird nirgends angezeigt)
    const cfgFile = path.join(dir, 'config', 'novara', 'config.json');
    const cfg = await readJson(cfgFile, {});
    cfg.backendUrl = backendUrl;
    await writeJson(cfgFile, cfg);
  }

  // 3) Selbst installierte Inhalte – fehlende Dateien neu laden
  for (const m of profile.mods || []) {
    const sub = modrinth.TYPE_DIRS[m.type] || 'mods';
    const on = path.join(dir, sub, m.filename);
    if (fs.existsSync(on) || fs.existsSync(on + '.disabled')) continue;
    try {
      progress(`${m.title} wird geladen …`);
      if (m.exclusive) {
        // Exklusive Granit-Mod: nur mit Granit-Anmeldung ladbar
        const headers = opts.exclusiveHeaders ? await opts.exclusiveHeaders() : {};
        await download(`${backendUrl}/api/exclusive-mods/${encodeURIComponent(m.exclusiveId)}/download`, on, m.sha1, 3, headers);
      } else if (m.url) await download(m.url, on, m.sha1);
      else {
        const info = await modrinth.resolveVersion(m.projectId, profile.version, profile.loader, m.type);
        await download(info.url, on, info.sha1);
      }
      if (!m.enabled) await fsp.rename(on, on + '.disabled');
    } catch (e) {
      problems.push(`${m.title}: ${e.message}`);
    }
  }

  // Veraltete automatisch verwaltete Dateien entfernen
  for (const [key, file] of Object.entries(manifest.files)) {
    if (next.files[key] !== file) await fsp.rm(path.join(modsDir, file), { force: true });
  }
  await writeJson(manifestFile, next);
  return problems;
}

module.exports = { ensure, latestNovaraJar };
