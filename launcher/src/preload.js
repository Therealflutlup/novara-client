'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

const call = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);

contextBridge.exposeInMainWorld('novara', {
  init: call('app:init'),
  pathForFile: (f) => { try { return webUtils.getPathForFile(f); } catch { return null; } },
  saveSettings: call('settings:save'),
  profiles: {
    list: call('profiles:list'), save: call('profiles:save'), remove: call('profiles:delete'),
    duplicate: call('profiles:duplicate'), select: call('profiles:select'), folder: call('profiles:folder'),
  },
  versions: call('versions:list'),
  modrinth: { search: call('modrinth:search'), install: call('modrinth:install') },
  curseforge: { install: call('curseforge:install') },
  hosting: {
    list: call('servers:list'), paperVersions: call('servers:paperVersions'), create: call('servers:create'), importFolder: call('servers:import'),
    remove: call('servers:remove'), start: call('servers:start'), stop: call('servers:stop'), command: call('servers:command'), logs: call('servers:logs'),
    settings: call('servers:settings'), saveSettings: call('servers:saveSettings'), setIcon: call('servers:setIcon'), setGranit: call('servers:setGranit'),
    pluginSearch: call('servers:pluginSearch'), pluginInstall: call('servers:pluginInstall'), plugins: call('servers:plugins'),
    pluginToggle: call('servers:pluginToggle'), pluginRemove: call('servers:pluginRemove'), addFiles: call('servers:addFiles'),
    browse: call('servers:browse'), openFolder: call('servers:openFolder'),
  },
  modpacks: { search: call('modpacks:search'), install: call('modpacks:install'), installFile: call('modpacks:installFile') },
  mods: { toggle: call('mods:toggle'), remove: call('mods:remove') },
  auth: { login: call('auth:login'), cancel: call('auth:cancel'), logout: call('auth:logout') },
  accounts: { list: call('accounts:list'), select: call('accounts:select') },
  granit: (method, path, body) => ipcRenderer.invoke('granit:call', method, path, body),
  chatMedia: (id) => ipcRenderer.invoke('chat:media', id),
  team: (method, path, body) => ipcRenderer.invoke('team:call', method, path, body),
  teamUploadMod: (id) => ipcRenderer.invoke('team:uploadMod', id),
  teamWebLogin: () => ipcRenderer.invoke('team:weblogin'),
  exmods: { install: (profileId, mod) => ipcRenderer.invoke('exmods:install', profileId, mod) },
  play: call('game:play'),
  stop: call('game:stop'),
  overview: call('backend:overview'),
  cosmetics: { own: call('cosmetics:own'), select: call('cosmetics:select'), cape: call('cosmetics:cape'), petTexture: call('cosmetics:petTexture') },
  openUrl: call('open:url'),
  servers: { ping: call('servers:ping') },
  skin: { get: call('skin:get'), upload: call('skin:upload'), of: call('skin:of') },
  party: { joinFile: call('party:joinFile') },
  bg: { get: call('bg:get'), pick: call('bg:pick') },
  discord: { login: call('discord:login'), logout: call('discord:logout'), presence: call('discord:presence') },
  update: { check: call('update:check'), download: call('update:download'), install: call('update:install') },
  admin: { check: call('admin:check') },
  news: { list: call('news:list'), post: call('news:post'), remove: call('news:delete') },
  shots: { list: call('shots:list'), open: call('shots:open'), copy: call('shots:copy'), remove: call('shots:delete'), folder: call('shots:folder') },
  on: (ch, cb) => ipcRenderer.on(ch, (_e, d) => cb(d)),
  minimize: () => ipcRenderer.send('win:minimize'),
  maximize: () => ipcRenderer.send('win:maximize'),
  close: () => ipcRenderer.send('win:close'),
});
