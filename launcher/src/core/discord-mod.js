'use strict';
// Die Granit Discord-Mod gibt es nicht mehr. Dieses Modul entfernt sie nur noch:
// stellt discord_desktop_core/index.js wieder her und loescht den Mod-Ordner.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const MARK = '// Granit Discord-Mod';
const ORIGINAL = "module.exports = require('./core.asar');";
const DIRS = ['Discord', 'DiscordPTB', 'DiscordCanary'];

async function cleanup() {
  const local = process.env.LOCALAPPDATA;
  if (local) {
    for (const d of DIRS) {
      const root = path.join(local, d);
      if (!fs.existsSync(root)) continue;
      for (const app of fs.readdirSync(root).filter((x) => /^app-[\d.]+$/.test(x))) {
        const mods = path.join(root, app, 'modules');
        if (!fs.existsSync(mods)) continue;
        for (const core of fs.readdirSync(mods).filter((x) => /^discord_desktop_core-\d+$/.test(x))) {
          const idx = path.join(mods, core, 'discord_desktop_core', 'index.js');
          const txt = await fsp.readFile(idx, 'utf8').catch(() => null);
          if (!txt || !txt.includes(MARK)) continue;
          const rest = txt.split('\n').filter((l) => !l.includes(MARK) && !l.includes('[Granit]')).join('\n').trim();
          await fsp.writeFile(idx, (rest.includes('core.asar') ? rest : ORIGINAL) + '\n');
        }
      }
    }
  }
  const base = process.env.APPDATA;
  if (base) await fsp.rm(path.join(base, 'Granit', 'discord-mod'), { recursive: true, force: true });
}

module.exports = { cleanup };
