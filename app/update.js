// Mises à jour de Montres depuis le dossier « maj » du dépôt GitHub (comme Salon) :
// maj/manifest.json { version, electron, sha256, notes } + maj/montres-app.zip (le dossier resources\app).
// Si la version d'Electron change, il faut retélécharger Montres en entier.
function newer(a, b) {
  const p = v => String(v || '').replace(/^v/i, '').split(/[.+-]/).slice(0, 3).map(x => parseInt(x, 10) || 0);
  const x = p(a), y = p(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
const sameElectron = (a, b) => String(a || '').split('+')[0].split('.')[0] === String(b || '').split('+')[0].split('.')[0];
function readManifest(m, current, electron) {
  if (!m || typeof m !== 'object' || !m.version) return { state: 'error', reason: 'fiche de version illisible' };
  const version = String(m.version).replace(/^v/i, '');
  const info = { version, notes: String(m.notes || '').slice(0, 600) };
  if (!newer(version, current)) return { state: 'uptodate', ...info };
  if (!/^[a-f0-9]{64}$/.test(String(m.sha256 || ''))) return { state: 'error', reason: 'empreinte manquante', ...info };
  if (!sameElectron(m.electron, electron)) return { state: 'full', ...info };
  return { state: 'available', ...info, sha256: m.sha256 };
}
module.exports = { newer, sameElectron, readManifest };
