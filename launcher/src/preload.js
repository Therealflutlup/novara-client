'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('novara', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s) => ipcRenderer.invoke('settings:save', s),
  play: () => ipcRenderer.invoke('game:play'),
  install: () => ipcRenderer.invoke('game:install'),
  news: () => ipcRenderer.invoke('backend:news'),
  openFolder: (which) => ipcRenderer.invoke('open:folder', which),
  openUrl: (url) => ipcRenderer.invoke('open:url', url),
  onProgress: (cb) => ipcRenderer.on('progress', (_e, p) => cb(p)),
  minimize: () => ipcRenderer.send('win:minimize'),
  maximize: () => ipcRenderer.send('win:maximize'),
  close: () => ipcRenderer.send('win:close'),
});
