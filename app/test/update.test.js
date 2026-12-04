const test = require('node:test'), assert = require('node:assert');
const { newer, readManifest } = require('../update');
test('comparaison de versions', () => {
  assert.ok(newer('1.0.10', '1.0.9')); assert.ok(!newer('1.0.2', '1.0.2')); assert.ok(newer('v2.0.0', '1.9.9'));
});
test('fiche de version', () => {
  const s = 'a'.repeat(64);
  assert.equal(readManifest({ version: '1.0.3', electron: '45.6.1', sha256: s }, '1.0.2', '45.6.1').state, 'available');
  assert.equal(readManifest({ version: '1.0.2', electron: '45.6.1', sha256: s }, '1.0.2', '45.6.1').state, 'uptodate');
  assert.equal(readManifest({ version: '1.0.3', electron: '46.0.0', sha256: s }, '1.0.2', '45.6.1').state, 'full');
  assert.equal(readManifest({ version: '1.0.3', electron: '45.6.1' }, '1.0.2', '45.6.1').state, 'error');
});
