// Couleur du fond du cadran, mesurée sur les pixels.
// Le détecteur d'objets donne le rectangle du cadran ; on lit l'anneau entre 20 % et 75 % du rayon
// (on évite le centre, où se croisent les aiguilles, et le bord, où se trouvent la lunette et le boîtier).
// Le fond est la zone la plus étendue : on garde les pixels proches de la luminosité médiane,
// ce qui écarte les aiguilles, les index et les reflets.

function hsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = 60 * (((g - b) / d) % 6);
    else if (mx === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  return [h, mx ? d / mx : 0, mx];
}
const mediane = a => { if (!a.length) return 0; const s = Float64Array.from(a).sort(); return s[s.length >> 1]; };

// rgb : octets RGB (3 par pixel) ; box : {xmin, ymin, xmax, ymax} en pixels.
export function couleurCadran(rgb, w, h, box) {
  const cx = (box.xmin + box.xmax) / 2, cy = (box.ymin + box.ymax) / 2;
  const r = Math.min(box.xmax - box.xmin, box.ymax - box.ymin) / 2;
  if (!(r > 8)) return { c: '?' };
  const pas = Math.max(1, Math.round(r / 60));
  const H = [], S = [], V = [];
  for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(h, cy + r); y += pas)
    for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(w, cx + r); x += pas) {
      const d = Math.hypot(x - cx, y - cy);
      if (d < r * 0.2 || d > r * 0.75) continue;
      const i = (y * w + x) * 3, p = hsv(rgb[i], rgb[i + 1], rgb[i + 2]);
      H.push(p[0]); S.push(p[1]); V.push(p[2]);
    }
  if (H.length < 50) return { c: '?' };
  const v0 = mediane(V);
  const k = V.map(v => Math.abs(v - v0) < 0.18);
  const Hk = H.filter((_, i) => k[i]), Sk = S.filter((_, i) => k[i]), Vk = V.filter((_, i) => k[i]);
  const v = mediane(Vk), s = mediane(Sk);
  const hm = Hk.filter((_, i) => Sk[i] > 0.15);
  const hh = hm.length > Hk.length * 0.4 ? mediane(hm) : null;
  let c;
  if (v < 0.3) c = 'noir';
  else if (hh === null || s < 0.12) c = v > 0.62 ? 'blanc' : 'gris';
  else if (hh < 12 || hh > 335) c = s > 0.45 ? 'rouge' : 'marron';
  else if (hh < 50) c = v > 0.55 ? 'crème' : 'marron';
  else if (hh < 70) c = 'crème';
  else if (hh < 170) c = 'vert';
  else if (hh < 265) c = 'bleu';
  else c = 'rouge';
  return { c, v: +v.toFixed(2), s: +s.toFixed(2), h: hh === null ? null : Math.round(hh) };
}

// Seuil de confiance du détecteur sous lequel on ne conclut pas.
export const SEUIL_CADRAN = 0.25;
export const LIBELLES_CADRAN = ['a watch dial', 'the face of a wristwatch'];
