const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('montres', {
  chercher: (site, q, max, opts) => ipcRenderer.send('chercher', { site: String(site), q: String(q), max: Number(max) || 200, force: !!(opts && opts.force), montrer: !!(opts && opts.montrer) }),
  fiche: (url, auto) => ipcRenderer.send('fiche', { url: String(url), auto: !!auto }),
  photos: l => ipcRenderer.send('photos', (Array.isArray(l) ? l : []).map(x => ({ id: String(x.id), img: String(x.img) }))),
  ouvrir: url => ipcRenderer.send('ouvrir', String(url)),
  onglet: nom => ipcRenderer.send('onglet', String(nom)),
  store: () => ipcRenderer.invoke('store'),
  etat: () => ipcRenderer.invoke('etat'),
  surStore: cb => ipcRenderer.on('store', (e, d) => cb(d)),
  surEtat: cb => ipcRenderer.on('etat', (e, d) => cb(d))
});
