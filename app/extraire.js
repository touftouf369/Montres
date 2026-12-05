// Lecture des annonces affichées dans l'onglet Vinted ou Leboncoin.
// Cette fonction est exécutée DANS la page (monde isolé) : elle ne lit que ce que la page affiche déjà.
// Elle ne doit utiliser que le DOM (pas de require, pas de variables extérieures).
function extraire() {
  const host = location.hostname;
  const site = /vinted\./.test(host) ? 'vinted' : /leboncoin\./.test(host) ? 'lbc' : null;
  const out = { site, url: location.href, items: [], etat: 'ok' };
  if (!site) return out;

  const txt = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const prix = s => {
    const m = String(s || '').replace(/ | /g, ' ').match(/(\d{1,3}(?: \d{3})+|\d+)(?:[.,](\d{1,2}))?\s*€/);
    return m ? parseFloat(m[1].replace(/[ .]/g, '') + '.' + (m[2] || '0')) : null;
  };
  const abs = u => { try { return new URL(u, location.href).href; } catch (e) { return ''; } };
  const imgDe = el => {
    const im = el && el.querySelector('img');
    if (!im) return '';
    const s = im.currentSrc || im.src || im.getAttribute('data-src') || '';
    if (s && !s.startsWith('data:')) return abs(s);
    const ss = im.getAttribute('srcset') || '';
    return ss ? abs(ss.split(',')[0].trim().split(' ')[0]) : '';
  };

  // Vérification anti-robot ou page de blocage : on le signale, on ne la contourne pas.
  const corps = txt(document.body && document.body.innerText).slice(0, 2000).toLowerCase();
  if (document.querySelector('iframe[src*="captcha"], iframe[src*="datadome"], #challenge-form, [id*="captcha"]') ||
      /captcha|vérifiez que vous êtes|verify you are human|accès temporairement restreint|access denied/.test(corps)) {
    out.etat = 'verification';
    return out;
  }

  // Page d'une annonce (ouverte depuis une fiche) : photos, description et détails.
  const pid = site === 'vinted' ? (location.pathname.match(/\/items\/(\d+)/) || [])[1]
    : (location.pathname.match(/\/ad\/[^/]+\/(\d{6,})/) || location.pathname.match(/\/(\d{8,})(?:\.htm)?$/) || [])[1];
  if (pid) {
    const f = { id: site + '-' + pid, imgs: [], desc: '', attrs: {} };
    const ajImg = s => { if (s && /^https:\/\//.test(s) && !f.imgs.includes(s) && f.imgs.length < 12) f.imgs.push(s); };
    if (site === 'vinted') {
      document.querySelectorAll('img[data-testid^="item-photo-"]').forEach(im => ajImg(im.currentSrc || im.src));
      const d = document.querySelector('[itemprop="description"]');
      f.desc = d ? String(d.innerText || d.textContent || '').trim().slice(0, 3000) : '';
      for (const [k, sel] of [['taille', 'size'], ['etat', 'status'], ['matiere', 'material'], ['couleur', 'color']]) {
        const e = document.querySelector('[itemprop="' + sel + '"]');
        if (e) f.attrs[k] = txt(e.textContent);
      }
      document.querySelectorAll('.details-list__item').forEach(li => {
        const v = li.querySelectorAll('.details-list__item-value');
        if (v.length > 1 && /^marque$/i.test(txt(v[0].textContent))) f.attrs.marque = txt(v[1].textContent).replace(/Menu relatif.*$/i, '').trim();
      });
      const h = document.querySelector('[data-testid="item-page-summary-plugin"] h1, h1');
      if (h) f.t = txt(h.textContent).slice(0, 140);
      const pr = document.querySelector('[data-testid="item-price"]');
      if (pr) f.p = prix(pr.textContent);
    } else {
      try {
        const nd = document.getElementById('__NEXT_DATA__');
        const pile = nd ? [JSON.parse(nd.textContent)] : [];
        let n = 0;
        while (pile.length && n++ < 200000) {
          const o = pile.pop();
          if (!o || typeof o !== 'object') continue;
          if (Array.isArray(o)) { for (const x of o) pile.push(x); continue; }
          if (String(o.list_id) === pid && (o.body || o.images)) {
            (((o.images || {}).urls_large) || ((o.images || {}).urls) || []).forEach(ajImg);
            f.desc = String(o.body || '').trim().slice(0, 3000);
            if (o.subject) f.t = txt(o.subject).slice(0, 140);
            for (const a of o.attributes || []) {
              const k = String(a.key || ''), v = txt(a.value_label || a.value);
              if (/condition|etat/.test(k)) f.attrs.etat = v; else if (/brand|marque/.test(k)) f.attrs.marque = v;
            }
            break;
          }
          for (const k in o) pile.push(o[k]);
        }
      } catch (e) {}
      if (!f.imgs.length) document.querySelectorAll('img[src*="leboncoin"], img[src*="leboncoin.fr"]').forEach(im => ajImg(im.currentSrc || im.src));
    }
    out.fiche = f;
    return out;
  }

  const vus = new Set();
  const ajouter = it => {
    if (!it || !it.id || vus.has(it.id) || !it.t || !(it.p > 0) || !/^https:\/\//.test(it.u || '')) return;
    vus.add(it.id);
    out.items.push(it);
  };

  if (site === 'lbc') {
    // 1. Données intégrées à la page par Leboncoin (__NEXT_DATA__)
    try {
      const nd = document.getElementById('__NEXT_DATA__');
      if (nd) {
        const pile = [JSON.parse(nd.textContent)];
        let n = 0;
        while (pile.length && n++ < 200000) {
          const o = pile.pop();
          if (!o || typeof o !== 'object') continue;
          if (Array.isArray(o)) { for (const x of o) pile.push(x); continue; }
          if (o.list_id && o.subject && (o.price || o.price_cents)) {
            const p = Array.isArray(o.price) ? o.price[0] : (o.price_cents ? o.price_cents / 100 : o.price);
            const im = o.images || {};
            const etat = (o.attributes || []).find(a => /condition|etat/.test(a.key || ''));
            ajouter({ id: 'lbc-' + o.list_id, t: txt(o.subject).slice(0, 140), p: Number(p), ship: null,
              c: etat ? txt(etat.value_label || etat.value) : '',
              img: (im.urls_large || im.urls || [])[0] || im.thumb_url || im.small_url || '',
              u: o.url ? abs(o.url) : 'https://www.leboncoin.fr/ad/montres_bijoux/' + o.list_id, src: 'Leboncoin' });
            continue;
          }
          for (const k in o) pile.push(o[k]);
        }
      }
    } catch (e) {}
    // 2. Cartes visibles (si les données intégrées manquent)
    if (!out.items.length) {
      document.querySelectorAll('a[href*="/ad/"]').forEach(a => {
        const m = a.getAttribute('href').match(/\/(\d{6,})(?:\.htm)?/);
        if (!m) return;
        const carte = a.closest('article, li, [data-qa-id="aditem_container"]') || a;
        const titre = txt((carte.querySelector('[data-qa-id="aditem_title"], h2, h3, p[title]') || {}).textContent || a.title || a.getAttribute('aria-label'));
        ajouter({ id: 'lbc-' + m[1], t: titre.slice(0, 140), p: prix((carte.querySelector('[data-qa-id="aditem_price"], [data-test-id="price"]') || carte).textContent),
          ship: null, c: '', img: imgDe(carte), u: abs(a.getAttribute('href')), src: 'Leboncoin' });
      });
    }
  }

  if (site === 'vinted') {
    // Carte Vinted : <div data-testid="product-item-id-123"> … <img alt="Titre, marque: X, état: Y, taille: Z, 80.00 €, 84.70 €">
    // … <a data-testid="product-item-id-123--overlay-link"><div title="(même texte)"></a>
    document.querySelectorAll('a[href*="/items/"]').forEach(a => {
      const m = a.getAttribute('href').match(/\/items\/(\d+)/);
      if (!m) return;
      const carte = a.closest('[data-testid^="product-item-id-"]:not([data-testid*="--"])') || a.closest('[data-testid="grid-item"]') || a.parentElement || a;
      const titreEl = a.querySelector('[title]') || a;
      const imgEl = carte.querySelector('img[alt]');
      const info = txt(titreEl.getAttribute('title') || a.getAttribute('title') || (imgEl && imgEl.getAttribute('alt')) || a.textContent);
      const morceaux = info.split(/, (?=(?:marque|brand|état|condition|taille|size)\s*:)/i);
      let titre = morceaux[0] || '';
      const champ = n => ((info.match(new RegExp('(?:' + n + ')\\s*:\\s*([^,]+)', 'i')) || [])[1] || '').trim();
      const marque = champ('marque|brand'), etat = champ('état|condition'), taille = champ('taille|size');
      if (!titre || /€/.test(titre)) return;
      if (marque && !titre.toLowerCase().includes(marque.toLowerCase())) titre = marque + ' · ' + titre;
      // Prix de l'annonce : le premier montant après les champs (le second inclut les frais Vinted)
      const montants = info.slice(morceaux[0].length).match(/\d+(?:[.,]\d{1,2})?\s*€/g) || [];
      const p = montants.length ? prix(montants[0]) : prix((carte.querySelector('[data-testid$="--price-text"]') || carte).textContent);
      ajouter({ id: 'vinted-' + m[1], t: titre.slice(0, 140), p, ship: null, c: etat, img: imgDe(carte),
        u: abs(a.getAttribute('href')).split('?')[0], src: 'Vinted', taille, marque });
    });
  }
  return out;
}

if (typeof module !== 'undefined') module.exports = { extraire };
