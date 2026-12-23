// Memoria de los dibujos. Cada dibujo tiene su lienzo a tamaño completo solo mientras se usa; los que llevan rato
// sin tocarse se guardan comprimidos, sin perder un solo píxel, y vuelven solos al pedirlos (cel.c).
import { mk } from './ui.js';

const low = !!window.Capacitor || (navigator.deviceMemory || 8) <= 4;
const BUDGET = (low ? 230 : 500) * 1e6, MIN_HOT = 6; // lienzos completos abiertos a la vez
const VIEW_W = low ? 1280 : 1920; // copia liviana para reproducir y para las miniaturas
export const BIG = 1920 * 1200; // más que Full HD
const hot = new Map(); // cel → bytes, del menos al más reciente
let pins = new Set(), extra = null, quiet = 0, idle = 0;
export const pin = (list) => { pins = new Set(list); };
export const pinAlso = (cel) => { extra = cel || null; };
export const setBusy = (v) => { quiet = v; }; // mientras se dibuja no se comprime nada
export const forget = () => hot.clear();
export const stats = () => ({ hot: hot.size, bytes: total() });
const total = () => { let b = 0; for (const v of hot.values()) b += v; return b; };

/* ---------- leer píxeles sin volver lento el lienzo original ---------- */
let scratch = null;
export function pixels(c) {
  if (!scratch || scratch.canvas.width !== c.width || scratch.canvas.height !== c.height) scratch = mk(c.width, c.height).getContext('2d', { willReadFrequently: true });
  scratch.globalCompositeOperation = 'copy'; scratch.drawImage(c, 0, 0); return scratch.getImageData(0, 0, c.width, c.height);
}

/* ---------- comprimir: tramos vacíos, tramos de un color y píxeles sueltos ---------- */
const ZERO = 0, SAME = 1, LIT = 2, MAXN = 0x3fffffff;
export function pack(img) {
  const w = img.width, h = img.height, p = new Uint32Array(img.data.buffer, img.data.byteOffset, w * h);
  let a = 0, b = p.length; while (a < b && !p[a]) a++; if (a === b) return { w, h, blank: true };
  while (!p[b - 1]) b--; const y0 = (a / w) | 0, y1 = Math.floor((b - 1) / w) + 1; a = y0 * w; b = y1 * w;
  let out = new Uint32Array(1 << 16), n = 0; const need = (k) => { if (n + k > out.length) { const o = new Uint32Array(Math.max(out.length * 2, n + k + 1024)); o.set(out.subarray(0, n)); out = o; } };
  let i = a, lit = a;
  const flush = (to) => { if (to > lit) { need(to - lit + 1); out[n++] = (LIT << 30 | (to - lit)) >>> 0; out.set(p.subarray(lit, to), n); n += to - lit; } };
  while (i < b) {
    const v = p[i]; let j = i + 1; while (j < b && p[j] === v) j++;
    if (j - i > 3) { flush(i); need(2); out[n++] = ((v ? SAME : ZERO) << 30 | (j - i)) >>> 0; if (v) out[n++] = v; lit = j; }
    i = j;
  }
  flush(b); return { w, h, y0, y1, z: out.slice(0, n) };
}
let buf = null;
export function unpack(k, c = mk(k.w, k.h)) {
  if (k.blank) return c; const rows = k.y1 - k.y0, len = rows * k.w; if (!buf || buf.length < len || buf.length > 4 * k.w * k.h) buf = new Uint32Array(k.w * k.h);
  const z = k.z; let o = 0; for (let i = 0; i < z.length;) { const t = z[i++], m = t & MAXN, op = t >>> 30; if (op === ZERO) buf.fill(0, o, o + m); else if (op === SAME) buf.fill(z[i++], o, o + m); else { buf.set(z.subarray(i, i + m), o); i += m; } o += m; }
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(buf.buffer, 0, len * 4), k.w, rows), 0, k.y0); return c;
}
function small(src, w, h) { // copia liviana
  if (w <= VIEW_W) return null; const k = VIEW_W / w, c = mk(VIEW_W, Math.round(h * k)), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); return c;
}

export class Cel {
  #c = null; #k = null; #lo = null; #kv = null; // lienzo, comprimido, copia liviana y la versión (v) a la que corresponden
  constructor(o) { this.w = o.w; this.h = o.h; Object.assign(this, { id: o.id, hold: o.hold || 1, label: o.label ?? null, dirty: !!o.dirty, v: o.v, uv: o.uv ?? null, same: !!o.same }); if (o.c) { this.#c = o.c; this.#use(); } }
  // quien pide el lienzo de un dibujo vacío quizá va a dibujar en él: desde ahí ya no se da por vacío
  get c() { if (!this.#c) this.#c = this.#k ? unpack(this.#k) : mk(this.w, this.h); if (this.#k?.blank) this.#k = null; this.#use(); return this.#c; }
  setBlank() { this.#k = { w: this.w, h: this.h, blank: true }; this.#kv = this.v; return this; }
  get isHot() { return !!this.#c; }
  get #fresh() { return !!this.#k && this.#kv === this.v; }
  // ¿está vacío? true o false si se sabe sin mirar los píxeles; si no, null
  get blank() { return this.#fresh ? !!this.#k.blank : null; }
  // lo mejor para dibujar a «w» de ancho sin abrir el lienzo completo; null = no hay nada que dibujar
  view(w) { if (this.#fresh) { if (this.#k.blank) return null; if (this.#lo && w <= this.#lo.width) return this.#lo; } return this.c; }
  #use() { hot.delete(this); hot.set(this, this.w * this.h * 4); trim(this); }
  setPacked(k, src) { this.#k = k; this.#kv = this.v; this.#lo = k.blank ? null : small(src, k.w, k.h); this.#c = null; hot.delete(this); }
  pack() { if (!this.#fresh) { const k = pack(pixels(this.#c || this.c)); this.#k = k; this.#kv = this.v; this.#lo = k.blank ? null : small(this.#c, this.w, this.h); } return this.#k; }
  sleep() { if (this.#c) { this.pack(); this.#c = null; } hot.delete(this); }
  // el mismo contenido en otro dibujo
  copyTo(n) { if (this.w * this.h > BIG) { this.pack(); n.#k = this.#k; n.#lo = this.#lo; n.#kv = n.v; } else if (this.blank !== true) n.c.getContext('2d').drawImage(this.c, 0, 0); return n; }
}
const free = (cel, me) => cel !== me && cel !== extra && !pins.has(cel);
function trim(me) {
  let b = total(); if (b > BUDGET * 0.8 && !idle) idle = (window.requestIdleCallback || ((f) => setTimeout(f, 200)))(tidy, { timeout: 4000 });
  if (b <= BUDGET) return; for (const c of [...hot.keys()]) { if (b <= BUDGET || hot.size <= MIN_HOT) break; if (!free(c, me)) continue; b -= hot.get(c); c.sleep(); }
}
function tidy() { // en los ratos libres, de a uno
  idle = 0; if (total() <= BUDGET * 0.8 || hot.size <= MIN_HOT) return;
  if (!quiet) for (const c of hot.keys()) if (free(c)) { c.sleep(); break; }
  if (quiet || total() > BUDGET * 0.8) idle = setTimeout(() => { idle = 0; idle = (window.requestIdleCallback || ((f) => setTimeout(f, 200)))(tidy, { timeout: 4000 }); }, quiet ? 700 : 60);
}
