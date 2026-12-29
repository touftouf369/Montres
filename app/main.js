// Montres : comparateur + onglets Vinted et Leboncoin avec votre compte.
// Les annonces sont lues dans les pages que l'appli affiche, au moment où elles sont affichées.
const { app, BrowserWindow, WebContentsView, ipcMain, shell, Menu, session, net } = require('electron');
const crypto = require('crypto');
const MAJ = require('./update');
const path = require('path');
const fs = require('fs');
const M = require('./marches');
const { extraire } = require('./extraire');

const BARRE = 56;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + process.versions.chrome + ' Safari/537.36';
app.userAgentFallback = UA;
if (process.env.MONTRES_DATA) app.setPath('userData', process.env.MONTRES_DATA);

let win, vues = {}, actif = 'comparateur';
const etat = { vinted: { texte: 'Pas encore ouvert', niveau: 'repos' }, lbc: { texte: 'Pas encore ouvert', niveau: 'repos' } };
const FICHIER = () => path.join(app.getPath('userData'), 'annonces.json');
let store = { queries: {}, items: {} };
try { store = JSON.parse(fs.readFileSync(FICHIER(), 'utf8')); } catch (e) {}
// Au démarrage, on retire les annonces enregistrées qui ne respectent plus les règles (ex. lues par une ancienne version).
const qDe = {}; for (const [q, r] of Object.entries(store.queries || {})) for (const id of r.ids || []) qDe[id] = q;
for (const [id, it] of Object.entries(store.items || {})) if (!M.garder(it, 1e6, qDe[id] || '', it.catM === true)) delete store.items[id];
for (const q of Object.values(store.queries || {})) q.ids = (q.ids || []).filter(id => store.items[id]);
let tSave = null;
function sauver() { clearTimeout(tSave); tSave = setTimeout(() => { try { fs.writeFileSync(FICHIER(), JSON.stringify(store)); } catch (e) {} }, 800); }
function nettoyer() {
  // On garde 60 jours d'annonces.
  const lim = Date.now() - 60 * 864e5;
  for (const [id, it] of Object.entries(store.items)) if (Date.parse(it.last) < lim) delete store.items[id];
  for (const q of Object.values(store.queries)) q.ids = q.ids.filter(id => store.items[id]);
}

function envoyer(canal, data) {
  for (const w of [win && win.webContents, vues.comparateur && vues.comparateur.webContents]) if (w && !w.isDestroyed()) w.send(canal, data);
}
function majEtat(site, texte, niveau) { etat[site] = { texte, niveau, quand: new Date().toISOString() }; envoyer('etat', etat); }

function disposer() {
  if (!win) return;
  const [w, h] = win.getContentSize();
  for (const [nom, v] of Object.entries(vues)) {
    v.setBounds({ x: 0, y: BARRE, width: w, height: Math.max(0, h - BARRE) });
    v.setVisible(nom === actif);
  }
}
function montrer(nom) { if (!vues[nom]) return; actif = nom; disposer(); win.webContents.send('onglet', nom); vues[nom].webContents.focus(); }

function vueMarche(site) {
  const v = new WebContentsView({ webPreferences: { partition: 'persist:marches', contextIsolation: true, sandbox: true, backgroundThrottling: false } });
  v.webContents.setWindowOpenHandler(({ url }) => {
    if (M.siteDeUrl(url) === site) v.webContents.loadURL(url);
    else if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  v.webContents.on('did-start-loading', () => { if (M.rechercheDeUrl(v.webContents.getURL())) majEtat(site, 'Chargement…', 'charge'); });
  v.webContents.on('did-fail-load', (e, code, desc, url, principal) => { if (principal && code !== -3) majEtat(site, 'Page inaccessible (' + desc + ')', 'erreur'); });
  win.contentView.addChildView(v);
  return v;
}

// ---------- lecture des annonces affichées ----------
const signature = {};
async function lire(site) {
  const v = vues[site];
  if (!v || v.webContents.isDestroyed() || v.webContents.isLoading()) return;
  const url = v.webContents.getURL();
  const r = M.rechercheDeUrl(url);
  if (!r || r.site !== site || !r.q) return lireFiche(site, v, url);
  let res;
  try { res = await v.webContents.executeJavaScriptInIsolatedWorld(1001, [{ code: '(' + extraire.toString() + ')()' }]); } catch (e) { return; }
  if (!res) return;
  if (res.etat === 'verification') { majEtat(site, 'Vérification demandée : ouvrez l\'onglet ' + M.SITES[site].nom, 'verif'); return; }
  const catM = /catalog(\[\]|%5B%5D)=(97|22)(&|$)/.test(url);
  const items = (res.items || []).filter(it => M.garder({ ...it, site }, 1000, r.q, catM)).map(it => ({ ...it, catM }));
  const sig = r.q + '|' + items.map(i => i.id + ':' + i.p).join(',');
  if (signature[site] === sig) return;
  signature[site] = sig;
  const quand = new Date().toISOString();
  const { nouveaux, baisses } = M.fusionner(store, site, r.q, items, quand);
  nettoyer(); sauver();
  envoyer('store', store);
  const h = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  majEtat(site, `${items.length} annonce${items.length > 1 ? 's' : ''} lue${items.length > 1 ? 's' : ''} à ${h}` + (nouveaux ? ` · ${nouveaux} nouvelle${nouveaux > 1 ? 's' : ''}` : '') + (baisses ? ` · ${baisses} baisse${baisses > 1 ? 's' : ''}` : ''), 'ok');
}

// Page d'une annonce ouverte depuis une fiche : on garde ses photos, sa description et ses détails.
async function lireFiche(site, v, url) {
  if (!M.ficheDeUrl(url)) return;
  let res;
  try { res = await v.webContents.executeJavaScriptInIsolatedWorld(1001, [{ code: '(' + extraire.toString() + ')()' }]); } catch (e) { return; }
  if (!res) return;
  if (res.etat === 'verification') { majEtat(site, 'Vérification demandée : ouvrez l\'onglet ' + M.SITES[site].nom, 'verif'); return; }
  const f = res.fiche, it = f && store.items[f.id];
  if (!it || !(f.imgs.length || f.desc)) return;
  const sig = f.id + '|' + f.imgs.length + '|' + f.desc.length + '|' + Object.keys(f.attrs).length;
  if (signature[site] === sig) return;
  signature[site] = sig;
  store.items[f.id] = { ...it, imgs: f.imgs.length ? f.imgs : it.imgs, desc: f.desc || it.desc || '', attrs: { ...(it.attrs || {}), ...f.attrs }, fiche: new Date().toISOString(), ...(f.p > 0 && f.p <= it.p ? { p: f.p } : {}) };
  // La description révèle parfois une annonce étrangère que le titre ne trahissait pas.
  if (M.etranger(store.items[f.id])) delete store.items[f.id];
  sauver();
  envoyer('store', store);
  majEtat(site, 'Fiche de l\'annonce lue', 'ok');
}

// ---------- recherches demandées par le comparateur (une à la fois, espacées) ----------
const file = { vinted: [], lbc: [] }, dernier = { vinted: 0, lbc: 0 }, enCours = { vinted: false, lbc: false };
function demander(site, q, max, force) {
  if (!M.SITES[site] || !q) return;
  const nq = M.norm(q);
  const rq = store.queries[nq];
  if (!force && rq && rq.lu && rq.lu[site] && Date.now() - Date.parse(rq.lu[site]) < 30 * 60e3) return;
  if (file[site].some(x => x.nq === nq)) return;
  if (file[site].length >= 8) file[site].splice(file[site].findIndex(x => !x.url) < 0 ? 0 : file[site].findIndex(x => !x.url), 1);
  file[site].push({ nq, q, max });
  pomper(site);
}
function demanderFiche(url, auto) {
  const site = M.siteDeUrl(url), id = M.ficheDeUrl(url);
  if (!site || !id || !store.items[id]) return;
  const it = store.items[id];
  if (it.fiche && Date.now() - Date.parse(it.fiche) < 864e5) return;
  if (file[site].some(x => x.url === url)) return;
  // Fiche ouverte : en premier. Vérification après « Actualiser » : après les recherches.
  if (auto) { if (file[site].length >= 8) return; file[site].push({ nq: 'fiche:' + id, url }); } else file[site].unshift({ nq: 'fiche:' + id, url });
  pomper(site);
}
function pomper(site) {
  if (enCours[site] || !file[site].length) return;
  const attente = Math.max(0, dernier[site] + 8000 - Date.now());
  enCours[site] = true;
  setTimeout(() => {
    const j = file[site].shift();
    enCours[site] = false;
    if (!j) return;
    dernier[site] = Date.now();
    vues[site].webContents.loadURL(j.url || M.urlRecherche(site, j.q, j.max));
    setTimeout(() => pomper(site), 8000);
  }, attente);
}

function creer() {
  win = new BrowserWindow({
    width: 1360, height: 900, minWidth: 720, minHeight: 500, backgroundColor: '#121314', title: 'Montres',
    icon: path.join(__dirname, 'icone.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload-shell.js'), contextIsolation: true, sandbox: true }
  });
  win.on('closed', () => { if (vwin && !vwin.isDestroyed()) vwin.destroy(); });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'shell.html'));

  const comp = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'preload-app.js'), partition: 'persist:comparateur', contextIsolation: true, sandbox: true } });
  comp.webContents.setWindowOpenHandler(({ url }) => {
    const s = M.siteDeUrl(url);
    if (s) { vues[s].webContents.loadURL(url); montrer(s); }
    else if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  comp.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  win.contentView.addChildView(comp);
  vues.comparateur = comp;
  vues.vinted = vueMarche('vinted');
  vues.lbc = vueMarche('lbc');
  comp.webContents.loadFile(path.join(__dirname, 'site', 'index.html'));
  disposer();
  win.on('resize', disposer);
  setInterval(() => { lire('vinted'); lire('lbc'); }, 3000);
  for (const s of ['vinted', 'lbc']) vues[s].webContents.on('did-finish-load', () => setTimeout(() => lire(s), 1500));
}

ipcMain.on('onglet', (e, nom) => montrer(nom));
ipcMain.on('nav', (e, quoi) => {
  const v = vues[actif]; if (!v || actif === 'comparateur') return;
  const w = v.webContents;
  if (quoi === 'retour' && w.navigationHistory.canGoBack()) w.navigationHistory.goBack();
  if (quoi === 'avant' && w.navigationHistory.canGoForward()) w.navigationHistory.goForward();
  if (quoi === 'recharger') w.reload();
  if (quoi === 'accueil') w.loadURL(M.SITES[actif].accueil);
});
ipcMain.on('chercher', (e, d) => { if (d && typeof d.q === 'string') demander(d.site, d.q.slice(0, 120), d.max, !!d.force); if (d && d.montrer) montrer(d.site); });
ipcMain.on('ouvrir', (e, url) => { const s = M.siteDeUrl(url); if (s) { vues[s].webContents.loadURL(url); montrer(s); } else if (/^https:\/\//.test(url)) shell.openExternal(url); });
// ---------- analyse des photos (bracelet cuir / métal / tissu) ----------
const TEXTES = JSON.parse(fs.readFileSync(path.join(__dirname, 'textemb.json'), 'utf8'));
let vwin = null, vpret = null, vEnCours = false;
const vFile = [], vAttente = new Map(), vDem = new Set();
function fenetreVision() {
  if (vwin && !vwin.isDestroyed()) return vpret;
  vwin = new BrowserWindow({ show: false, webPreferences: { partition: 'persist:vision', preload: path.join(__dirname, 'preload-vision.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false } });
  vpret = new Promise(r => ipcMain.once('vision:pret', e => { e.sender.send('vision:textes', TEXTES); r(); }));
  vwin.loadFile(path.join(__dirname, 'vision.html'));
  return vpret;
}
ipcMain.on('vision:progres', (e, p) => {
  if (p.status === 'progress' && /\.onnx$/.test(p.file)) majEtat('vision', `Téléchargement du modèle d'analyse des photos (une seule fois, 250 Mo en tout) : ${Math.round(p.progress)} %`, 'charge');
});
ipcMain.on('vision:resultat', (e, r) => { const f = r && vAttente.get(r.id); if (f) { vAttente.delete(r.id); f(r); } });
function demanderPhotos(liste) {
  for (const x of liste || []) {
    if (!x || typeof x.id !== 'string' || !/^https:\/\//.test(x.img || '')) continue;
    const it = store.items[x.id];
    if (!it || (it.photo && it.photo.cad) || vDem.has(x.id) || vFile.length >= 80) continue;
    vDem.add(x.id); vFile.push({ id: x.id, img: x.img });
  }
  pomperPhotos();
}
let tEnvoi = null;
async function pomperPhotos() {
  if (vEnCours || !vFile.length) return;
  vEnCours = true;
  const j = vFile.shift();
  try {
    await fenetreVision();
    const r = await net.fetch(j.img, { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error('photo ' + r.status);
    const buf = await r.arrayBuffer();
    const res = await new Promise(ok => { vAttente.set(j.id, ok); vwin.webContents.send('vision:image', { id: j.id, buf, type: r.headers.get('content-type') }); setTimeout(() => { if (vAttente.delete(j.id)) ok({ err: 'délai dépassé' }); }, 15 * 60e3); });
    if (res.s && store.items[j.id]) {
      const choix = (g, seuil) => { const tri = Object.entries(res.s[g] || {}).sort((a, b) => b[1] - a[1]); if (tri.length < 2) return ['?', 0]; const m = tri[0][1] - tri[1][1]; return [m >= seuil ? tri[0][0] : '?', +m.toFixed(4)]; };
      const [v, m] = choix('strap', 0.004), [dial, dm] = choix('dial', 0.003), [comp, cm] = choix('comp', 0.004);
      const cad = res.cad || { c: '?', sc: 0 };
      store.items[j.id].photo = { v, m, dial, dm, comp, cm, cad: cad.c, cs: cad.sc || 0 };
      sauver();
      clearTimeout(tEnvoi); tEnvoi = setTimeout(() => envoyer('store', store), 800);
      majEtat('vision', 'Photos analysées', 'ok');
    } else if (res.err) majEtat('vision', 'Analyse des photos impossible : ' + res.err, 'erreur');
  } catch (e) { majEtat('vision', 'Analyse des photos impossible : ' + String(e.message || e).slice(0, 120), 'erreur'); }
  vEnCours = false;
  setTimeout(pomperPhotos, 50);
}
ipcMain.on('photos', (e, l) => demanderPhotos(Array.isArray(l) ? l.slice(0, 200) : []));
ipcMain.on('fiche', (e, d) => { if (d && typeof d.url === 'string') demanderFiche(d.url, !!d.auto); });
ipcMain.handle('store', () => store);

// ---------- mises à jour automatiques (comme Salon) ----------
const DEPOT = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).montresMaj.depot; } catch (e) { return null; } })();
const majDir = () => path.join(app.getPath('userData'), 'maj');
const pretFile = () => path.join(majDir(), 'pret.json');
let maj = { state: 'idle' }, majJob = null;
const sha = buf => crypto.createHash('sha256').update(buf).digest('hex');
function setMaj(m) { maj = { ...m, at: Date.now() }; envoyer('maj', maj); }
async function ghGet(nom) {
  // La fiche de version passe d'abord par l'API (pas de cache de 5 min), le zip par raw.githubusercontent.com.
  const api = `https://api.github.com/repos/${DEPOT}/contents/maj/${nom}?ref=main`, raw = `https://raw.githubusercontent.com/${DEPOT}/main/maj/${nom}?t=${Date.now()}`;
  const urls = nom === 'manifest.json' ? [api, raw] : [raw, api];
  let err;
  for (const u of urls) {
    try {
      const r = await net.fetch(u, { headers: { Accept: u.includes('api.github') ? 'application/vnd.github.raw' : '*/*', 'User-Agent': 'Montres' }, cache: 'no-store' });
      if (r.ok) return r;
      err = new Error('GitHub ' + r.status); err.status = r.status;
    } catch (e) { err = e; }
  }
  throw err;
}
function verifierMaj() {
  if (majJob) return majJob;
  if (!DEPOT || !/^[\w.-]+\/[\w.-]+$/.test(DEPOT)) { setMaj({ state: 'off' }); return Promise.resolve(); }
  majJob = (async () => {
    const m = await (await ghGet('manifest.json')).json();
    const r = MAJ.readManifest(m, app.getVersion(), process.versions.electron);
    if (r.state !== 'available') return setMaj(r);
    const fichier = path.join(majDir(), `montres-app-${r.version}.zip`);
    if (!fs.existsSync(fichier) || sha(fs.readFileSync(fichier)) !== r.sha256) {
      setMaj({ state: 'telechargement', version: r.version });
      const buf = Buffer.from(await (await ghGet('montres-app.zip')).arrayBuffer());
      if (sha(buf) !== r.sha256) throw new Error('fichier abîmé pendant le téléchargement');
      fs.mkdirSync(majDir(), { recursive: true });
      for (const f of fs.readdirSync(majDir())) fs.rmSync(path.join(majDir(), f), { force: true, recursive: true });
      fs.writeFileSync(fichier, buf);
    }
    fs.writeFileSync(pretFile(), JSON.stringify({ version: r.version, sha256: r.sha256, file: fichier }));
    setMaj({ state: 'prete', version: r.version, notes: r.notes });
  })().catch(e => setMaj({ state: 'erreur', raison: e.status === 404 ? 'dépôt ou fichier de mise à jour introuvable' : String(e.message || e) }))
    .finally(() => { majJob = null; });
  return majJob;
}
// Lance outils\MettreAJour.ps1 par l'Explorateur Windows (sinon Windows l'arrête avec Montres), puis quitte.
function installerMaj(fichier) {
  const helper = path.join(path.dirname(process.execPath), 'outils', 'MettreAJour.ps1');
  if (process.platform !== 'win32' || !fs.existsSync(helper)) return false;
  const { spawn } = require('child_process');
  const sys = process.env.SystemRoot || 'C:\\Windows';
  const psPath = path.join(sys, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const ps = fs.existsSync(psPath) ? psPath : 'powershell.exe';
  const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', helper, '-Zip', fichier, '-AppDir', __dirname, '-Exe', process.execPath, '-WaitPid', String(process.pid)];
  try {
    const dir = app.getPath('temp'), vbs = path.join(dir, 'montres-mise-a-jour.vbs');
    const q = s => String(s).replace(/"/g, '""');
    const cmd = [ps, ...args].map(x => (/[\s"]/.test(x) ? `"${x}"` : x)).join(' ');
    fs.writeFileSync(vbs, '\ufeff' + `CreateObject("WScript.Shell").Run "${q(cmd)}", 0, False\r\n`, 'utf16le');
    const e = spawn(path.join(sys, 'explorer.exe'), [vbs], { detached: true, stdio: 'ignore' });
    e.on('error', () => {}); e.unref();
  } catch (err) {
    try { const p = spawn(ps, args, { detached: true, stdio: 'ignore', windowsHide: true }); p.unref(); } catch (e2) { return false; }
  }
  setTimeout(() => app.quit(), 1500);
  return true;
}
// Au lancement : une mise à jour téléchargée et vérifiée la fois précédente s'installe avant d'ouvrir la fenêtre.
function installerAuDemarrage() {
  try {
    const p = JSON.parse(fs.readFileSync(pretFile(), 'utf8'));
    if (!MAJ.newer(p.version, app.getVersion())) { fs.rmSync(majDir(), { recursive: true, force: true }); return false; }
    if (!fs.existsSync(p.file) || sha(fs.readFileSync(p.file)) !== p.sha256) return false;
    return installerMaj(p.file);
  } catch (e) { return false; }
}
ipcMain.on('maj:installer', () => { if (maj.state === 'prete') { try { const p = JSON.parse(fs.readFileSync(pretFile(), 'utf8')); if (!installerMaj(p.file)) setMaj({ ...maj, state: 'erreur', raison: 'installation possible seulement sous Windows' }); } catch (e) {} } });
ipcMain.on('maj:verifier', () => verifierMaj());
ipcMain.handle('maj', () => maj);
ipcMain.handle('version', () => app.getVersion());
ipcMain.handle('etat', () => etat);

app.whenReady().then(() => {
  if (installerAuDemarrage()) return;
  creer();
  setTimeout(verifierMaj, 5000);
  // Puis toutes les heures, et quand vous revenez sur Montres si la dernière vérification date de plus de 20 min.
  setInterval(verifierMaj, 3600e3);
  win.on('focus', () => { if (!maj.at || Date.now() - maj.at > 20 * 60e3) verifierMaj(); });
  if (process.env.MONTRES_TEST) require(process.env.MONTRES_TEST === 'maj' ? './test/pilote-maj' : './test/pilote')(app, () => ({ win, vues, store, lire, demander, montrer }));
});
app.on('window-all-closed', () => app.quit());
