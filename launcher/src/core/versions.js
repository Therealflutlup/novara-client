'use strict';
const { getJson } = require('./http');

const API = {
  mojang: process.env.NOVARA_MOJANG_META || 'https://piston-meta.mojang.com',
  fabric: process.env.NOVARA_FABRIC_META || 'https://meta.fabricmc.net',
};

let manifestCache = null;

async function manifest() {
  if (!manifestCache) manifestCache = await getJson(`${API.mojang}/mc/game/version_manifest_v2.json`);
  return manifestCache;
}

/** Liste der Minecraft-Versionen. */
async function listVersions(includeSnapshots = false) {
  const m = await manifest();
  return m.versions
    .filter((v) => v.type === 'release' || (includeSnapshots && v.type === 'snapshot'))
    .map((v) => ({ id: v.id, type: v.type, date: v.releaseTime }));
}

async function versionEntry(id) {
  const m = await manifest();
  const v = m.versions.find((x) => x.id === id);
  if (!v) throw new Error(`Minecraft ${id} gibt es nicht`);
  return v;
}

/** Neueste stabile Fabric-Loader-Version fuer eine Spielversion. */
async function fabricLoader(gameVersion) {
  const list = await getJson(`${API.fabric}/v2/versions/loader/${encodeURIComponent(gameVersion)}`);
  if (!list.length) throw new Error(`Fabric unterstützt Minecraft ${gameVersion} (noch) nicht`);
  const pick = list.find((l) => l.loader && l.loader.stable) || list[0];
  return pick.loader.version;
}

async function fabricProfile(gameVersion, loaderVersion) {
  return getJson(`${API.fabric}/v2/versions/loader/${encodeURIComponent(gameVersion)}/${encodeURIComponent(loaderVersion)}/profile/json`);
}

module.exports = { API, listVersions, versionEntry, fabricLoader, fabricProfile };
