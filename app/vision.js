// Analyse locale des photos : le bracelet est-il en cuir, en métal ou en tissu/caoutchouc ?
// Modèle SigLIP (partie image seulement), téléchargé une fois puis gardé en cache ; les photos ne quittent pas le PC.
import { SiglipVisionModel, AutoProcessor, RawImage, pipeline, env } from './vendor/transformers.min.js';
import { couleurCadran, LIBELLES_CADRAN } from './cadran.js';
env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.numThreads = 1;
const ID = 'Xenova/siglip-base-patch16-224';
let T = null, vm = null, proc = null, prep = null, det = null;
// Détecteur d'objets (OWL-ViT) : trouve le cadran dans la photo, pour en mesurer la couleur sur les pixels.
const DET = 'Xenova/owlvit-base-patch32';
const norm = v => { let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n); return v.map(x => x / n); };
async function init() {
  proc = await AutoProcessor.from_pretrained(ID);
  vm = await SiglipVisionModel.from_pretrained(ID, { dtype: 'q8', progress_callback: p => window.vision.progres(p) });
  det = await pipeline('zero-shot-object-detection', DET, { dtype: 'q8', progress_callback: p => window.vision.progres(p) });
}
window.vision.surTextes(t => { T = t; });
window.vision.surImage(async ({ id, buf, type }) => {
  try {
    if (!prep) prep = init();
    await prep;
    const im = await RawImage.fromBlob(new Blob([buf], { type: type || 'image/jpeg' }));
    const o = await vm(await proc(im));
    const e = norm(Array.from(o.pooler_output.data));
    // Pour chaque question (bracelet, cadran, complication) : la description la plus proche de la photo.
    const s = {};
    for (const g in T) { s[g] = {}; for (const k in T[g]) s[g][k] = Math.max(...T[g][k].map(t => t.reduce((a, x, j) => a + x * e[j], 0))); }
    // Couleur du cadran : rectangle le plus sûr du détecteur, puis mesure des pixels dedans.
    let cad = { c: '?', sc: 0 };
    try {
      const boites = await det(im, LIBELLES_CADRAN, { threshold: 0.02, top_k: 3 });
      if (boites.length) {
        const b = boites.reduce((a, x) => x.score > a.score ? x : a);
        const px = im.rgb();
        cad = { ...couleurCadran(px.data, px.width, px.height, b.box), sc: +b.score.toFixed(3) };
      }
    } catch (e) { cad = { c: '?', sc: 0, err: String(e && e.message || e).slice(0, 100) }; }
    window.vision.resultat({ id, s, cad });
  } catch (err) {
    prep = prep && vm ? prep : null;
    window.vision.resultat({ id, err: String(err && err.message || err).slice(0, 200) });
  }
});
window.vision.pret();
