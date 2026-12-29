// Règles partagées : adresses de recherche, lecture des paramètres, tri des annonces.
const SITES = {
  vinted: { nom: 'Vinted', hote: 'www.vinted.fr', accueil: 'https://www.vinted.fr/' },
  lbc: { nom: 'Leboncoin', hote: 'www.leboncoin.fr', accueil: 'https://www.leboncoin.fr/' }
};

function norm(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function urlRecherche(site, q, max) {
  const m = Math.max(10, Math.round(Number(max) || 200));
  if (site === 'vinted') {
    // Catégories Montres de Vinted : 97 (homme) et 22 (femme)
    return 'https://www.vinted.fr/catalog?' + new URLSearchParams([['search_text', q], ['catalog[]', '97'], ['catalog[]', '22'], ['price_to', String(m)], ['currency', 'EUR'], ['order', 'newest_first']]);
  }
  if (site === 'lbc') {
    return 'https://www.leboncoin.fr/recherche?' + new URLSearchParams({ text: q, price: 'min-' + m, sort: 'time', order: 'desc' });
  }
  throw new Error('site inconnu');
}

// Retrouve la recherche affichée à partir de l'adresse de la page (aussi quand vous naviguez vous-même).
function rechercheDeUrl(url) {
  try {
    const u = new URL(url);
    if (u.hostname.endsWith('vinted.fr') && u.pathname.startsWith('/catalog')) return { site: 'vinted', q: norm(u.searchParams.get('search_text')) };
    if (u.hostname.endsWith('leboncoin.fr') && u.pathname.startsWith('/recherche')) return { site: 'lbc', q: norm(u.searchParams.get('text')) };
  } catch (e) {}
  return null;
}

function siteDeUrl(url) {
  try {
    const h = new URL(url).hostname;
    if (h === 'vinted.fr' || h.endsWith('.vinted.fr')) return 'vinted';
    if (h === 'leboncoin.fr' || h.endsWith('.leboncoin.fr')) return 'lbc';
  } catch (e) {}
  return null;
}

const MONTRE = ['montre', 'watch', 'automatique', 'automatic', 'mecanique', 'mechanical', 'remontage', 'chronographe', 'chronograph', 'self-winding', 'selfwinding', 'hand wound'];
const MARQUES = ['orient', 'seiko', 'timex', 'seagull', 'vostok', 'tissot', 'hamilton', 'citizen', 'bulova', 'yema', 'certina', 'mido', 'raketa', 'poljot', 'slava', 'pobeda', 'sturmanskie', 'zodiac', 'dugena', 'herbelin', 'edox', 'oris', 'junghans', 'sekonda', 'longines', 'omega', 'charlie paris', 'bambino', 'sistem51'];
const EXCLU = ['batterie', 'outil', 'horlogerie', ' lot ', 'croquette', 'distributeur', 'fontaine', 'veste', 'parka', 'manteau', 'jacket', 'maillot', 'pull', 'sweat', 't-shirt', 'chaussure', 'sac ', 'remontoir', 'watch winder', 'ecrin', 'boite de montre', 'presentoir', 'lot de', 'cadran seul', 'dial only', 'mouvement seul', 'movement only', 'bracelet pour', 'strap for', 'pieces detachees', 'aiguilles', 'couronne seule', 'quartz', 'quarzo', 'quarz ', 'solaire', 'solar', 'eco-drive', 'eco drive', 'connectee', 'smartwatch', 'montre connect', 'carree', 'square', 'rectang', 'tank ', 'tonneau',
  'pour pieces', 'for parts', 'hors service', 'ne fonctionne pas', 'ne marche pas', 'en panne', 'bracelet seul', 'bracelet uniquement', 'boite seule', 'boite vide', 'replique', 'replica', 'copie', 'pile '];

// Annonce étrangère : Vinted mêle aux résultats français des annonces d'autres pays sans dire d'où elles viennent.
// On les reconnaît à leur langue (titre, puis description quand la fiche a été lue). Leboncoin n'a que des annonces françaises.
const LANGUES = {
  it: ['orologio', 'uomo', 'donna', 'automatico', 'cinturino', 'pelle', 'acciaio', 'quadrante', 'carica', 'nuovo', 'usato', 'con ', ' di ', ' della ', ' e '],
  es: ['reloj', 'hombre', 'mujer', 'correa', 'cuero', 'acero', 'esfera', 'nuevo', 'usado', ' con ', ' del ', ' y '],
  de: ['armbanduhr', 'herren', 'damen', 'uhr ', 'automatik', 'lederarmband', 'leder', 'edelstahl', 'zifferblatt', 'neu ', 'gebraucht', ' mit ', ' und ', ' der ', ' die '],
  nl: ['horloge', 'heren', 'dames', 'leren', 'band ', ' met ', ' en ', ' van ', 'nieuw'],
  pt: ['relogio', 'homem', 'mulher', 'pulseira', 'couro', ' com ', ' em ', 'novo'],
  pl: ['zegarek', 'meski', 'damski', 'skorzany', ' z '],
  cs: ['hodinky', 'panske', 'damske', 'kozeny'],
  lt: ['laikrodis', 'vyriskas'],
  hu: ['ora ', 'ferfi', 'karora'],
  ro: ['ceas', 'barbati'],
  en: ['mens ', "men's", 'womens', 'leather strap', 'stainless steel', 'brand new', ' with ', ' and ', ' for '],
};
const FR = ['montre', 'homme', 'femme', 'cuir', 'acier', 'cadran', 'neuve', 'neuf', 'bon etat', 'tres bon', ' avec ', ' pour ', ' et ', ' de ', ' en ', ' le ', ' la ', ' les ', ' du ', 'vendu', 'fonctionne'];
function compte(t, mots) { let n = 0; for (const m of mots) if (t.includes(m)) n++; return n; }
function etranger(item) {
  if (!item || item.site === 'lbc') return false;
  const titre = ' ' + norm(item.t) + ' ', desc = ' ' + norm(item.desc || '').slice(0, 600) + ' ';
  const fr = compte(titre, FR) * 2 + compte(desc, FR);
  let autre = 0;
  for (const mots of Object.values(LANGUES)) autre = Math.max(autre, compte(titre, mots) * 2 + compte(desc, mots));
  // Un mot étranger fort dans le titre (orologio, reloj, uhr…) suffit si rien n'y est français.
  return autre >= 2 && autre > fr;
}

// q : recherche d'origine ; catMontres : la page était limitée à la catégorie Montres du site.
function garder(item, max, q, catMontres) {
  if (!item || !item.id || !item.t || !(item.p > 0)) return false;
  if (max && item.p > max) return false;
  const t = norm(item.t) + ' ';
  if (/^(cadran|dial|mouvement|movement|bracelet|strap|boitier|case|lot) /.test(t)) return false;
  const motQ = norm(q).split(' ')[0];
  // Hors catégorie Montres, le titre doit dire que c'est une montre (« Hamilton » seul peut être une poussette ou un disque).
  // Une montre se reconnaît à son titre (« montre », « automatique »…) ou, sur Vinted, à sa taille en millimètres (« 43–46 mm »).
  // « Hamilton » seul peut être une poussette, un livre ou un disque.
  const tailleMm = /\bmm\b/i.test(item.taille || '');
  if (!MONTRE.some(m => t.includes(m)) && !tailleMm) return false;
  if (etranger(item)) return false;
  return !EXCLU.some(m => t.includes(m));
}

// Fusionne une lecture dans la mémoire : première vue, ancien prix, dernière vue.
function fusionner(store, site, q, items, quand) {
  store.queries = store.queries || {};
  store.items = store.items || {};
  const rq = store.queries[q] || (store.queries[q] = { ids: [], lu: {}, premier: {} });
  const premiereLecture = !rq.premier[site];
  if (premiereLecture) rq.premier[site] = quand;
  let nouveaux = 0, baisses = 0;
  for (const it of items) {
    const old = store.items[it.id];
    if (!old) {
      store.items[it.id] = { ...it, site, first: quand, last: quand, prev: null, n: !premiereLecture };
      nouveaux += premiereLecture ? 0 : 1;
    } else {
      const prev = it.p < old.p ? old.p : old.prev;
      if (it.p < old.p) baisses++;
      store.items[it.id] = { ...old, ...it, site, last: quand, prev, n: old.n && (Date.parse(quand) - Date.parse(old.first) < 3 * 864e5) };
    }
    if (!rq.ids.includes(it.id)) rq.ids.push(it.id);
  }
  rq.lu[site] = quand;
  return { nouveaux, baisses };
}

// Identifiant de l'annonce si l'adresse est la page d'une annonce (sinon null).
function ficheDeUrl(url) {
  const s = siteDeUrl(url);
  if (!s) return null;
  let p = '';
  try { p = new URL(url).pathname; } catch (e) { return null; }
  const m = s === 'vinted' ? p.match(/\/items\/(\d+)/) : (p.match(/\/ad\/[^/]+\/(\d{6,})/) || p.match(/\/(\d{8,})(?:\.htm)?$/));
  return m ? s + '-' + m[1] : null;
}

module.exports = { etranger, SITES, norm, urlRecherche, rechercheDeUrl, siteDeUrl, ficheDeUrl, garder, fusionner, EXCLU };
