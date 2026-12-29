// Pinceles propios: guardar, importar (imagen, Procreate .brush/.brushset, Photoshop .abr) y juntar los de la PC y la tablet
import { mk, clamp } from './ui.js';

const KEY = 'protop-pinceles', TIP = 128;
let all = (() => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } })(); // incluye los borrados (del) para sincronizar
const tips = new Map(); // id → { c, upd } puntas ya cargadas
const listeners = new Set();
export const onBrushes = (f) => listeners.add(f);
export const customBrushes = () => all.filter((b) => !b.del).map(full);
export const customById = (id) => { const b = all.find((x) => x.id === id && !x.del); return b ? full(b) : null; };
const cache = new Map();
function full(b) { let f = cache.get(b.id); if (!f || f.upd !== b.upd) { f = { ...b, kind: 'stamp', custom: true }; cache.set(b.id, f); loadTip(f); } return f; }

function write(list) { localStorage.setItem(KEY, JSON.stringify(list)); all = list; }
const lleno = () => new Error('No queda espacio para más pinceles en este equipo. Borra algunos que no uses.');
export function saveBrushes(items) { // agrega o reemplaza
  const now = Date.now(); const list = [...all];
  for (const b of items) { const o = { ...b, upd: now }; delete o.kind; delete o.custom; delete o.tipC; const i = list.findIndex((x) => x.id === o.id); if (i >= 0) list[i] = o; else list.push(o); }
  try { write(list); } catch (e) { throw lleno(); }
  changed();
}
export function deleteBrush(id) { try { write(all.map((b) => (b.id === id ? { id, del: true, upd: Date.now() } : b))); } catch (e) {} cache.delete(id); tips.delete(id); changed(); }
function changed(remote) { listeners.forEach((f) => f()); if (!remote) window.dispatchEvent(new CustomEvent('protop:brushes')); }
export const newId = () => 'c_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-5);

// junta los de este equipo con los de la nube: gana el cambio más reciente de cada pincel
export function mergeBrushes(remote) {
  const m = new Map(all.map((b) => [b.id, b])); let local = false;
  for (const r of Array.isArray(remote) ? remote : []) {
    if (!r || typeof r.id !== 'string' || !(r.upd > 0) || (!r.del && !/^data:image\/png;base64,/.test(r.tip || ''))) continue;
    const l = m.get(r.id); if (!l || r.upd > l.upd) { m.set(r.id, r); local = true; }
  }
  const list = [...m.values()]; const rm = new Map((Array.isArray(remote) ? remote : []).map((r) => [r?.id, r?.upd]));
  if (local) { write(list); changed(true); }
  return { list, upload: list.some((b) => rm.get(b.id) !== b.upd) };
}

/* ---------- puntas ---------- */
export function tipCanvas(b) { return b.tipC || tips.get(b.id)?.c || null; }
function loadTip(b) {
  if (!b.tip || tips.get(b.id)?.upd === b.upd) return; const im = new Image();
  im.onload = () => { const c = mk(TIP, TIP); c.getContext('2d').drawImage(im, 0, 0, TIP, TIP); tips.set(b.id, { c, upd: b.upd }); listeners.forEach((f) => f()); };
  im.src = b.tip;
}
customBrushes();
const noise = (() => { const r = []; let s = 7; for (let i = 0; i < 4096; i++) { s = (s * 16807) % 2147483647; r.push(s / 2147483647); } return r; })();
export function roundTip(soft = 20) { // redonda, de borde duro a difuminado
  const c = mk(TIP, TIP), x = c.getContext('2d'), R = TIP / 2, g = x.createRadialGradient(R, R, 0, R, R, R - 1), s = clamp(soft, 0, 100) / 100;
  g.addColorStop(0, '#000'); g.addColorStop(Math.max(0, 1 - s) * 0.97, '#000'); if (s > 0.3) g.addColorStop(1 - s * 0.45, `rgba(0,0,0,${0.55 - s * 0.2})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.beginPath(); x.arc(R, R, R - 1, 0, 7); x.fill(); return c;
}
export function grainPaper(tex) { // grano de papel que se repite, más fuerte cuanto más textura
  const N = 256, c = mk(N, N), x = c.getContext('2d'), im = x.createImageData(N, N), k = tex / 100; const at = (i, j, s) => noise[(((j / s) | 0) * 67 + ((i / s) | 0) * 1013 + s * 311) & 4095];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const n = at(i, j, 1) * 0.35 + at(i, j, 2) * 0.4 + at(i, j, 4) * 0.25; im.data[(j * N + i) * 4 + 3] = 255 * (1 - k + k * clamp((n - 0.28 - k * 0.22) * 6, 0, 1)); }
  x.putImageData(im, 0, 0); return c;
}
// mapa de opacidad (0-255) → punta cuadrada, recortada y centrada
export function maskTip(a, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (a[j * w + i] > 10) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  if (x1 < 0) return null; const c = mk(w, h), im = new ImageData(w, h); for (let k = 0; k < w * h; k++) im.data[k * 4 + 3] = a[k]; c.getContext('2d').putImageData(im, 0, 0);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1; let src = c, sx = x0, sy = y0, sw = bw, sh = bh; // achicar por mitades para que no se pierda detalle
  while (Math.max(sw, sh) > TIP * 2) { const n = mk(Math.ceil(sw / 2), Math.ceil(sh / 2)); n.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, n.width, n.height); src = n; sx = sy = 0; sw = n.width; sh = n.height; }
  const s = (TIP - 4) / Math.max(sw, sh), o = mk(TIP, TIP); o.getContext('2d').drawImage(src, sx, sy, sw, sh, (TIP - sw * s) / 2, (TIP - sh * s) / 2, sw * s, sh * s); return o;
}
export async function imageTip(blob, lightIsInk) { // foto o PNG: lo oscuro pinta (en Procreate, lo claro)
  const b = await createImageBitmap(blob); const k = Math.min(1, 1024 / Math.max(b.width, b.height)), w = Math.max(1, Math.round(b.width * k)), h = Math.max(1, Math.round(b.height * k));
  const x = mk(w, h).getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0, w, h); b.close?.(); const d = x.getImageData(0, 0, w, h).data, a = new Uint8ClampedArray(w * h);
  let clear = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 128) clear++; const byAlpha = !lightIsInk && clear > w * h * 0.03;
  for (let i = 0, j = 0; i < a.length; i++, j += 4) { const l = 0.3 * d[j] + 0.59 * d[j + 1] + 0.11 * d[j + 2]; a[i] = byAlpha ? d[j + 3] : lightIsInk ? l * d[j + 3] / 255 : (245 - l) * 1.12; }
  return maskTip(a, w, h);
}
export const DEF = { size: 24, op: 100, space: 12, soft: 20, tex: 0, scatter: 0, spin: 0, angle: 0, flat: 100, flow: 100, follow: false };
const make = (name, tip, o = {}) => ({ ...DEF, ...o, id: newId(), name: String(name || 'Pincel').replace(/\0/g, '').trim().slice(0, 28) || 'Pincel', tip: tip.toDataURL('image/png') });

/* ---------- importar ---------- */
export async function importBrushFile(file) { // → lista de pinceles, o una imagen para abrir en el creador
  const n = file.name.toLowerCase(), head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (head[0] === 0x50 && head[1] === 0x4b) return { list: await fromProcreate(file) };
  if (n.endsWith('.abr')) return { list: fromABR(await file.arrayBuffer(), file.name.replace(/\.abr$/i, '')) };
  let tip; try { tip = await imageTip(file); } catch (e) { throw new Error('Ese archivo no es un pincel que Protop conozca. Sirven .brush y .brushset de Procreate, .abr de Photoshop e imágenes PNG o JPG.'); }
  if (!tip) throw new Error('La imagen está vacía o es toda blanca.');
  return { image: tip, name: file.name.replace(/\.[^.]+$/, '') };
}
async function fromProcreate(file) {
  const zip = await window.JSZip.loadAsync(file); const dirs = new Set(); zip.forEach((p, f) => { if (!f.dir && /(^|\/)Brush\.archive$/.test(p) && !/(^|\/)(Sub01|Reset)\//.test(p)) dirs.add(p.replace(/Brush\.archive$/, '')); });
  if (!dirs.size) throw new Error('Ese archivo no trae pinceles de Procreate.');
  const out = [];
  for (const d of dirs) {
    let m = {}; try { m = readArchive(await zip.file(d + 'Brush.archive').async('arraybuffer')); } catch (e) {}
    const shape = zip.file(d + 'Shape.png'); let tip = null;
    if (shape) try { tip = await imageTip(await shape.async('blob'), !m.shapeInverted); } catch (e) {}
    const grain = !!zip.file(d + 'Grain.png') || !!m.bundledGrainPath; const base = tip || roundTip(25); // sin forma propia: usa una de la biblioteca de Procreate, que no viene en el archivo
    out.push(make(m.name || file.name.replace(/\.[^.]+$/, ''), base, { tex: grain ? 45 : 0, space: clamp(Math.round((+m.plotSpacing || 0.08) * 100), 3, 200), scatter: clamp(Math.round((+m.plotJitter || 0) * 100), 0, 200), spin: clamp(Math.round((+m.shapeScatter || 0) * 100), 0, 100), follow: +m.shapeRotation > 0.5 }));
  }
  return out;
}
function readArchive(buf) { // Brush.archive es un plist binario: leemos solo los datos simples del pincel
  const v = new DataView(buf), u = new Uint8Array(buf), t = buf.byteLength - 32; const oS = v.getUint8(t + 6), rS = v.getUint8(t + 7), n = v.getUint32(t + 12), top = v.getUint32(t + 20), tab = v.getUint32(t + 28);
  const int = (p, s) => { let r = 0; for (let i = 0; i < s; i++) r = r * 256 + u[p + i]; return r; };
  const obj = (i, depth = 0) => {
    if (i >= n || depth > 5) return null; let p = int(tab + i * oS, oS); const b = u[p++], k = b >> 4; let l = b & 15;
    if (b === 8) return false; if (b === 9) return true; if (k === 1) return int(p, 1 << l); if (k === 2) return l === 2 ? v.getFloat32(p) : l === 3 ? v.getFloat64(p) : 0; if (k === 8) return { uid: int(p, l + 1) };
    if (l === 15) { const s = 1 << (u[p] & 15); l = int(p + 1, s); p += 1 + s; }
    if (k === 5) return new TextDecoder('latin1').decode(u.subarray(p, p + l)); if (k === 6) { let s = ''; for (let q = 0; q < l; q++) s += String.fromCharCode(v.getUint16(p + q * 2)); return s; }
    if (k === 10) return Array.from({ length: l }, (_, q) => int(p + q * rS, rS));
    if (k === 13) { const o = {}; for (let q = 0; q < l; q++) o[obj(int(p + q * rS, rS), depth + 1)] = int(p + (l + q) * rS, rS); return o; } return null;
  };
  const root = obj(top), objs = obj(root.$objects); const brush = obj(objs[obj(obj(root.$top).root).uid]); const out = {};
  for (const [k, ref] of Object.entries(brush)) { let x = obj(ref); if (x && typeof x === 'object' && 'uid' in x) x = obj(objs[x.uid]); if (x !== '$null' && (typeof x !== 'object' || x === null)) out[k] = x; }
  return out;
}
function fromABR(buf, name) {
  const v = new DataView(buf), u = new Uint8Array(buf), out = []; const ver = v.getInt16(0), sub = v.getInt16(2); let p = 4;
  const read = (q) => { // caja, profundidad, compresión y píxeles
    const t = v.getInt32(q), l = v.getInt32(q + 4), b = v.getInt32(q + 8), r = v.getInt32(q + 12), depth = v.getInt16(q + 16), rle = u[q + 18]; q += 19; const w = r - l, h = b - t, B = depth >> 3;
    if (!(w > 0 && h > 0 && w <= 8192 && h <= 8192 && (B === 1 || B === 2))) return; const a = new Uint8ClampedArray(w * h), row = w * B;
    if (!rle) { for (let k = 0; k < w * h; k++) a[k] = u[q + k * B]; } else { let d = q + h * 2; for (let j = 0; j < h; j++) { const end = d + v.getUint16(q + j * 2); let o = 0; const put = (val) => { if (o < row && o % B === 0) a[j * w + o / B] = val; o++; }; while (d < end) { const c = v.getInt8(d++); if (c >= 0) for (let k = 0; k <= c; k++) put(u[d++]); else if (c > -128) { const x = u[d++]; for (let k = 0; k < 1 - c; k++) put(x); } } d = end; } }
    const tip = maskTip(a, w, h); if (tip) out.push(make(`${name.slice(0, 22)} ${out.length + 1}`, tip, { size: clamp(Math.round(Math.max(w, h) / 6), 12, 90), space: 14 }));
  };
  const safe = (q) => { try { read(q); } catch (e) {} };
  if (ver === 1 || ver === 2) for (let i = 0; i < sub && p + 6 <= buf.byteLength; i++) { const type = v.getInt16(p), size = v.getInt32(p + 2); if (type === 2) { let q = p + 12; if (ver === 2) q += 4 + v.getInt32(q) * 2; safe(q + 9); } p += 6 + size; }
  else if ([6, 7, 9, 10].includes(ver)) while (p + 12 <= buf.byteLength) {
    const key = String.fromCharCode(...u.subarray(p + 4, p + 8)), size = v.getUint32(p + 8); p += 12;
    if (key === 'samp') { let q = p; const end = Math.min(p + size, buf.byteLength); while (q + 4 < end && out.length < 200) { const n = v.getUint32(q); if (!n) break; q += 4; safe(q + 37 + (sub === 1 ? 10 : 264)); q += (n + 3) & ~3; } }
    p += (size + 3) & ~3;
  }
  if (!out.length) throw new Error('No encontré puntas de pincel en ese .abr. Puede que solo traiga pinceles redondos, que no guardan imagen.');
  return out;
}
