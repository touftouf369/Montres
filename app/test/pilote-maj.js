// Test (MONTRES_TEST=maj) : une version plus récente publiée sur GitHub est téléchargée, vérifiée, proposée.
const { session } = require('electron');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
module.exports = (app, get) => {
  const zip = Buffer.from('faux zip de test');
  const man = JSON.stringify({ version: '9.9.9', electron: process.versions.electron, sha256: crypto.createHash('sha256').update(zip).digest('hex'), notes: 'Test' });
  session.defaultSession.protocol.handle('https', req => {
    const u = new URL(req.url);
    if (u.pathname.endsWith('/maj/manifest.json')) return new Response(man);
    if (u.pathname.endsWith('/maj/montres-app.zip')) return new Response(zip);
    return new Response('', { status: 404 });
  });
  setTimeout(async () => {
    const { win } = get();
    const bouton = await win.webContents.executeJavaScript("(()=>{const b=document.getElementById('majb');return b.classList.contains('on')?b.textContent:'caché'})()");
    const dir = path.join(app.getPath('userData'), 'maj');
    const ver = await win.webContents.executeJavaScript("document.getElementById('ver').textContent");
    console.log('[test] version :', ver);
    console.log('[test] bouton :', bouton, '| fichiers :', fs.existsSync(dir) ? fs.readdirSync(dir) : 'aucun');
    app.quit();
  }, 9000);
};
