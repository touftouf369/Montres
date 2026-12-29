"""Fabrique maj/montres-app.zip (le dossier resources\\app) et maj/manifest.json.
Usage : python scripts/build_update.py <dossier de sortie> "notes en français"
"""
import hashlib, json, os, sys, zipfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FICHIERS = ['main.js', 'marches.js', 'extraire.js', 'update.js', 'preload-app.js', 'preload-shell.js', 'shell.html', 'icone.ico', 'vision.html', 'vision.js', 'cadran.js', 'preload-vision.js', 'textemb.json', 'vendor/transformers.min.js', 'vendor/transformers-LICENSE']
ELECTRON = '45.6.1'
out = sys.argv[1]; notes = sys.argv[2] if len(sys.argv) > 2 else ''
os.makedirs(out, exist_ok=True)
pkg = json.load(open(os.path.join(ROOT, 'package.json'), encoding='utf-8'))
pkg.pop('scripts', None); pkg.pop('devDependencies', None)
z = os.path.join(out, 'montres-app.zip')
with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as f:
    for n in FICHIERS: f.write(os.path.join(ROOT, n), n)
    f.writestr('package.json', json.dumps(pkg, ensure_ascii=False, indent=2))
    for base, _, files in os.walk(os.path.join(ROOT, 'site')):
        for n in sorted(files):
            p = os.path.join(base, n); f.write(p, os.path.relpath(p, ROOT).replace(os.sep, '/'))
h = hashlib.sha256(open(z, 'rb').read()).hexdigest()
json.dump({'version': pkg['version'], 'electron': ELECTRON, 'sha256': h, 'notes': notes}, open(os.path.join(out, 'manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print('Version', pkg['version'], z, h)
