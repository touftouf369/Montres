// Analyse locale des photos : le bracelet est-il en cuir, en métal ou en tissu/caoutchouc ?
// Modèle SigLIP (partie image seulement), téléchargé une fois puis gardé en cache ; les photos ne quittent pas le PC.
import { SiglipVisionModel, AutoProcessor, RawImage, env } from './vendor/transformers.min.js';
env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.numThreads = 1;
const ID = 'Xenova/siglip-base-patch16-224';
let T = null, vm = null, proc = null, prep = null;
const norm = v => { let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n); return v.map(x => x / n); };
async function init() {
  proc = await AutoProcessor.from_pretrained(ID);
  vm = await SiglipVisionModel.from_pretrained(ID, { dtype: 'q8', progress_callback: p => window.vision.progres(p) });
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
    window.vision.resultat({ id, s });
  } catch (err) {
    prep = prep && vm ? prep : null;
    window.vision.resultat({ id, err: String(err && err.message || err).slice(0, 200) });
  }
});
window.vision.pret();
