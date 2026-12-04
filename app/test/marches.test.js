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
