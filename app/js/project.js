// Modelo del proyecto: capas, dibujos (cels) y su tiempo en pantalla (hold)
import { mk, uid } from './ui.js';
import * as store from './store.js';
import { Cel, BIG, pack, pixels, forget } from './cels.js';

export function newCel(P, src) {
  const n = new Cel({ id: uid(), v: uid(), dirty: true, w: P.w, h: P.h });
  if (src instanceof Cel) { if (src.w === P.w && src.h === P.h) src.copyTo(n); else n.c.getContext('2d').drawImage(src.c, 0, 0); } else if (src) n.c.getContext('2d').drawImage(src, 0, 0);
  else n.setBlank();
  return n;
}
export function newLayer(P, name) { return { id: uid(), name, visible: true, opacity: 1, locked: false, cels: [] }; }

// mode 'etapas' (sin capas): cada dibujo tiene Boceto, Línea y Color que van siempre juntos
export function createProject({ owner, name, w, h, fps, paper, mode = 'etapas' }) {
  const P = { id: uid(), owner, name, w, h, fps: fps || 24, paper: paper || '#fbfaf6', paperTex: true, mode, layers: [], al: 1, frame: 0, inM: null, outM: null, notes: {}, camera: '', xnotes: '', created: Date.now() };
  if (mode === 'etapas') {
    const color = newLayer(P, 'Color'), sk = newLayer(P, 'Boceto'), ln = newLayer(P, 'Vector');
    color.kind = 'color'; sk.kind = 'boceto'; ln.kind = 'linea';
    for (const L of [color, sk, ln]) L.cels.push(newCel(P));
    P.layers.push(color, sk, ln); P.al = 1;
  } else {
    const bg = newLayer(P, 'Fondo'); const a = newLayer(P, 'Animación 1');
    a.cels.push(newCel(P)); P.layers.push(bg, a);
  }
  return P;
}

export const layerLen = (L) => L.cels.reduce((s, c) => s + c.hold, 0);
export const projLen = (P) => Math.max(1, ...P.layers.map(layerLen));

// dibujo de una capa en un fotograma (o null si la capa ya terminó)
export function celAt(L, f) {
  let s = 0;
  for (let i = 0; i < L.cels.length; i++) { const c = L.cels[i]; if (f < s + c.hold) return { cel: L.keep ? celOf(L, i) : c, i, start: s }; s += c.hold; }
  return null;
}
// Lo que se mantiene: capas «keep», debajo de los dibujos. Un dibujo con same=true muestra lo mismo que el anterior,
// así que cambiar uno cambia también los que siguen, hasta el próximo cambio.
export function celOf(L, i) { if (L.keep) while (i > 0 && L.cels[i]?.same) i--; return L.cels[i]; }
export function blankFor(P, L) { const n = newCel(P); n.same = !!L.keep; return n; }
export function celStart(L, i) { let s = 0; for (let k = 0; k < i; k++) s += L.cels[k].hold; return s; }

/* ---------- guardar y abrir ---------- */
// El PNG se hace en segundo plano: toBlob espera ratos libres y podía tardar 1 segundo por dibujo
let wk = null, wn = 0; const wait = new Map();
const plainPng = (c) => new Promise((r) => c.toBlob(r, 'image/png'));
async function blobOf(c) {
  if (!window.OffscreenCanvas || !window.Worker || wk === false) return plainPng(c);
  const shot = createImageBitmap(c); // la foto se toma ya; lo que dibujes después entra en el siguiente guardado
  try {
    const bmp = await shot;
    if (!wk) { wk = new Worker(new URL('./png-worker.js', import.meta.url)); wk.onmessage = ({ data }) => { const w = wait.get(data.id); wait.delete(data.id); w?.(data.blob || null); }; wk.onerror = () => { wk = false; for (const w of wait.values()) w(null); wait.clear(); }; }
    const id = ++wn, blob = await new Promise((r) => { wait.set(id, r); setTimeout(() => { if (wait.delete(id)) r(null); }, 10000); wk.postMessage({ id, bmp }, [bmp]); }); if (blob) return blob;
  } catch (e) {}
  return plainPng(c);
}
let emptyPng = { k: '', b: null };
async function pngOf(cel) { // todos los dibujos vacíos comparten el mismo archivo
  if (cel.blank !== true) return blobOf(cel.c); const k = cel.w + 'x' + cel.h; if (emptyPng.k !== k) emptyPng = { k, b: await blobOf(mk(cel.w, cel.h)) }; return emptyPng.b;
}
// abre un dibujo guardado; si no caben todos a la vez, queda comprimido hasta que se use
async function openCel(o, blob, w, h, cold) {
  const cel = new Cel({ ...o, w, h }); if (!blob) return cel.setBlank(); let b;
  try { b = await createImageBitmap(blob); } catch (e) { return cel; }
  if (cold && b.width === w && b.height === h) cel.setPacked(pack(pixels(b)), b); else cel.c.getContext('2d').drawImage(b, 0, 0);
  b.close?.(); return cel;
}
const isCold = (w, h, n) => w * h > BIG || w * h * 4 * n > 200e6;
export function meta(P) {
  return {
    id: P.id, owner: P.owner, name: P.name, w: P.w, h: P.h, fps: P.fps, paper: P.paper, paperTex: P.paperTex, mode: P.mode || 'capas', folder: P.folder || null,
    al: P.al, frame: P.frame, inM: P.inM, outM: P.outM, notes: P.notes, camera: P.camera, xnotes: P.xnotes, routes: P.routes || [], routeOff: !!P.routeOff,
    created: P.created, updated: Date.now(), rev: P.rev || 0, syncDirty: P.syncDirty ?? true, drawings: P.layers.reduce((s, L) => s + (L.keep ? 0 : L.cels.length), 0), length: projLen(P),
    layers: P.layers.map((L) => ({ id: L.id, name: L.name, kind: L.kind || null, keep: !!L.keep, visible: L.visible, opacity: L.opacity, locked: L.locked, cels: L.cels.map((c) => ({ id: c.id, hold: c.hold, label: c.label, same: c.same || undefined, v: c.v || c.id, uv: c.uv || null })) })),
  };
}
export async function save(P, thumb, fromSync) {
  if (!fromSync) P.syncDirty = true;
  const ids = new Set();
  for (const L of P.layers) for (const c of L.cels) {
    ids.add(c.id);
    if (c.dirty || (P._saved && !P._saved.has(c.id))) { c.dirty = false; const b = await pngOf(c); if (!b) { c.dirty = true; throw new Error('No se pudo preparar el dibujo'); } await store.putBlob(P.id + ':' + c.id, b); }
  }
  for (const id of P._saved || []) if (!ids.has(id)) await store.delBlob(P.id + ':' + id);
  P._saved = ids;
  const m = meta(P); m.thumb = thumb; await store.putProject(m);
  if (!fromSync) window.dispatchEvent(new CustomEvent('protop:saved', { detail: { id: P.id } }));
}
export async function load(id, onProgress) {
  forget();
  const m = await store.getProject(id); if (!m) return null;
  const P = { ...m, layers: [] }; delete P.thumb;
  const total = m.layers.reduce((s, L) => s + L.cels.length, 0) || 1, cold = isCold(m.w, m.h, total); let n = 0;
  for (const Lm of m.layers) {
    const L = { ...Lm, cels: [] };
    for (const cm of Lm.cels) { L.cels.push(await openCel({ ...cm, v: cm.v || cm.id, dirty: false }, await store.getBlob(m.id + ':' + cm.id), m.w, m.h, cold)); onProgress?.(++n / total); }
    P.layers.push(L);
  }
  P._saved = new Set(P.layers.flatMap((L) => L.cels.map((c) => c.id)));
  P.al = Math.min(P.al ?? 0, P.layers.length - 1); P.frame = P.frame || 0; P.notes = P.notes || {};
  return P;
}
export async function remove(id, quiet) {
  const m = await store.getProject(id);
  await store.delBlobsWithPrefix(id + ':'); await store.delProject(id);
  if (!quiet && m && m.rev) window.dispatchEvent(new CustomEvent('protop:deleted', { detail: { id, owner: m.owner } }));
}
export async function duplicate(id, owner, suffix) {
  const P = await load(id); if (!P) return;
  P.id = uid(); P.name = P.name + (suffix || ' (copia)'); P.owner = owner; P.created = Date.now(); P._saved = new Set(); P.rev = 0;
  P.layers.forEach((L) => L.cels.forEach((c) => { c.dirty = true; c.uv = null; }));
  await save(P, (await store.getProject(id))?.thumb);
  return P.id;
}

/* ---------- archivo .protop (zip) para respaldo o para pasar a otro equipo ---------- */
export async function toFile(P, onProgress) {
  const zip = new window.JSZip(); const m = meta(P); m.app = 'protop'; m.v = 1;
  zip.file('proyecto.json', JSON.stringify(m));
  const all = P.layers.flatMap((L) => L.cels); let n = 0;
  for (const c of all) { zip.file('dibujos/' + c.id + '.png', await pngOf(c)); onProgress?.(++n / all.length * 0.7); }
  return zip.generateAsync({ type: 'blob', compression: 'STORE' }, (e) => onProgress?.(0.7 + e.percent / 333));
}
export async function fromFile(file, owner, onProgress) {
  const zip = await window.JSZip.loadAsync(file);
  const m = JSON.parse(await zip.file('proyecto.json').async('string'));
  if (m.app !== 'protop') throw new Error('No es un proyecto de Protop');
  const P = { ...m, id: uid(), owner, layers: [], created: Date.now(), rev: 0 };
  const total = m.layers.reduce((s, L) => s + L.cels.length, 0) || 1, cold = isCold(m.w, m.h, total); let n = 0;
  for (const Lm of m.layers) {
    const L = { ...Lm, id: uid(), cels: [] };
    for (const cm of Lm.cels) {
      const f = zip.file('dibujos/' + cm.id + '.png');
      L.cels.push(await openCel({ id: uid(), v: uid(), hold: cm.hold, label: cm.label || null, same: cm.same, dirty: true }, f ? await f.async('blob') : null, m.w, m.h, cold));
      onProgress?.(++n / total);
    }
    P.layers.push(L);
  }
  P._saved = new Set(); P.notes = P.notes || {};
  return P;
}
