const test = require('node:test'), assert = require('node:assert');
const M = require('../marches');
test('adresse de recherche et lecture inverse', () => {
  const u = M.urlRecherche('vinted', 'Orient Bambino', 200);
  assert.deepEqual(M.rechercheDeUrl(u), { site: 'vinted', q: 'orient bambino' });
  assert.deepEqual(M.rechercheDeUrl(M.urlRecherche('lbc', 'Charlie Paris automatique', 200)), { site: 'lbc', q: 'charlie paris automatique' });
});
test('annonces écartées', () => {
  assert.ok(M.garder({ id: 'a', t: 'Orient Bambino automatique', p: 120 }, 200));
  assert.ok(!M.garder({ id: 'b', t: 'Montre quartz', p: 20 }, 200));
  assert.ok(!M.garder({ id: 'c', t: 'Orient HS pour pièces', p: 20 }, 200));
  assert.ok(!M.garder({ id: 'd', t: 'Orient Bambino', p: 260 }, 200));
});
test('nouveautés et baisses', () => {
  const s = {};
  M.fusionner(s, 'vinted', 'q', [{ id: 'x', t: 't', p: 100 }], '2026-12-01T10:00:00Z');
  const r = M.fusionner(s, 'vinted', 'q', [{ id: 'x', t: 't', p: 90 }, { id: 'y', t: 't', p: 50 }], '2026-12-02T10:00:00Z');
  assert.equal(r.nouveaux, 1); assert.equal(r.baisses, 1); assert.equal(s.items.x.prev, 100); assert.ok(s.items.y.n);
});
test('objets qui ne sont pas des montres', () => {
  assert.ok(!M.garder({ id: 'p', t: 'poussette Hamilton by Yoop R1', p: 90 }, 200, 'hamilton automatique', false));
  assert.ok(!M.garder({ id: 'v', t: 'Carhartt WIP Parka noire', p: 120 }, 200, 'hamilton automatique', true));
  assert.ok(!M.garder({ id: 'r', t: 'Remontoir de montres automatique Klarstein', p: 150 }, 200, '', true));
  assert.ok(!M.garder({ id: 'c', t: 'Cadran Vintage Hamilton Selfwinding', p: 20 }, 200, '', true));
  assert.ok(M.garder({ id: 'h', t: 'Hamilton · montre Helveco automatique', p: 150 }, 200, 'hamilton automatique', false));
  assert.ok(M.garder({ id: 'o', t: 'Orient Bambino', p: 120, taille: '40–42 mm' }, 200, 'orient bambino', true));
  assert.ok(!M.garder({ id: 'o2', t: 'Orient Bambino', p: 120 }, 200, 'orient bambino', true));
  assert.ok(!M.garder({ id: 'p2', t: 'poussette Hamilton by Yoop R1', p: 90 }, 200, 'hamilton automatique', true));
});
test('annonces enregistrées par une ancienne version (titre réduit à la marque, livres)', () => {
  assert.ok(!M.garder({ id: 'a', t: 'Hamilton', p: 150 }, 1e6, 'hamilton automatique', undefined === true));
  assert.ok(!M.garder({ id: 'b', t: 'Livre Le Cadavre Rieur - Anita Blake T2 | Laurell K. Hamilton', p: 1 }, 1e6, 'hamilton automatique', false));
});
