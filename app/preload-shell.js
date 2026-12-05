const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('barre', {
  onglet: nom => ipcRenderer.send('onglet', String(nom)),
  nav: quoi => ipcRenderer.send('nav', String(quoi)),
  etat: () => ipcRenderer.invoke('etat'),
  surEtat: cb => ipcRenderer.on('etat', (e, d) => cb(d)),
  surOnglet: cb => ipcRenderer.on('onglet', (e, d) => cb(d)),
  maj: () => ipcRenderer.invoke('maj'),
  surMaj: cb => ipcRenderer.on('maj', (e, d) => cb(d)),
  installerMaj: () => ipcRenderer.send('maj:installer'),
  version: () => ipcRenderer.invoke('version'),
  verifierMaj: () => ipcRenderer.send('maj:verifier')
});
