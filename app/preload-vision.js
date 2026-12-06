const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('vision', {
  pret: () => ipcRenderer.send('vision:pret'),
  progres: p => ipcRenderer.send('vision:progres', { status: String(p && p.status || ''), file: String(p && p.file || ''), progress: Number(p && p.progress) || 0 }),
  resultat: r => ipcRenderer.send('vision:resultat', r),
  surImage: cb => ipcRenderer.on('vision:image', (e, d) => cb(d)),
  surTextes: cb => ipcRenderer.on('vision:textes', (e, d) => cb(d))
});
