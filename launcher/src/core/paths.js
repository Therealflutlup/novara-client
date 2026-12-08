'use strict';
const path = require('path');
const os = require('os');

function root() {
  if (process.env.NOVARA_HOME) return process.env.NOVARA_HOME;
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), '.novara');
  return path.join(os.homedir(), '.novara');
}

function officialMinecraftDir() {
  if (process.platform === 'win32') return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), '.minecraft');
  if (process.platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', 'minecraft');
  return path.join(os.homedir(), '.minecraft');
}

const P = {
  root,
  shared: () => path.join(root(), 'shared'),
  versions: () => path.join(root(), 'shared', 'versions'),
  libraries: () => path.join(root(), 'shared', 'libraries'),
  assets: () => path.join(root(), 'shared', 'assets'),
  runtime: () => path.join(root(), 'runtime'),
  instances: () => path.join(root(), 'instances'),
  instance: (id) => path.join(root(), 'instances', id),
  profilesFile: () => path.join(root(), 'profiles.json'),
  accountFile: () => path.join(root(), 'account.dat'),
  officialMinecraftDir,
};

module.exports = P;
