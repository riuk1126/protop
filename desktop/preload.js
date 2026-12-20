// Puente seguro entre Protop (la página) y la computadora
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('protopNative', {
  platform: process.platform,
  version: () => ipcRenderer.invoke('protop:version'),
  saveFile: (name, data) => ipcRenderer.invoke('protop:save', { name, data }),
  openExternal: (url) => ipcRenderer.send('protop:open-external', url),
  downloadBundle: (url, version) => ipcRenderer.invoke('protop:download-bundle', { url, version }),
  onBundleProgress: (cb) => { const h = (e, p) => cb(p); ipcRenderer.on('protop:bundle-progress', h); return () => ipcRenderer.removeListener('protop:bundle-progress', h); },
  restart: () => ipcRenderer.send('protop:restart'),
  appReady: () => ipcRenderer.send('protop:app-ready'),
  onOpenFile: (cb) => ipcRenderer.on('protop:open-file', (e, f) => cb(f)),
  onSplash: (cb) => ipcRenderer.on('protop:splash', (e, t) => cb(t)),
});
