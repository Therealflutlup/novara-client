'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const call = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);

contextBridge.exposeInMainWorld('novara', {
  init: call('app:init'),
  saveSettings: call('settings:save'),
  profiles: {
    list: call('profiles:list'), save: call('profiles:save'), remove: call('profiles:delete'),
    duplicate: call('profiles:duplicate'), select: call('profiles:select'), folder: call('profiles:folder'),
  },
  versions: call('versions:list'),
  modrinth: { search: call('modrinth:search'), install: call('modrinth:install') },
  mods: { toggle: call('mods:toggle'), remove: call('mods:remove') },
  auth: { login: call('auth:login'), cancel: call('auth:cancel'), logout: call('auth:logout') },
  play: call('game:play'),
  stop: call('game:stop'),
  overview: call('backend:overview'),
  cosmetics: { own: call('cosmetics:own'), select: call('cosmetics:select') },
  openUrl: call('open:url'),
  servers: { ping: call('servers:ping') },
  skin: { get: call('skin:get'), upload: call('skin:upload') },
  on: (ch, cb) => ipcRenderer.on(ch, (_e, d) => cb(d)),
  minimize: () => ipcRenderer.send('win:minimize'),
  maximize: () => ipcRenderer.send('win:maximize'),
  close: () => ipcRenderer.send('win:close'),
});
