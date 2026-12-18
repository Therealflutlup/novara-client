'use strict';
// CurseForge ueber das Granit-Backend (dort liegt der API-Schluessel).
const path = require('path');
const { download } = require('./http');

const GAME = 432;
const CLASS = { mod: 6, resourcepack: 12, shader: 6552, modpack: 4471 };
const LOADER = { forge: 1, fabric: 4, quilt: 5, neoforge: 6 };
const LOADER_NAME = { 1: 'forge', 4: 'fabric', 5: 'quilt', 6: 'neoforge' };
const TYPE_DIRS = { mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks' };
const SORT = { relevance: 1, downloads: 6, follows: 2, newest: 11, updated: 3 };

let base = '';
function setBackend(url) { base = url.replace(/\/$/, '') + '/api/cf'; }

async function cf(p, body) {
  const r = await fetch(base + p, body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : {});
  const txt = await r.text();
  let json = {};
  try { json = JSON.parse(txt); } catch { /* leer */ }
  if (!r.ok) { const e = new Error(json.error || `CurseForge-Fehler ${r.status}`); e.code = json.code; throw e; }
  return json;
}

function hit(m, type) {
  return {
    id: 'cf:' + m.id, cfId: m.id, slug: m.slug, title: m.name, description: m.summary,
    icon: m.logo && (m.logo.thumbnailUrl || m.logo.url) || '', downloads: m.downloadCount || 0,
    author: (m.authors && m.authors[0] && m.authors[0].name) || '?', type, source: 'curseforge',
    page: m.links && m.links.websiteUrl,
  };
}

async function search({ query = '', type = 'mod', gameVersion, loader, offset = 0, limit = 20, sort = 'relevance' }) {
  const q = new URLSearchParams({
    gameId: String(GAME), classId: String(CLASS[type] || CLASS.mod), searchFilter: query,
    sortField: String(SORT[sort] || 2), sortOrder: 'desc', index: String(offset), pageSize: String(limit),
  });
  if (gameVersion) q.set('gameVersion', gameVersion);
  if ((type === 'mod' || type === 'modpack') && LOADER[loader]) q.set('modLoaderType', String(LOADER[loader]));
  try {
    const res = await cf(`/v1/mods/search?${q}`);
    return { total: Math.min((res.pagination && res.pagination.totalCount) || 0, 10000), hits: (res.data || []).map((m) => hit(m, type)) };
  } catch (e) {
    if (e.code !== 'search_locked') throw e;
    const list = await browse({ query, type, gameVersion, loader });
    return { total: list.length, hits: list.slice(offset, offset + limit).map((m) => hit(m, type)), notice: 'locked' };
  }
}

/**
 * Ersatz, solange CurseForge die Suche fuer den Schluessel nicht freigegeben hat:
 * Projekt-ID oder Link direkt oeffnen, sonst die empfohlenen/beliebten Projekte (lokal gefiltert).
 */
async function browse({ query = '', type = 'mod', gameVersion, loader }) {
  const q = String(query || '').trim();
  const idMatch = /^(?:cf:)?(\d{3,9})$/.exec(q) || /curseforge\.com\/.*?(\d{4,9})(?:\D|$)/.exec(q);
  if (idMatch) {
    const r = await cf(`/v1/mods/${idMatch[1]}`).catch(() => null);
    return r && r.data && r.data.gameId === GAME ? [r.data] : [];
  }
  const body = { gameId: GAME, excludedModIds: [] };
  const r = await cf('/v1/mods/featured', body);
  const d = r.data || {};
  const seen = new Set();
  const all = [];
  for (const m of [...(d.featured || []), ...(d.popular || []), ...(d.recentlyUpdated || [])]) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    all.push(m);
  }
  const want = CLASS[type] || CLASS.mod;
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return all.filter((m) => {
    if (m.classId && m.classId !== want) return false;
    if (gameVersion && type !== 'modpack' && Array.isArray(m.latestFilesIndexes) && m.latestFilesIndexes.length
      && !m.latestFilesIndexes.some((x) => x.gameVersion === gameVersion)) return false;
    if (type === 'mod' && LOADER[loader] && Array.isArray(m.latestFilesIndexes) && m.latestFilesIndexes.some((x) => x.modLoader)
      && !m.latestFilesIndexes.some((x) => x.modLoader === LOADER[loader])) return false;
    const text = `${m.name} ${m.slug} ${m.summary}`.toLowerCase();
    return words.every((w) => text.includes(w));
  }).sort((a, b) => (b.downloadCount || 0) - (a.downloadCount || 0));
}

const sha1Of = (f) => { const h = (f.hashes || []).find((x) => x.algo === 1); return h && h.value ? h.value : undefined; };

/** Passende Datei eines Projekts fuer Version/Loader. */
async function resolveFile(modId, gameVersion, loader, type = 'mod') {
  const q = new URLSearchParams({ pageSize: '50' });
  if (gameVersion) q.set('gameVersion', gameVersion);
  if (type === 'mod' && LOADER[loader]) q.set('modLoaderType', String(LOADER[loader]));
  const res = await cf(`/v1/mods/${modId}/files?${q}`);
  const files = (res.data || []).sort((a, b) => String(b.fileDate).localeCompare(String(a.fileDate)));
  if (!files.length) throw new Error(`keine passende Datei für Minecraft ${gameVersion}`);
  return files.find((f) => f.releaseType === 1) || files[0];
}

/** Installiert ein CurseForge-Projekt (mit Pflicht-Abhaengigkeiten) – gibt Mod-Eintraege zurueck. */
async function install(profile, instanceDir, cfId, type = 'mod', seen = new Set()) {
  const id = Number(String(cfId).replace(/^cf:/, ''));
  if (seen.has(id)) return [];
  seen.add(id);
  const [file, proj] = await Promise.all([resolveFile(id, profile.version, profile.loader, type), cf(`/v1/mods/${id}`).then((r) => r.data)]);
  if (!file.downloadUrl) {
    const err = new Error(`„${proj.name}“ erlaubt keine Downloads über andere Launcher – bitte auf CurseForge herunterladen und in den Ordner „${TYPE_DIRS[type]}“ legen.`);
    err.page = proj.links && proj.links.websiteUrl;
    throw err;
  }
  const dir = path.join(instanceDir, TYPE_DIRS[type] || 'mods');
  await download(file.downloadUrl, path.join(dir, file.fileName), sha1Of(file));
  const result = [{
    projectId: 'cf:' + id, source: 'curseforge', slug: proj.slug, title: proj.name, icon: proj.logo && proj.logo.thumbnailUrl, type,
    versionId: String(file.id), version: file.displayName, filename: file.fileName, url: file.downloadUrl, sha1: sha1Of(file), enabled: true,
  }];
  if (type === 'mod') {
    for (const dep of file.dependencies || []) {
      if (dep.relationType !== 3) continue;
      if ((profile.mods || []).some((m) => m.projectId === 'cf:' + dep.modId)) continue;
      try { result.push(...(await install(profile, instanceDir, dep.modId, 'mod', seen))); } catch { /* ohne passende Version ueberspringen */ }
    }
  }
  return result;
}

module.exports = { setBackend, cf, search, browse, resolveFile, install, sha1Of, CLASS, LOADER, LOADER_NAME, TYPE_DIRS };
