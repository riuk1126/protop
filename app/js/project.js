// Modelo del proyecto: capas, dibujos (cels) y su tiempo en pantalla (hold)
import { mk, uid } from './ui.js';
import * as store from './store.js';

export function newCel(P, src) {
  const c = mk(P.w, P.h);
  if (src) c.getContext('2d').drawImage(src, 0, 0);
  return { id: uid(), c, hold: 1, label: null, dirty: true, v: uid(), uv: null };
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
  for (let i = 0; i < L.cels.length; i++) { const c = L.cels[i]; if (f < s + c.hold) return { cel: c, i, start: s }; s += c.hold; }
  return null;
}
export function celStart(L, i) { let s = 0; for (let k = 0; k < i; k++) s += L.cels[k].hold; return s; }

/* ---------- guardar y abrir ---------- */
const blobOf = (c) => new Promise((r) => c.toBlob(r, 'image/png'));
const BIG = 1920 * 1200; let probe = null;
async function toCanvas(blob, w, h) {
  const c = mk(w, h); if (!blob) return c;
  try {
    const b = await createImageBitmap(blob);
    if (w * h > BIG) { // en 4K cada dibujo pesa 33 MB: los vacíos se dejan sin usar memoria
      if (!probe || probe.canvas.width !== w || probe.canvas.height !== h) probe = mk(w, h).getContext('2d', { willReadFrequently: true });
      probe.clearRect(0, 0, w, h); probe.drawImage(b, 0, 0); if (!new Uint32Array(probe.getImageData(0, 0, w, h).data.buffer).some((v) => v)) { b.close?.(); return c; }
    }
    c.getContext('2d').drawImage(b, 0, 0); b.close?.();
  } catch (e) {}
  return c;
}
export function meta(P) {
  return {
    id: P.id, owner: P.owner, name: P.name, w: P.w, h: P.h, fps: P.fps, paper: P.paper, paperTex: P.paperTex, mode: P.mode || 'capas', folder: P.folder || null,
    al: P.al, frame: P.frame, inM: P.inM, outM: P.outM, notes: P.notes, camera: P.camera, xnotes: P.xnotes,
    created: P.created, updated: Date.now(), rev: P.rev || 0, syncDirty: P.syncDirty ?? true, drawings: P.layers.reduce((s, L) => s + L.cels.length, 0), length: projLen(P),
    layers: P.layers.map((L) => ({ id: L.id, name: L.name, kind: L.kind || null, visible: L.visible, opacity: L.opacity, locked: L.locked, cels: L.cels.map((c) => ({ id: c.id, hold: c.hold, label: c.label, v: c.v || c.id, uv: c.uv || null })) })),
  };
}
export async function save(P, thumb, fromSync) {
  if (!fromSync) P.syncDirty = true;
  const ids = new Set();
  for (const L of P.layers) for (const c of L.cels) {
    ids.add(c.id);
    if (c.dirty) { c.dirty = false; await store.putBlob(P.id + ':' + c.id, await blobOf(c.c)); }
  }
  for (const id of P._saved || []) if (!ids.has(id)) await store.delBlob(P.id + ':' + id);
  P._saved = ids;
  const m = meta(P); m.thumb = thumb; await store.putProject(m);
  if (!fromSync) window.dispatchEvent(new CustomEvent('protop:saved', { detail: { id: P.id } }));
}
export async function load(id, onProgress) {
  const m = await store.getProject(id); if (!m) return null;
  const P = { ...m, layers: [] }; delete P.thumb;
  const total = m.layers.reduce((s, L) => s + L.cels.length, 0) || 1; let n = 0;
  for (const Lm of m.layers) {
    const L = { ...Lm, cels: [] };
    for (const cm of Lm.cels) { L.cels.push({ ...cm, v: cm.v || cm.id, c: await toCanvas(await store.getBlob(m.id + ':' + cm.id), m.w, m.h), dirty: false }); onProgress?.(++n / total); }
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
  for (const c of all) { zip.file('dibujos/' + c.id + '.png', await blobOf(c.c)); onProgress?.(++n / all.length * 0.7); }
  return zip.generateAsync({ type: 'blob', compression: 'STORE' }, (e) => onProgress?.(0.7 + e.percent / 333));
}
export async function fromFile(file, owner, onProgress) {
  const zip = await window.JSZip.loadAsync(file);
  const m = JSON.parse(await zip.file('proyecto.json').async('string'));
  if (m.app !== 'protop') throw new Error('No es un proyecto de Protop');
  const P = { ...m, id: uid(), owner, layers: [], created: Date.now(), rev: 0 };
  const total = m.layers.reduce((s, L) => s + L.cels.length, 0) || 1; let n = 0;
  for (const Lm of m.layers) {
    const L = { ...Lm, id: uid(), cels: [] };
    for (const cm of Lm.cels) {
      const f = zip.file('dibujos/' + cm.id + '.png');
      L.cels.push({ id: uid(), v: uid(), uv: null, hold: cm.hold || 1, label: cm.label || null, c: await toCanvas(f ? await f.async('blob') : null, m.w, m.h), dirty: true });
      onProgress?.(++n / total);
    }
    P.layers.push(L);
  }
  P._saved = new Set(); P.notes = P.notes || {};
  return P;
}
