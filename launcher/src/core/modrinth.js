'use strict';
const path = require('path');
const fsp = require('fs').promises;
const { getJson, download } = require('./http');

const API = process.env.NOVARA_MODRINTH || 'https://api.modrinth.com';

const TYPE_DIRS = { mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks' };

/** Suche auf Modrinth. type: mod | resourcepack | shader */
async function search({ query = '', type = 'mod', gameVersion, loader = 'fabric', offset = 0, limit = 20, sort = 'relevance' }) {
  const facets = [[`project_type:${type}`]];
  if (gameVersion) facets.push([`versions:${gameVersion}`]);
  if (type === 'mod' && loader && loader !== 'vanilla') facets.push([`categories:${loader}`]);
  const q = new URLSearchParams({ query, facets: JSON.stringify(facets), offset: String(offset), limit: String(limit), index: sort });
  const res = await getJson(`${API}/v2/search?${q}`);
  return {
    total: res.total_hits,
    hits: res.hits.map((h) => ({
      id: h.project_id, slug: h.slug, title: h.title, description: h.description, icon: h.icon_url,
      downloads: h.downloads, author: h.author, type: h.project_type,
    })),
  };
}

/** Passende Version eines Projekts fuer Spielversion/Loader finden. */
async function resolveVersion(idOrSlug, gameVersion, loader, type = 'mod') {
  const params = new URLSearchParams();
  if (gameVersion) params.set('game_versions', JSON.stringify([gameVersion]));
  if (type === 'mod' && loader && loader !== 'vanilla') params.set('loaders', JSON.stringify([loader]));
  const versions = await getJson(`${API}/v2/project/${encodeURIComponent(idOrSlug)}/version?${params}`);
  if (!versions.length) throw new Error(`keine passende Version für Minecraft ${gameVersion}`);
  const v = versions.find((x) => x.version_type === 'release') || versions[0];
  const file = v.files.find((f) => f.primary) || v.files[0];
  return { versionId: v.id, projectId: v.project_id, version: v.version_number, url: file.url, filename: file.filename, sha1: file.hashes && file.hashes.sha1, dependencies: v.dependencies || [] };
}

async function project(idOrSlug) {
  return getJson(`${API}/v2/project/${encodeURIComponent(idOrSlug)}`);
}

/**
 * Installiert ein Projekt (inkl. Pflicht-Abhaengigkeiten bei Mods) in ein Profil.
 * Gibt die neuen Mod-Eintraege zurueck.
 */
async function install(profile, instanceDir, idOrSlug, type = 'mod', seen = new Set()) {
  if (seen.has(idOrSlug)) return [];
  seen.add(idOrSlug);
  const info = await resolveVersion(idOrSlug, profile.version, profile.loader, type);
  if (seen.has(info.projectId) && info.projectId !== idOrSlug) return [];
  seen.add(info.projectId);
  const proj = await project(info.projectId);
  const dir = path.join(instanceDir, TYPE_DIRS[type] || 'mods');
  await download(info.url, path.join(dir, info.filename), info.sha1);
  const entry = {
    projectId: info.projectId, slug: proj.slug, title: proj.title, icon: proj.icon_url, type,
    versionId: info.versionId, version: info.version, filename: info.filename, url: info.url, sha1: info.sha1, enabled: true,
  };
  const result = [entry];
  if (type === 'mod') {
    for (const dep of info.dependencies) {
      if (dep.dependency_type !== 'required' || !dep.project_id) continue;
      if ((profile.mods || []).some((m) => m.projectId === dep.project_id)) continue;
      try {
        result.push(...(await install(profile, instanceDir, dep.project_id, 'mod', seen)));
      } catch { /* Abhaengigkeit ohne passende Version – ueberspringen */ }
    }
  }
  return result;
}

async function removeFile(instanceDir, mod) {
  const dir = path.join(instanceDir, TYPE_DIRS[mod.type] || 'mods');
  await fsp.rm(path.join(dir, mod.filename), { force: true });
  await fsp.rm(path.join(dir, mod.filename + '.disabled'), { force: true });
}

async function setEnabled(instanceDir, mod, enabled) {
  const dir = path.join(instanceDir, TYPE_DIRS[mod.type] || 'mods');
  const on = path.join(dir, mod.filename), off = on + '.disabled';
  try {
    if (enabled) await fsp.rename(off, on); else await fsp.rename(on, off);
  } catch { /* Datei fehlt – wird beim naechsten Start neu geladen */ }
}

module.exports = { API, TYPE_DIRS, search, resolveVersion, install, removeFile, setEnabled };
