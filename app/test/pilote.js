// Test de bout en bout (MONTRES_TEST=1) : fausses pages Vinted et Leboncoin servies localement.
const { session, protocol } = require('electron');
const fs = require('fs'), path = require('path');
const OUT = process.env.MONTRES_TEST_OUT || '/tmp';
const JPG = fs.readFileSync(path.join(__dirname, '..', 'site', 'img', 'orient-tac00009n0-1.jpg'));
function vinted(q) {
  if (process.env.MONTRES_VINTED_HTML && !/orient/i.test(q || '')) return fs.readFileSync(process.env.MONTRES_VINTED_HTML, 'utf8');
  if (!/orient/i.test(q || '')) { const b = (q || '').split(' ')[0]; const cap = b[0].toUpperCase() + b.slice(1);
    return `<!doctype html><html><body>` + [1, 2, 3].map(i => `<div data-testid="grid-item"><img src="https://images1.vinted.net/t/${b}${i}.jpg"><a href="/items/${b.length * 1000 + i}-x" title="Montre ${cap} automatique cadran ${i === 1 ? 'vert' : 'noir'}, marque: ${cap}, état: Très bon état, ${60 + i * 40},00 €"></a></div>`).join('') + '</body></html>'; }
  const items = [
    [101, 'Montre Orient Bambino automatique crème', 'Orient', 'Très bon état', '120,00'],
    [102, 'Orient Bambino V2 bleu', 'Orient', 'Bon état', '95,00'],
    [103, 'Montre Orient quartz dame', 'Orient', 'Neuf', '40,00'],
    [104, 'Orient Bambino 40mm', 'Orient', 'Satisfaisant', '260,00']
  ];
  return `<!doctype html><html><head><title>${q} | Vinted</title></head><body><div class="feed-grid">` + items.map(([id, t, m, e, p]) =>
    `<div class="feed-grid__item" data-testid="grid-item"><div class="new-item-box__container"><img src="https://images1.vinted.net/t/${id}.jpg"><a class="new-item-box__overlay" href="/items/${id}-montre?referrer=catalog" title="${t}, marque: ${m}, état: ${e}, ${p} €, ${p} € inclut la Protection acheteurs"></a><p data-testid="product-item-id-${id}--price-text">${p} €</p></div></div>`).join('') + '</div></body></html>';
}
function ficheVinted(id) {
  return `<!doctype html><html><body><div data-testid="item-page-summary-plugin"><h1>Montre test ${id} automatique cadran bleu</h1></div>` +
    [1, 2, 3, 1, 2, 3].map(i => `<img data-testid="item-photo-${i}--img" src="https://images1.vinted.net/t/fiche${id}-${i}.webp">`).join('') +
    `<div class="details-list__item"><div class="details-list__item-value">Marque</div><div class="details-list__item-value">Testmarque<button>Menu relatif à la marque</button></div></div>` +
    `<div itemprop="size">39–42 mm</div><div itemprop="status">Très bon état</div><div itemprop="material">Cuir</div>` +
    `<div itemprop="description">Belle montre automatique 40 mm, bracelet cuir neuf.\nEnvoi soigné.</div></body></html>`;
}
function lbc() {
  const ads = [
    { list_id: 2900000001, subject: 'Montre Orient Bambino automatique', price: [110], url: 'https://www.leboncoin.fr/ad/montres_bijoux/2900000001', images: { urls: ['https://img.leboncoin.fr/a.jpg'] }, attributes: [{ key: 'condition', value_label: 'Très bon état' }] },
    { list_id: 2900000002, subject: 'Orient bambino HS pour pieces', price: [30], url: 'https://www.leboncoin.fr/ad/montres_bijoux/2900000002', images: { urls: [] } }
  ];
  return `<!doctype html><html><head><title>Leboncoin</title></head><body><div>Annonces</div><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { searchData: { ads } } } })}</script></body></html>`;
}
module.exports = (app, get) => {
  const s = session.fromPartition('persist:marches');
  s.protocol.handle('https', req => {
    const u = new URL(req.url);
    if (/\.(jpg|png|webp)$/.test(u.pathname)) return new Response(JPG, { headers: { 'content-type': 'image/jpeg' } });
    if (u.hostname.endsWith('vinted.fr')) return new Response(u.pathname.startsWith('/catalog') ? vinted(u.searchParams.get('search_text')) : ficheVinted((u.pathname.match(/\/items\/(\d+)/) || [])[1]), { headers: { 'content-type': 'text/html; charset=utf-8' } });
    if (u.hostname.endsWith('leboncoin.fr')) return new Response(u.pathname.startsWith('/recherche') ? lbc() : '<h1>Annonce LBC</h1>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
    return new Response('', { status: 404 });
  });
  const snap = async (wc, nom) => { const im = await wc.capturePage(); fs.writeFileSync(path.join(OUT, nom), im.toPNG()); };
  const log = (...a) => console.log('[test]', ...a);
  const errs = [];
  setTimeout(async () => {
    const { win, vues, store } = get();
    vues.comparateur.webContents.on('console-message', e => { if (e.level === 'error') errs.push(e.message); });
    const cw = vues.comparateur.webContents;
    await new Promise(r => setTimeout(r, 2500));
    await cw.executeJavaScript("localStorage.setItem('mw-disc','10');location.reload()");
    await new Promise(r => setTimeout(r, 3000));
    log('accueil, goûts :', (await cw.executeJavaScript("(document.querySelector('.taste')||{}).innerText||'aucun'")).replace(/\n+/g,' '));
    log('accueil, 6 premières :', (await cw.executeJavaScript("[...document.querySelectorAll('#grid .card')].slice(0,6).map(c=>c.querySelector('h3').textContent+' ['+(c.dataset.why||'')+']').join(' | ')")));
    await cw.executeJavaScript("location.hash='m-orient-tac00009n0'");
    await new Promise(r => setTimeout(r, 14000));
    const st = get().store;
    log('requêtes', Object.keys(st.queries), 'annonces', Object.keys(st.items));
    const ann = await cw.executeJavaScript("(document.getElementById('ann')||{}).innerText||'absent'");
    log('bloc annonces :', ann.replace(/\n+/g, ' | ').slice(0, 500));
    await cw.executeJavaScript("document.getElementById('ann').scrollIntoView()");
    await new Promise(r => setTimeout(r, 800));
    await snap(win.webContents.isDestroyed() ? cw : cw, 'app-fiche.png');
    // Recherche d'une marque absente du catalogue
    await cw.executeJavaScript("location.hash='';");
    await new Promise(r => setTimeout(r, 800));
    await cw.executeJavaScript("{const q=document.getElementById('q');q.value='Charlie Paris';q.dispatchEvent(new Event('input',{bubbles:true}));}");
    await new Promise(r => setTimeout(r, 22000));
    log('grille marque :', (await cw.executeJavaScript("document.getElementById('grid').innerText")).replace(/\n+/g, ' | ').slice(0, 400));
    await cw.executeJavaScript("document.getElementById('grid').scrollIntoView()");
    await snap(cw, 'app-marque.png');
    await cw.executeJavaScript("{const q=document.getElementById('q');q.value='';q.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-refresh]').click()}");
    await new Promise(r => setTimeout(r, 30000));
    log('découvertes :', (await cw.executeJavaScript("document.getElementById('disc').innerText")).replace(/\n+/g, ' | ').slice(0, 400));
    await cw.executeJavaScript("document.getElementById('disc').scrollIntoView()");
    await snap(cw, 'app-decouvertes.png');
    await new Promise(r => setTimeout(r, 45000));
    log('après vérification des bracelets :', (await cw.executeJavaScript("document.getElementById('disc').innerText")).replace(/\n+/g, ' | ').slice(0, 400));
    log('5 premières cartes :', await cw.executeJavaScript("[...document.querySelectorAll('#grid .card')].slice(0,5).map(c=>c.dataset.open).join(', ')"));
    await cw.executeJavaScript("scrollTo(0,0)"); await snap(cw, 'app-actualiser.png');
    log('filtre cuir, pastilles des cartes :', await cw.executeJavaScript("[...document.querySelectorAll('#grid .card')].map(c=>(c.dataset.open.startsWith('x-')?'annonce ':'')+[...c.querySelectorAll('.chips .chip')].map(x=>x.textContent).join('/')).filter(s=>!/(^|\\/)cuir($|\\/)/.test(s)).join(' | ')||'toutes cuir'"));
    log('filtre cuir, annonces :', await cw.executeJavaScript("[...document.querySelectorAll('#grid .card')].filter(c=>c.dataset.open.startsWith('x-')).length"));
    await cw.executeJavaScript("document.querySelector('[data-strap=\"tous\"]').click()");
    await new Promise(r => setTimeout(r, 800));
    log('cartes annonces :', await cw.executeJavaScript("[...document.querySelectorAll('#grid .card')].filter(c=>c.dataset.open.startsWith('x-')).length+' sur '+document.querySelectorAll('#grid .card').length"));
    log('cartes :', (await cw.executeJavaScript("[...document.querySelectorAll('#grid .card')].filter(c=>c.dataset.open.startsWith('x-vinted')).slice(0,4).map(c=>c.innerText.replace(/\\n+/g,' / ')).join(' || ')")).slice(0, 700));
    await cw.executeJavaScript("document.getElementById('grid').scrollIntoView()");
    await new Promise(r => setTimeout(r, 1500));
    await snap(cw, 'app-grille.png');
    const xid = await cw.executeJavaScript("([...document.querySelectorAll('#grid .card')].find(c=>c.dataset.open.startsWith('x-vinted'))||{dataset:{}}).dataset.open||''");
    log('ouverture fiche', xid);
    await cw.executeJavaScript(`location.hash='m-${xid}'`);
    await new Promise(r => setTimeout(r, 1500));
    log('fiche avant lecture :', (await cw.executeJavaScript("document.querySelector('.det').innerText")).replace(/\n+/g, ' | ').slice(0, 500));
    await new Promise(r => setTimeout(r, 16000));
    log('fiche après lecture :', (await cw.executeJavaScript("document.querySelector('.det').innerText")).replace(/\n+/g, ' | ').slice(0, 900));
    log('photos fiche :', await cw.executeJavaScript("document.querySelectorAll('#strip img').length"));
    await snap(cw, 'app-fiche-annonce.png');
    await cw.executeJavaScript("document.querySelector('.sim').scrollIntoView()");await new Promise(r => setTimeout(r, 800));
    await snap(cw, 'app-fiche-annonce-sim.png');
    for (let k = 0; k < 40; k++) { await new Promise(r => setTimeout(r, 5000)); const it = Object.values(get().store.items); if (it.filter(x => x.photo).length >= 12) break; }
    const its = Object.values(get().store.items).filter(x => x.photo);
    log('photos analysées :', its.length, its.map(x => x.photo.v + '/cadran ' + x.photo.cad + ' (' + x.photo.cs + ')/' + x.photo.comp + ' ' + x.t.slice(0, 40)).join(' || ').slice(0, 2500));
    await cw.executeJavaScript("location.hash=''");await new Promise(r => setTimeout(r, 1200));await cw.executeJavaScript("document.querySelector('[data-strap=cuir]').click()");
    await new Promise(r => setTimeout(r, 1500));
    log('cuir après photos :', await cw.executeJavaScript("document.getElementById('disc').innerText+' || '+[...document.querySelectorAll('#grid .card')].filter(c=>c.dataset.open.startsWith('x-')).map(c=>c.querySelector('h3').textContent).join(' | ')"));
    await cw.executeJavaScript("scrollTo(0,0)"); await new Promise(r => setTimeout(r, 1500)); await snap(cw, 'app-photos.png');
    await cw.executeJavaScript("document.querySelector('[data-dial=blanc]').click()"); await new Promise(r => setTimeout(r, 1500));
    log('filtre cadran blanc :', await cw.executeJavaScript("document.getElementById('disc').innerText+' || '+[...document.querySelectorAll('#grid .card')].filter(c=>c.dataset.open.startsWith('x-')).map(c=>c.querySelector('h3').textContent).join(' ; ')"));
    await cw.executeJavaScript("document.querySelector('[data-dial=tous]').click()");
    get().montrer('vinted'); await new Promise(r => setTimeout(r, 800));
    const shot = await win.webContents.capturePage(); fs.writeFileSync(path.join(OUT, 'app-barre.png'), shot.toPNG());
    log('erreurs', errs);
    app.quit();
  }, 500);
};
