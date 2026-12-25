import { customById, tipCanvas, grainPaper } from './brushlib.js';
// Pinceles de Protop. Todos responden a la presión del lápiz (tablet o tableta gráfica).
export const BRUSHES = [
  { id: 'pencil', name: 'Lápiz', kind: 'grain', size: 4, op: 95, grain: 0.5 },
  { id: 'pencil2B', name: 'Lápiz 2B', kind: 'grain', size: 7, op: 90, grain: 0.32 },
  { id: 'blue', name: 'Lápiz azul', kind: 'grain', size: 5, op: 85, grain: 0.45, color: '#3b7ae6' },
  { id: 'red', name: 'Lápiz rojo', kind: 'grain', size: 5, op: 85, grain: 0.45, color: '#e0483e' },
  { id: 'ink', name: 'Tinta', kind: 'round', size: 6, op: 100 },
  { id: 'fine', name: 'Pluma fina', kind: 'round', size: 2.5, op: 100, taper: 1 },
  { id: 'nib', name: 'Plumilla', kind: 'nib', size: 9, op: 100, solid: true },
  { id: 'tech', name: 'Estilógrafo', kind: 'round', size: 4, op: 100, flat: true, solid: true },
  { id: 'marker', name: 'Marcador', kind: 'round', size: 18, op: 55, flat: true },
  { id: 'soft', name: 'Aerógrafo', kind: 'soft', size: 40, op: 35 },
  { id: 'charcoal', name: 'Carboncillo', kind: 'grain', size: 16, op: 75, grain: 0.16 },
  { id: 'hard', name: 'Duro (pixel)', kind: 'hard', size: 3, op: 100 },
];
export const brushById = (id) => BRUSHES.find((b) => b.id === id) || customById(id) || BRUSHES[0];

// punta teñida del color del trazo, en tres tamaños para que se vea bien también chiquita
let tinted = null;
function tint(st) {
  const src = tipCanvas(st.b); if (!src) return null; const key = st.b.id + '|' + (st.b.v ?? st.b.upd) + '|' + st.color;
  if (tinted && tinted.key === key && tinted.src === src) return tinted.t;
  let prev = src; const t = [128, 48, 16].map((n) => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(prev, 0, 0, n, n); prev = c; return c; });
  t.forEach((c) => { const x = c.getContext('2d'); x.globalCompositeOperation = 'source-in'; x.fillStyle = st.color; x.fillRect(0, 0, c.width, c.height); });
  tinted = { key, src, t }; return t;
}
function stamp(x, st, cx, cy, r, p, ang) {
  const t = tint(st), b = st.b; if (!t) { x.globalAlpha = 1; x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.fill(); return; }
  if (b.scatter) { const a = Math.random() * 6.2832, d = Math.random() * r * b.scatter / 100; cx += Math.cos(a) * d; cy += Math.sin(a) * d; }
  if (b.tex) { // textura fija al papel: no se borra aunque pases varias veces
    const S = Math.ceil(r * 3) + 2, q = pad(S), ox = Math.round(cx - S / 2), oy = Math.round(cy - S / 2); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, S, S);
    put(q, st, t, cx - ox, cy - oy, r, p, ang); q.setTransform(1, 0, 0, 1, -ox, -oy); q.globalAlpha = 1; q.globalCompositeOperation = 'destination-in'; q.fillStyle = paper(q, b.tex); q.fillRect(ox, oy, S, S);
    x.globalAlpha = 1; x.drawImage(q.canvas, 0, 0, S, S, ox, oy, S, S); return;
  }
  put(x, st, t, cx, cy, r, p, ang);
}
let padC = null; function pad(n) { if (!padC || padC.canvas.width < n) { const c = document.createElement('canvas'); c.width = c.height = n + 32; padC = c.getContext('2d'); } return padC; }
let paperC = {}; function paper(x, tex) { if (paperC.tex !== tex) paperC = { tex, p: x.createPattern(grainPaper(tex), 'repeat') }; return paperC.p; }
function put(x, st, t, cx, cy, r, p, ang) {
  const b = st.b, tip = r > 30 ? t[0] : r > 9 ? t[1] : t[2]; x.save(); x.translate(cx, cy);
  x.rotate((b.angle || 0) * 0.01745 + (b.follow ? ang : 0) + (b.spin ? (Math.random() - 0.5) * 6.2832 * b.spin / 100 : 0));
  x.globalAlpha = (b.flow ?? 100) / 100 * alphaOf(st, p); const h = r * (b.flat ?? 100) / 100; x.drawImage(tip, -r, -h, r * 2, h * 2); x.restore();
}

// st: { b (pincel), color, size, erase, pSize, pOp }
export function radius(st, p) {
  const base = st.size / 2;
  if (!st.pSize || st.b.flat) return base;
  // plumilla: fina al rozar, gruesa al apretar, y algo más ancha en los trazos verticales
  if (st.b.kind === 'nib' && !st.erase) return Math.max(0.35, base * (0.07 + 1.25 * Math.pow(p, 1.6)) * (st.dir || 1));
  return Math.max(0.35, base * (0.18 + 1.0 * p));
}
function alphaOf(st, p) { return st.pOp && !st.b.solid ? 0.25 + 0.75 * p : 1; }

function setInk(x, st) {
  if (st.erase) { x.globalCompositeOperation = 'destination-out'; x.fillStyle = x.strokeStyle = '#000'; }
  else { x.globalCompositeOperation = 'source-over'; x.fillStyle = x.strokeStyle = st.b.color || st.color; }
}

// mancha de grafito con grano
function grain(x, st, cx, cy, r, p) {
  const g = st.b.grain || 0.4;
  const n = Math.max(3, Math.round(r * r * 1.1 * g + 2));
  const base = (0.2 + 0.55 * g) * alphaOf(st, p);
  const s = r > 6 ? 1.6 : 1.1;
  for (let i = 0; i < n; i++) {
    const ang = Math.random() * 6.2832, d = Math.sqrt(Math.random()) * r;
    x.globalAlpha = base * (0.35 + Math.random() * 0.65);
    x.fillRect(cx + Math.cos(ang) * d - s / 2, cy + Math.sin(ang) * d - s / 2, s, s);
  }
  x.globalAlpha = 1;
}
function soft(x, st, cx, cy, r, p) {
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
  const col = st.erase ? '0,0,0' : hexRgb(st.b.color || st.color);
  const a = 0.18 * alphaOf(st, p);
  g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.fill();
}
const rgbCache = {};
function hexRgb(h) {
  if (rgbCache[h]) return rgbCache[h];
  const v = h.replace('#', ''); return (rgbCache[h] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)).join(','));
}

export function dab(x, st, pt) {
  x.save(); setInk(x, st);
  const r = radius(st, pt.p) * (st.erase ? 1.5 : 1);
  if (!st.erase && st.b.kind === 'grain') grain(x, st, pt.x, pt.y, r, pt.p);
  else if (!st.erase && st.b.kind === 'soft') soft(x, st, pt.x, pt.y, r, pt.p);
  else if (!st.erase && st.b.kind === 'stamp') { st.rem = 0; if (!st.b.follow) stamp(x, st, pt.x, pt.y, r, pt.p, 0); }
  else if (!st.erase && st.b.kind === 'hard') { const s = Math.max(1, Math.round(r * 2)); x.fillRect(Math.round(pt.x - s / 2), Math.round(pt.y - s / 2), s, s); }
  else { x.globalAlpha = st.erase ? 1 : alphaOf(st, pt.p); x.beginPath(); x.arc(pt.x, pt.y, r, 0, 6.2832); x.fill(); }
  x.restore();
}

// tramo del trazo entre dos puntos {x,y,p}
export function seg(x, st, a, b) {
  const dist = Math.hypot(b.x - a.x, b.y - a.y); if (dist < 0.01) return;
  x.save(); setInk(x, st);
  const kind = st.erase ? 'round' : st.b.kind;
  if (kind === 'stamp') { // sellos a distancia pareja, aunque el trazo llegue en pedacitos
    const ang = Math.atan2(b.y - a.y, b.x - a.x); let d = st.rem || 0;
    while (d <= dist) { const t = d / dist, p = a.p + (b.p - a.p) * t, r = radius(st, p); stamp(x, st, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, r, p, ang); d += Math.max(0.6, r * 2 * (st.b.space || 12) / 100); }
    st.rem = d - dist;
  } else if (kind === 'grain' || kind === 'soft' || kind === 'hard') {
    const r0 = radius(st, a.p);
    const step = kind === 'soft' ? Math.max(1, r0 * 0.25) : kind === 'hard' ? 1 : Math.max(0.6, r0 * 0.4);
    const n = Math.max(1, Math.ceil(dist / step));
    for (let i = 1; i <= n; i++) {
      const t = i / n, p = a.p + (b.p - a.p) * t, px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t;
      const r = radius(st, p);
      if (kind === 'grain') grain(x, st, px, py, r, p);
      else if (kind === 'soft') soft(x, st, px, py, r, p);
      else { const s = Math.max(1, Math.round(r * 2)); x.fillRect(Math.round(px - s / 2), Math.round(py - s / 2), s, s); }
    }
  } else {
    x.lineCap = 'round'; x.lineJoin = 'round';
    if (kind === 'nib') { const t = 0.8 + 0.4 * Math.abs(b.y - a.y) / dist; st.dir = (st.dir || t) + (t - (st.dir || t)) * 0.15; }
    const n = Math.max(1, Math.ceil(dist / (kind === 'nib' ? 1.2 : 2.5)));
    let px = a.x, py = a.y;
    for (let i = 1; i <= n; i++) {
      const t = i / n, p = a.p + (b.p - a.p) * t, nx = a.x + (b.x - a.x) * t, ny = a.y + (b.y - a.y) * t;
      x.globalAlpha = st.erase ? 1 : alphaOf(st, p);
      x.lineWidth = radius(st, p) * 2 * (st.erase ? 1.5 : 1);
      x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny;
    }
  }
  x.restore();
}

// dibuja una lista de puntos completa (formas perfectas, líneas rectas)
export function path(x, st, pts, closed) {
  if (!pts.length) return; st.dir = 0;
  dab(x, st, pts[0]);
  for (let i = 1; i < pts.length; i++) seg(x, st, pts[i - 1], pts[i]);
  if (closed && pts.length > 2) seg(x, st, pts[pts.length - 1], pts[0]);
}

// vista previa del pincel para el selector
export function preview(cv, b, color) {
  const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height);
  const st = { b, color, size: Math.min(b.size, 14) * (cv.height / 30), erase: false, pSize: true, pOp: b.kind === 'grain' };
  let last = null;
  for (let i = 0; i <= 40; i++) {
    const t = i / 40, pt = { x: 6 + t * (cv.width - 12), y: cv.height / 2 + Math.sin(t * 6.28) * cv.height * 0.22, p: Math.sin(t * 3.14) * 0.9 + 0.1 };
    if (last) seg(x, st, last, pt); last = pt;
  }
}
