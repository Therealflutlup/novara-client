'use strict';
// Profile wie bei NoRisk: jedes Profil hat eigene Version, eigene Mods und einen eigenen Spielordner.
const fsp = require('fs').promises;
const crypto = require('crypto');
const P = require('./paths');
const { readJson, writeJson } = require('./http');

const NOVARA_VERSION = '1.21.4';
/** Versionen, fuer die es den Granit Client gibt. */
const NOVARA_VERSIONS = ['1.21.1', '1.21.4', '1.21.5', '1.21.8', '1.21.9', '1.21.10', '1.21.11', '26.3'];

/** Performance-Mods, die Novara-Profile automatisch bekommen (Modrinth-Slugs). */
const PERFORMANCE_MODS = ['fabric-api', 'sodium', 'lithium', 'ferrite-core', 'entityculling', 'immediatelyfast', 'modmenu'];

function newId() { return crypto.randomBytes(6).toString('hex'); }

function defaultProfile() {
  return {
    id: 'novara', name: 'Granit Client', color: '#e8833a', icon: '',
    version: NOVARA_VERSION, loader: 'fabric', novara: true, performance: true,
    ram: 4, jvmArgs: '', mods: [], created: new Date().toISOString(), lastPlayed: null,
  };
}

function defaultProfile263() {
  return { ...defaultProfile(), id: 'granit-263', name: 'Granit Client 26.3', color: '#d9a066', version: '26.3' };
}

function defaultProfile12111() {
  return { ...defaultProfile(), id: 'granit-12111', name: 'Granit Client 1.21.11', color: '#c96f2e', version: '1.21.11' };
}

async function load() {
  const data = await readJson(P.profilesFile(), null);
  if (data && Array.isArray(data.profiles) && data.profiles.length) {
    // altes Design: Lila-Standardfarbe auf die neue Farbe umstellen
    for (const p of data.profiles) if (p.id === 'novara' && (p.color === '#8b5cf6' || p.color === '#3ddc84')) p.color = '#e8833a';
    for (const p of data.profiles) if (p.id === 'novara' && p.name === 'Novara Client') p.name = 'Granit Client';
    // einmalig ein Profil fuer 1.21.11 anlegen
    if (!data.added12111) {
      data.added12111 = true;
      if (!data.profiles.some((p) => p.id === 'granit-12111')) data.profiles.push(defaultProfile12111());
      await writeJson(P.profilesFile(), data);
    }
    if (!data.added263) {
      data.added263 = true;
      if (!data.profiles.some((p) => p.id === 'granit-263')) data.profiles.push(defaultProfile263());
      await writeJson(P.profilesFile(), data);
    }
    return data;
  }
  const fresh = { selected: 'novara', added12111: true, added263: true, profiles: [defaultProfile(), defaultProfile12111(), defaultProfile263()] };
  await writeJson(P.profilesFile(), fresh);
  return fresh;
}

async function save(data) { await writeJson(P.profilesFile(), data); }

async function list() { return load(); }

async function get(id) {
  const d = await load();
  return d.profiles.find((p) => p.id === id) || null;
}

async function upsert(profile) {
  const d = await load();
  if (!profile.id) {
    profile.id = newId();
    profile.created = new Date().toISOString();
    profile.mods = profile.mods || [];
  }
  // Novara-Mod gibt es nur fuer die passende Version mit Fabric
  if (!NOVARA_VERSIONS.includes(profile.version) || profile.loader !== 'fabric') profile.novara = false;
  if (profile.loader !== 'fabric') profile.performance = false;
  const i = d.profiles.findIndex((p) => p.id === profile.id);
  if (i >= 0) {
    const old = d.profiles[i];
    // Bei Versions-/Loaderwechsel passen alte Mods nicht mehr – Dateien mit entfernen
    if (old.version !== profile.version || old.loader !== profile.loader) {
      const modrinth = require('./modrinth');
      for (const m of old.mods || []) await modrinth.removeFile(P.instance(old.id), m).catch(() => {});
      profile.mods = [];
    }
    d.profiles[i] = { ...old, ...profile };
  } else {
    d.profiles.push(profile);
  }
  await save(d);
  return d.profiles.find((p) => p.id === profile.id);
}

async function remove(id) {
  const d = await load();
  if (d.profiles.length <= 1) throw new Error('Das letzte Profil kann nicht gelöscht werden');
  d.profiles = d.profiles.filter((p) => p.id !== id);
  if (d.selected === id) d.selected = d.profiles[0].id;
  await save(d);
  await fsp.rm(P.instance(id), { recursive: true, force: true });
  return d;
}

async function duplicate(id) {
  const d = await load();
  const src = d.profiles.find((p) => p.id === id);
  if (!src) throw new Error('Profil nicht gefunden');
  const copy = { ...JSON.parse(JSON.stringify(src)), id: newId(), name: src.name + ' (Kopie)', created: new Date().toISOString(), lastPlayed: null };
  d.profiles.push(copy);
  await save(d);
  try {
    await fsp.cp(P.instance(id), P.instance(copy.id), { recursive: true });
  } catch { /* Quelle noch nie gestartet */ }
  return copy;
}

async function select(id) {
  const d = await load();
  if (d.profiles.some((p) => p.id === id)) d.selected = id;
  await save(d);
  return d;
}

async function update(id, fn) {
  const d = await load();
  const p = d.profiles.find((x) => x.id === id);
  if (!p) throw new Error('Profil nicht gefunden');
  await fn(p);
  await save(d);
  return p;
}

module.exports = { NOVARA_VERSION, NOVARA_VERSIONS, PERFORMANCE_MODS, load, list, get, upsert, remove, duplicate, select, update };
