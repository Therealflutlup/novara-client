'use strict';
// Uebergangsloesung: Start ueber den offiziellen Minecraft Launcher (bis Mojang die Azure-App freischaltet).
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { shell } = require('electron');
const P = require('./paths');
const versions = require('./versions');
const { readJson, writeJson } = require('./http');

async function prepare(profile, iconDataUrl) {
  const mcDir = P.officialMinecraftDir();
  if (!fs.existsSync(mcDir)) throw new Error('Der offizielle Minecraft Launcher ist nicht installiert.');
  let versionId = profile.version;
  if (profile.loader === 'fabric') {
    const loader = profile.loaderVersion || (await versions.fabricLoader(profile.version));
    const fabric = await versions.fabricProfile(profile.version, loader);
    versionId = fabric.id;
    const dir = path.join(mcDir, 'versions', fabric.id);
    await writeJson(path.join(dir, `${fabric.id}.json`), fabric);
    const jar = path.join(dir, `${fabric.id}.jar`);
    if (!fs.existsSync(jar)) fs.writeFileSync(jar, Buffer.alloc(0));
  } else if (profile.loader === 'quilt') {
    const loader = profile.loaderVersion || (await versions.quiltLoader(profile.version));
    const quilt = await versions.quiltProfile(profile.version, loader);
    versionId = quilt.id;
    const dir = path.join(mcDir, 'versions', quilt.id);
    await writeJson(path.join(dir, `${quilt.id}.json`), quilt);
    const jar = path.join(dir, `${quilt.id}.jar`);
    if (!fs.existsSync(jar)) fs.writeFileSync(jar, Buffer.alloc(0));
  }
  const file = path.join(mcDir, 'launcher_profiles.json');
  const data = await readJson(file, { profiles: {}, settings: {}, version: 3 });
  data.profiles = data.profiles || {};
  const key = `novara-${profile.id}`;
  const old = data.profiles[key] || {};
  const now = new Date().toISOString();
  const ram = Math.max(2, Number(profile.ram) || 4);
  data.profiles[key] = {
    ...old, name: `Granit – ${profile.name}`, type: 'custom', created: old.created || now, lastUsed: now,
    lastVersionId: versionId, gameDir: P.instance(profile.id),
    javaArgs: `-Xmx${ram}G -Xms${Math.min(2, ram)}G -XX:+UseG1GC ${profile.jvmArgs || ''}`.trim(),
    icon: iconDataUrl || old.icon || 'Grass',
  };
  await writeJson(file, data);
}

function start() {
  if (process.platform !== 'win32') { shell.openExternal('minecraft://'); return; }
  const candidates = [
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Minecraft Launcher', 'MinecraftLauncher.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Minecraft Launcher', 'MinecraftLauncher.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Minecraft Launcher', 'MinecraftLauncher.exe'),
  ];
  for (const exe of candidates) {
    if (exe && fs.existsSync(exe)) { spawn(exe, [], { detached: true, stdio: 'ignore' }).unref(); return; }
  }
  spawn('explorer.exe', ['shell:AppsFolder\\Microsoft.4297127D64EC6_8wekyb3d8bbwe!Minecraft'], { detached: true, stdio: 'ignore' }).unref();
}

module.exports = { prepare, start };
