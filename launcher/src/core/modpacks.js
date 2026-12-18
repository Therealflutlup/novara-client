'use strict';
// Modpacks von Modrinth (.mrpack) und CurseForge (.zip mit manifest.json) als neues Profil installieren.
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const path = require('path');
const AdmZip = require('adm-zip');
const P = require('./paths');
const profiles = require('./profiles');
const modrinth = require('./modrinth');
const curseforge = require('./curseforge');
const { getJson, download, downloadAll } = require('./http');

/** Loader, die der Launcher starten kann. */
const SUPPORTED = ['fabric', 'quilt'];
const LOADER_LABEL = { fabric: 'Fabric', quilt: 'Quilt', forge: 'Forge', neoforge: 'NeoForge', vanilla: 'Vanilla' };

/** Ordner -> Inhaltsart (fuer die Liste "Installiert") */
const DIR_TYPE = { mods: 'mod', resourcepacks: 'resourcepack', shaderpacks: 'shader' };

/** Weg innerhalb des Profilordners pruefen (keine ../-Tricks aus fremden Paketen). */
function safeJoin(root, rel) {
  const norm = String(rel || '').replace(/\\/g, '/');
  if (!norm || norm.startsWith('/') || /^[a-zA-Z]:/.test(norm) || norm.split('/').includes('..')) return null;
  const out = path.resolve(root, norm);
  return out.startsWith(path.resolve(root) + path.sep) ? out : null;
}

function extractFolder(zip, prefix, dest) {
  let n = 0;
  for (const e of zip.getEntries()) {
    if (e.isDirectory || !e.entryName.startsWith(prefix + '/')) continue;
    const target = safeJoin(dest, e.entryName.slice(prefix.length + 1));
    if (!target) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, e.getData());
    n++;
  }
  return n;
}

// ---------------- Suche ----------------
async function searchModrinth({ query = '', gameVersion, offset = 0, limit = 20, sort = 'relevance' }) {
  const facets = [['project_type:modpack']];
  if (gameVersion) facets.push([`versions:${gameVersion}`]);
  const q = new URLSearchParams({ query, facets: JSON.stringify(facets), offset: String(offset), limit: String(limit), index: sort });
  const res = await getJson(`${modrinth.API}/v2/search?${q}`);
  return {
    total: res.total_hits,
    hits: res.hits.map((h) => {
      const loaders = (h.categories || []).concat(h.display_categories || []).filter((c) => LOADER_LABEL[c]);
      const uniq = [...new Set(loaders)];
      return {
        id: h.project_id, source: 'modrinth', title: h.title, description: h.description, icon: h.icon_url, downloads: h.downloads,
        author: h.author, loaders: uniq, supported: uniq.some((l) => SUPPORTED.includes(l)),
        versions: (h.versions || []).filter((v) => /^\d/.test(v)).slice(-3).reverse(),
      };
    }),
  };
}

async function searchCurseforge({ query = '', gameVersion, offset = 0, limit = 20, sort = 'relevance' }) {
  const q = new URLSearchParams({
    gameId: '432', classId: String(curseforge.CLASS.modpack), searchFilter: query,
    sortField: String({ relevance: 1, downloads: 6, follows: 2, newest: 11, updated: 3 }[sort] || 2), sortOrder: 'desc',
    index: String(offset), pageSize: String(limit),
  });
  if (gameVersion) q.set('gameVersion', gameVersion);
  let res, notice;
  try {
    res = await curseforge.cf(`/v1/mods/search?${q}`);
  } catch (e) {
    if (e.code !== 'search_locked') throw e;
    const list = await curseforge.browse({ query, type: 'modpack', gameVersion });
    res = { data: list.slice(offset, offset + limit), pagination: { totalCount: list.length } };
    notice = 'locked';
  }
  return {
    notice,
    total: Math.min((res.pagination && res.pagination.totalCount) || 0, 10000),
    hits: (res.data || []).map((m) => {
      const idx = m.latestFilesIndexes || [];
      const loaders = [...new Set(idx.map((x) => curseforge.LOADER_NAME[x.modLoader]).filter(Boolean))];
      const versions = [...new Set(idx.map((x) => x.gameVersion))].slice(0, 3);
      return {
        id: 'cf:' + m.id, cfId: m.id, source: 'curseforge', title: m.name, description: m.summary,
        icon: m.logo && (m.logo.thumbnailUrl || m.logo.url) || '', downloads: m.downloadCount || 0,
        author: (m.authors && m.authors[0] && m.authors[0].name) || '?', loaders,
        supported: !loaders.length || loaders.some((l) => SUPPORTED.includes(l)), versions,
      };
    }),
  };
}

async function search(params) {
  return params.source === 'curseforge' ? searchCurseforge(params) : searchModrinth(params);
}

// ---------------- Installation ----------------
async function newProfile({ name, version, loader, loaderVersion, icon, pack }) {
  return profiles.upsert({
    name: name.slice(0, 40), version, loader, loaderVersion: loaderVersion || undefined, color: '#5b8def', icon: icon || '',
    novara: false, performance: false, ram: 6, jvmArgs: '', mods: [], lastPlayed: null, pack,
  });
}

/** Modrinth-Modpack (.mrpack). */
async function installModrinth(projectId, progress) {
  progress('Modpack wird gesucht …', 0);
  const [proj, versions] = await Promise.all([
    getJson(`${modrinth.API}/v2/project/${encodeURIComponent(projectId)}`),
    getJson(`${modrinth.API}/v2/project/${encodeURIComponent(projectId)}/version`),
  ]);
  const usable = versions.filter((v) => (v.loaders || []).some((l) => SUPPORTED.includes(l)));
  if (!usable.length) throw new Error(`„${proj.title}“ gibt es nur für ${[...new Set(versions.flatMap((v) => v.loaders || []))].map((l) => LOADER_LABEL[l] || l).join('/')} – das kann der Launcher noch nicht starten.`);
  const v = usable.find((x) => x.version_type === 'release') || usable[0];
  const file = v.files.find((f) => f.primary) || v.files[0];
  const tmp = path.join(os.tmpdir(), `granit-pack-${Date.now()}.mrpack`);
  progress('Modpack wird geladen …', 0.03);
  await download(file.url, tmp, file.hashes && file.hashes.sha1);
  try {
    return await installModrinthFile(tmp, progress, { proj, v });
  } finally {
    fsp.rm(tmp, { force: true }).catch(() => {});
  }
}

/** Modrinth-Modpack aus einer .mrpack-Datei. */
async function installModrinthFile(file, progress, from = null) {
  {
    const zip = new AdmZip(file);
    const entry = zip.getEntry('modrinth.index.json');
    if (!entry) throw new Error('Das ist kein gültiges Modrinth-Modpack');
    const index = JSON.parse(entry.getData().toString('utf8'));
    const dep = index.dependencies || {};
    const loader = dep['fabric-loader'] ? 'fabric' : dep['quilt-loader'] ? 'quilt' : null;
    if (!loader) throw new Error('Dieses Modpack braucht Forge oder NeoForge – das kann der Launcher noch nicht starten.');
    const title = from ? from.proj.title : (index.name || path.basename(file).replace(/\.mrpack$/i, ''));
    const ver = from ? from.v.version_number : (index.versionId || '');
    const profile = await newProfile({
      name: `${title} ${ver}`.trim(), version: dep.minecraft, loader,
      loaderVersion: dep['fabric-loader'] || dep['quilt-loader'], icon: from ? from.proj.icon_url : '',
      pack: from ? { source: 'modrinth', id: from.proj.id, versionId: from.v.id, name: title, version: ver } : { source: 'modrinth', id: 'datei', name: title, version: ver },
    });
    const dir = P.instance(profile.id);
    const tasks = [];
    const mods = [];
    for (const f of index.files || []) {
      if (f.env && f.env.client === 'unsupported') continue;
      const dest = safeJoin(dir, f.path);
      const url = (f.downloads || [])[0];
      if (!dest || !url) continue;
      tasks.push({ url, dest, sha1: f.hashes && f.hashes.sha1 });
      const top = f.path.split('/')[0];
      if (DIR_TYPE[top] && f.path.split('/').length === 2) {
        mods.push({ projectId: 'pack:' + f.path, source: 'modpack', title: path.basename(f.path).replace(/\.(jar|zip)$/, ''), type: DIR_TYPE[top],
          version: '', filename: path.basename(f.path), url, sha1: f.hashes && f.hashes.sha1, enabled: true });
      }
    }
    progress(`Mods werden geladen (0/${tasks.length}) …`, 0.05);
    await downloadAll(tasks, (d, t) => progress(`Mods werden geladen (${d}/${t}) …`, 0.05 + 0.85 * d / t), 8);
    progress('Einstellungen werden übernommen …', 0.92);
    extractFolder(zip, 'overrides', dir);
    extractFolder(zip, 'client-overrides', dir);
    await profiles.update(profile.id, (p) => { p.mods = mods; });
    return { profileId: profile.id, name: profile.name, blocked: [] };
  }
}

/** CurseForge-Modpack (.zip mit manifest.json). */
async function installCurseforge(cfId, progress) {
  const id = Number(String(cfId).replace(/^cf:/, ''));
  progress('Modpack wird gesucht …', 0);
  const [proj, filesRes] = await Promise.all([curseforge.cf(`/v1/mods/${id}`).then((r) => r.data), curseforge.cf(`/v1/mods/${id}/files?pageSize=50`)]);
  const files = (filesRes.data || []).sort((a, b) => String(b.fileDate).localeCompare(String(a.fileDate)));
  const usable = files.filter((f) => (f.gameVersions || []).some((g) => /^(fabric|quilt)$/i.test(g)));
  const pick = usable.find((f) => f.releaseType === 1) || usable[0];
  if (!pick) throw new Error(`„${proj.name}“ gibt es nur für Forge/NeoForge – das kann der Launcher noch nicht starten.`);
  if (!pick.downloadUrl) throw new Error(`„${proj.name}“ erlaubt keine Downloads über andere Launcher.`);
  const tmp = path.join(os.tmpdir(), `granit-pack-${Date.now()}.zip`);
  progress('Modpack wird geladen …', 0.03);
  await download(pick.downloadUrl, tmp, curseforge.sha1Of(pick));
  try {
    return await installCurseforgeZip(tmp, progress, { id, proj, pick });
  } finally {
    fsp.rm(tmp, { force: true }).catch(() => {});
  }
}

/** CurseForge-Modpack aus einer .zip-Datei (heruntergeladen oder vom Nutzer gewaehlt). */
async function installCurseforgeZip(file, progress, from = null) {
  {
    const zip = new AdmZip(file);
    const entry = zip.getEntry('manifest.json');
    if (!entry) throw new Error('Das ist kein gültiges CurseForge-Modpack (manifest.json fehlt)');
    const man = JSON.parse(entry.getData().toString('utf8'));
    const ml = ((man.minecraft && man.minecraft.modLoaders) || []).find((x) => x.primary) || ((man.minecraft && man.minecraft.modLoaders) || [])[0];
    const m = /^(fabric|quilt|forge|neoforge)-(.+)$/.exec(ml ? ml.id : '');
    if (!m || !SUPPORTED.includes(m[1])) throw new Error('Dieses Modpack braucht Forge oder NeoForge – das kann der Launcher noch nicht starten.');
    const proj = from ? from.proj : { name: man.name || path.basename(file).replace(/\.zip$/i, '') };
    const profile = await newProfile({
      name: `${proj.name} ${man.version || ''}`.trim(), version: man.minecraft.version, loader: m[1], loaderVersion: m[2],
      icon: proj.logo && proj.logo.thumbnailUrl,
      pack: from ? { source: 'curseforge', id: String(from.id), versionId: String(from.pick.id), name: proj.name, version: man.version || from.pick.displayName }
        : { source: 'curseforge', id: 'datei', name: proj.name, version: man.version || '' },
    });
    const dir = P.instance(profile.id);
    const wanted = (man.files || []).filter((f) => f.required !== false);
    progress('Liste der Mods wird geladen …', 0.06);
    const infos = [], projects = {};
    for (let i = 0; i < wanted.length; i += 200) {
      const part = wanted.slice(i, i + 200);
      const [fr, pr] = await Promise.all([
        curseforge.cf('/v1/mods/files', { fileIds: part.map((f) => f.fileID) }),
        curseforge.cf('/v1/mods', { modIds: part.map((f) => f.projectID) }),
      ]);
      infos.push(...(fr.data || []));
      for (const p of pr.data || []) projects[p.id] = p;
    }
    const classDir = { 6: 'mods', 12: 'resourcepacks', 6552: 'shaderpacks' };
    const tasks = [], mods = [], blocked = [];
    for (const f of infos) {
      const pr = projects[f.modId] || {};
      const folder = classDir[pr.classId] || 'mods';
      if (!f.downloadUrl) {
        blocked.push({ name: pr.name || f.displayName, fileName: f.fileName, folder, page: pr.links && pr.links.websiteUrl ? `${pr.links.websiteUrl}/files/${f.id}` : null });
        continue;
      }
      const dest = safeJoin(dir, `${folder}/${f.fileName}`);
      if (!dest) continue;
      tasks.push({ url: f.downloadUrl, dest, sha1: curseforge.sha1Of(f) });
      mods.push({ projectId: 'cf:' + f.modId, source: 'curseforge', slug: pr.slug, title: pr.name || f.displayName, icon: pr.logo && pr.logo.thumbnailUrl,
        type: DIR_TYPE[folder], versionId: String(f.id), version: f.displayName, filename: f.fileName, url: f.downloadUrl, sha1: curseforge.sha1Of(f), enabled: true });
    }
    progress(`Mods werden geladen (0/${tasks.length}) …`, 0.1);
    await downloadAll(tasks, (d, t) => progress(`Mods werden geladen (${d}/${t}) …`, 0.1 + 0.8 * d / t), 8);
    progress('Einstellungen werden übernommen …', 0.92);
    extractFolder(zip, man.overrides || 'overrides', dir);
    await profiles.update(profile.id, (p) => { p.mods = mods; p.blocked = blocked; });
    return { profileId: profile.id, name: profile.name, blocked };
  }
}

async function install(source, id, progress = () => {}) {
  return source === 'curseforge' ? installCurseforge(id, progress) : installModrinth(id, progress);
}

/** Modpack-Datei vom Rechner: CurseForge (.zip) oder Modrinth (.mrpack). */
async function installFile(file, progress = () => {}) {
  if (/\.mrpack$/i.test(file)) return installModrinthFile(file, progress);
  return installCurseforgeZip(file, progress);
}

module.exports = { search, install, installFile, SUPPORTED, safeJoin };
