// Editor de Protop: lienzo, herramientas, papel cebolla, capas, línea de tiempo y X-Sheet
import { logoSVG } from './logo.js';
import { swallow, $, esc, clamp, sleep, mk, ico, toast, modal, closeModal, confirmBox, promptBox, menu, closeMenu } from './ui.js';
import { BRUSHES, brushById, dab, seg, path as drawPath, preview as brushPreview } from './brushes.js';
import { recognize, shapePoints, center as shapeCenter } from './shapes.js';
import { customBrushes, deleteBrush, importBrushFile, saveBrushes, onBrushes } from './brushlib.js';
import { brushEditor } from './brushedit.js';
import { regions, readColors, matchColors } from './paint.js';
import * as PR from './project.js';
import { S, applyLayout } from './settings.js';
import { openExport } from './exporter.js';

/* ============ estado ============ */
export let P = null;
let hooks = {};
const view = { x: 0, y: 0, s: 1, r: 0, m: 1 };
const T = Object.assign({
  tool: 'brush', brush: 'pencil', color: '#2b2a28', sizes: {}, ops: {}, eraser: 24, smooth: 35, pSize: true, pOp: true,
  straight: false, shapes: true, fillTol: 40, fillGap: 3, fillBehind: true, panel: 'cards', big: false, quality: '720',
  onion: { on: true, prev: [35, 20, 12, 8, 5], next: [30, 15, 8, 5, 3], prevOn: [1, 1, 0, 0, 0], nextOn: [1, 0, 0, 0, 0], linked: false },
  sketchOp: 35, sketchShow: true, fillSketch: false, stageBrush: { boceto: 'blue', linea: 'ink', color: 'marker' }, vecDetail: 2,
  reg: false, guides: { thirds: false, grid: false, safe: false, center: false, pegs: false, gridN: 8 }, favs: ['pencil', 'nib', 'marker'], flip: 0, wrap: false, loop: true, recent: ['#2b2a28', '#3b7ae6', '#e0483e'],
}, (() => { try { return JSON.parse(localStorage.getItem('protop-tools') || '{}'); } catch (e) { return {}; } })());
const saveT = () => { try { localStorage.setItem('protop-tools', JSON.stringify(T)); } catch (e) {} };

const undoS = [], redoS = [];
const thumbs = new Map();
let clip = null; // dibujos copiados
let pxClip = null; // recorte copiado
let sel = new Set(); let selMode = false;
let float = null; // selección flotante (lazo, transformar, texto)
let lasso = null;
let playing = false, playT = 0;
let saveTimer = 0, saving = false;
let maxPx = 24;

const vp = () => $('vp');
let cPaper, cOnion, cBelow, cStroke, cAbove, cPlay, cOver, celHost, sctx;

/* ============ utilidades del proyecto ============ */
const AL = () => P.layers[P.al];
const len = () => PR.projLen(P);
const cur = () => PR.celAt(AL(), P.frame);
const curCel = () => cur()?.cel || null;
const brush = () => brushById(T.brush);
const sizeOf = () => T.tool === 'eraser' ? T.eraser : (T.sizes[T.brush] ?? brush().size);
const opOf = () => T.ops[T.brush] ?? brush().op;

/* ============ abrir ============ */
export function openEditor(project, h) {
  P = project; hooks = h || {}; unsaved = false;
  maxPx = clamp(Math.floor(260e6 / (P.w * P.h * 4)), 8, 40);
  undoS.length = 0; redoS.length = 0; thumbs.clear(); sel = new Set(); selMode = false; float = null; lasso = null;
  [cPaper, cOnion, cBelow, cStroke, cAbove, cPlay, cOver] = ['cPaper', 'cOnion', 'cBelow', 'cStroke', 'cAbove', 'cPlay', 'cOver'].map($);
  celHost = $('celHost'); sctx = cStroke.getContext('2d');
  for (const c of [cPaper, cOnion, cBelow, cStroke, cAbove]) { c.width = P.w; c.height = P.h; }
  const st = $('stage'); st.style.width = P.w + 'px'; st.style.height = P.h + 'px';
  $('eName').value = P.name;
  if (!once) setupOnce();
  buildToolbar(); buildRail(); buildBars(); applyLayout(); syncTools();
  $('pFps').value = String(P.fps); if ($('pFps').value !== String(P.fps)) { $('pFps').add(new Option(P.fps + ' fps', P.fps)); $('pFps').value = String(P.fps); }
  $('pQuality').value = T.quality;
  setPanel(T.panel);
  renderPaper(); refresh(); $('editor').style.setProperty('--bh', $('bottom').offsetHeight + 'px'); requestAnimationFrame(fit); updUndo(); setSaved('Guardado');
}
export function closeEditor() { stop(); commitFloat(); clearTimeout(saveTimer); return saveNow(); }

/* ============ guardado ============ */
function setSaved(t) { $('eMeta').textContent = t; $('eMeta').title = `${P.w} × ${P.h} px · ${P.fps} fps`; }
let unsaved = false;
export function dirty() { unsaved = true; setSaved('Cambios sin guardar'); clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 1200); }
export async function saveNow(force) {
  if (!P) return; if (saving) { dirty(); return; }
  if (!unsaved && !force) return; unsaved = false;
  saving = true; setSaved('Guardando…');
  try {
    const t = mk(360, Math.round(360 * P.h / P.w)); composite(t.getContext('2d'), firstDrawnFrame(), t.width, t.height, true);
    await PR.save(P, t.toDataURL('image/jpeg', 0.75)); setSaved('Guardado');
  } catch (e) { console.error(e); unsaved = true; setSaved('No se pudo guardar'); toast('No se pudo guardar en este equipo. Exporta el proyecto para no perderlo.'); }
  saving = false;
}
function firstDrawnFrame() { const L = P.layers.find((l) => l.cels.length && l !== P.layers[0]) || AL(); return Math.min(P.frame, len() - 1); }

/* ============ dibujar en pantalla ============ */
function renderPaper() {
  const x = cPaper.getContext('2d'); x.fillStyle = P.paper; x.fillRect(0, 0, P.w, P.h);
  if (P.paperTex) { // grano de papel
    const n = mk(256, 256), nx = n.getContext('2d'), d = nx.createImageData(256, 256);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < d.data.length; i += 4) { const v = rnd() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 10; }
    nx.putImageData(d, 0, 0); x.fillStyle = x.createPattern(n, 'repeat'); x.fillRect(0, 0, P.w, P.h);
  }
}
// opacidad con la que se ve cada capa en pantalla (en modo sin capas el boceto se atenúa al pasar a Línea o Color)
function screenOp(L, i) {
  if (!L.visible) return 0;
  if (isEt() && L.kind === 'boceto' && i !== P.al) return T.sketchShow === false ? 0 : (T.sketchOp ?? 35) / 100;
  return L.opacity;
}
// ¿el boceto sale al exportar? (automático: sí, mientras no haya nada en Línea ni en Color)
export function sketchInExport() {
  if (!isEt()) return true;
  return !['linea', 'color'].some((k) => stageLayer(k)?.cels.some((c) => c._drawn || !isBlankQuick(c)));
}
// compone un fotograma completo (para exportar, miniaturas y reproducir)
export function composite(x, f, w, h, paper = true, opt = {}) {
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0);
  if (paper && P.paper !== 'transparent') { x.fillStyle = P.paper; x.fillRect(0, 0, w, h); } else x.clearRect(0, 0, w, h);
  const withSketch = opt.sketch ?? sketchInExport();
  P.layers.forEach((L, i) => {
    let op = opt.screen ? screenOp(L, i) : (L.visible ? L.opacity : 0);
    if (!opt.screen && isEt() && L.kind === 'boceto') op = withSketch ? 1 : 0;
    if (!op) return; const c = PR.celAt(L, f); if (!c) return; x.globalAlpha = op; x.drawImage(c.cel.c, 0, 0, w, h);
  });
  x.restore();
}
function compositeIdx(x, i, w, h) { // miniatura de un dibujo con todas sus etapas
  x.clearRect(0, 0, w, h);
  P.layers.forEach((L, k) => { const c = L.cels[i]; if (!c || !L.visible) return; x.globalAlpha = isEt() && L.kind === 'boceto' ? (k === P.al ? 1 : 0.4) : L.opacity; x.drawImage(c.c, 0, 0, w, h); });
  x.globalAlpha = 1;
}
function renderLayers() {
  const b = cBelow.getContext('2d'), a = cAbove.getContext('2d');
  b.clearRect(0, 0, P.w, P.h); a.clearRect(0, 0, P.w, P.h);
  P.layers.forEach((L, i) => {
    if (i === P.al) return; const op = screenOp(L, i); if (!op) return; const c = PR.celAt(L, P.frame); if (!c) return;
    const x = i < P.al ? b : a; x.globalAlpha = op; x.drawImage(c.cel.c, 0, 0); x.globalAlpha = 1;
  });
  const c = curCel();
  if (celHost.firstChild !== (c?.c || null)) celHost.replaceChildren(...(c ? [c.c] : []));
  celHost.style.opacity = AL().opacity; celHost.style.visibility = AL().visible ? 'visible' : 'hidden';
  renderStageBar();
}
function renderOnion() {
  const x = cOnion.getContext('2d'); x.clearRect(0, 0, P.w, P.h);
  if (!T.onion.on || playing) return;
  const L = AL(); const here = cur(); let idx = here ? here.i : L.cels.length;
  const tmp = tint(); const t = tmp.getContext('2d');
  const draw = (cel, color, op) => {
    t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, P.w, P.h); t.drawImage(cel.c, 0, 0);
    t.globalCompositeOperation = 'source-in'; t.fillStyle = color; t.fillRect(0, 0, P.w, P.h);
    x.globalAlpha = op / 100; x.drawImage(tmp, 0, 0);
  };
  const N = L.cels.length;
  for (let k = 5; k >= 1; k--) {
    if (T.onion.prevOn[k - 1]) { let j = idx - k; if (T.wrap) j = (j + N) % N; const c = L.cels[j]; if (c && j !== idx) draw(c, '#FF405F', T.onion.prev[k - 1]); }
    if (T.onion.nextOn[k - 1] && here) { let j = idx + k; if (T.wrap) j = j % N; const c = L.cels[j]; if (c && j !== idx) draw(c, '#0fae5f', T.onion.next[k - 1]); }
  }
  x.globalAlpha = 1;
}
let tintC = null;
function tint() { if (!tintC || tintC.width !== P.w || tintC.height !== P.h) tintC = mk(P.w, P.h); return tintC; }

export function refresh(opts = {}) {
  P.frame = clamp(P.frame, 0, len() + 50);
  renderLayers(); renderOnion(); renderOverlay(); counters();
  if (!opts.noPanel) renderPanel();
}
const secs = (f) => (f / P.fps).toLocaleString('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: f / P.fps < 1 ? 2 : 1 }) + ' s';
const frames = (n) => `${n} ${n === 1 ? 'fotograma' : 'fotogramas'}`;
function counters() {
  const c = cur(), N = AL().cels.length;
  $('fDraw').textContent = c ? `${c.i + 1} / ${N}` : `– / ${N}`; $('fDraw').title = 'Dibujo actual';
  $('fTime').textContent = secs(len()); $('fTime').title = `Fotograma ${P.frame + 1} de ${len()}`;
  const fs = $('flipSlider'); fs.max = Math.max(0, len() - 1); fs.value = P.frame; fs.style.setProperty('--v', len() > 1 ? clamp(P.frame / (len() - 1), 0, 1) : 0);
  const zp = $('tZoomPct'); if (zp) zp.textContent = Math.round(view.s * 100) + '%';
  $('vpTag').textContent = `${Math.round(view.s * 100)}%` + (view.r ? ` · ${view.r}°` : '') + (view.m < 0 ? ' · espejo' : '');
  $('pIn').classList.toggle('on', P.inM != null); $('pOut').classList.toggle('on', P.outM != null);
}
const blankCache = new WeakMap();
function isBlankQuick(c) {
  if (blankCache.has(c)) return blankCache.get(c);
  // mira todos los píxeles: achicando la imagen se perdían las líneas finas
  const d = new Uint32Array(c.c.getContext('2d').getImageData(0, 0, c.c.width, c.c.height).data.buffer);
  let b = true; for (let i = 0; i < d.length; i++) if (d[i] >>> 24 > 8) { b = false; break; }
  blankCache.set(c, b); return b;
}

/* ============ vista: zoom, mover, girar, espejo ============ */
function applyView() {
  $('stage').style.transform = `translate(${view.x}px,${view.y}px) rotate(${view.r}deg) scale(${view.s * view.m},${view.s})`;
  renderOverlay(); counters();
}
export function fit() {
  const el = vp(); if (!el || !P) return; const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
  // la mesa ocupa toda la pantalla: el encuadre solo evita lo que tapan los paneles
  const R = el.getBoundingClientRect(), G = 6, cine = document.body.matches('.cine,.focus'), box = (id) => { const e = $(id), q = e && e.getBoundingClientRect(); return q && q.width && getComputedStyle(e).visibility !== 'hidden' ? q : null; };
  let it = G, ib = G, il = G, ir = G; const bt = box('bottom'); if (bt && bt.height) ib = R.bottom - bt.top + G;
  if (!cine) { const tp = box('toolbar') || box('topbar'); if (tp) it = tp.bottom - R.top + G; for (const id of ['railbox', 'pcbox']) { const q = box(id); if (!q) continue; if (q.left + q.width / 2 < R.left + R.width / 2) il = q.right - R.left + G; else ir = R.right - q.left + G; } }
  const aw = Math.max(50, w - il - ir), ah = Math.max(50, h - it - ib);
  view.s = Math.min(aw / P.w, ah / P.h) * 1; view.r = 0;
  placeWorldAt({ x: P.w / 2, y: P.h / 2 }, il + aw / 2, it + ah / 2); applyView(); $('tRotSel').value = '0';
}
function toWorld(cx, cy) {
  const r = vp().getBoundingClientRect(); const dx = cx - r.left - view.x, dy = cy - r.top - view.y;
  const a = view.r * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
  return { x: (dx * co + dy * si) / (view.s * view.m), y: (-dx * si + dy * co) / view.s };
}
function toScreen(w) {
  const a = view.r * Math.PI / 180, co = Math.cos(a), si = Math.sin(a); const px = w.x * view.s * view.m, py = w.y * view.s;
  return { x: view.x + px * co - py * si, y: view.y + px * si + py * co };
}
function placeWorldAt(w, mx, my) {
  const a = view.r * Math.PI / 180, co = Math.cos(a), si = Math.sin(a); const px = w.x * view.s * view.m, py = w.y * view.s;
  view.x = mx - (px * co - py * si); view.y = my - (px * si + py * co);
}
function zoomAt(f, cx, cy) { const r = vp().getBoundingClientRect(); const w = toWorld(cx, cy); view.s = clamp(view.s * f, 0.03, 16); placeWorldAt(w, cx - r.left, cy - r.top); applyView(); }
function zoomCenter(f) { const r = vp().getBoundingClientRect(); zoomAt(f, r.left + r.width / 2, r.top + r.height / 2); }
function rotateTo(deg) { const r = vp().getBoundingClientRect(); const cx = r.width / 2, cy = r.height / 2; const w = toWorld(r.left + cx, r.top + cy); view.r = ((deg + 540) % 360) - 180; placeWorldAt(w, cx, cy); applyView(); $('tRotSel').value = String(Math.round(view.r / 15) * 15); }
function mirror() { const r = vp().getBoundingClientRect(); const cx = r.width / 2, cy = r.height / 2; const w = toWorld(r.left + cx, r.top + cy); view.m *= -1; placeWorldAt(w, cx, cy); applyView(); $('tMirror').classList.toggle('on', view.m < 0); }

/* ============ capa superior: guías, lazo, selección ============ */
function renderOverlay() {
  if (!cOver) return; const el = vp(); const dpr = devicePixelRatio || 1;
  const W = el.clientWidth, H = el.clientHeight;
  if (cOver.width !== Math.round(W * dpr) || cOver.height !== Math.round(H * dpr)) { cOver.width = Math.round(W * dpr); cOver.height = Math.round(H * dpr); }
  const x = cOver.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cOver.width, cOver.height);
  const a = view.r * Math.PI / 180;
  x.setTransform(dpr, 0, 0, dpr, 0, 0); x.translate(view.x, view.y); x.rotate(a); x.scale(view.s * view.m, view.s);
  const px = 1 / view.s;
  const G = T.guides || {};
  if (!playing && (G.thirds || G.grid || G.safe || G.center || G.pegs)) {
    x.lineWidth = px; x.setLineDash([]);
    if (G.grid) { x.strokeStyle = '#0a9e7840'; const n = G.gridN || 8, st = P.w / n; x.beginPath(); for (let gx = st; gx < P.w - 1; gx += st) { x.moveTo(gx, 0); x.lineTo(gx, P.h); } for (let gy = st; gy < P.h - 1; gy += st) { x.moveTo(0, gy); x.lineTo(P.w, gy); } x.stroke(); }
    if (G.thirds) { // regla de los tercios
      x.strokeStyle = '#0a9e78cc'; x.lineWidth = 1.5 * px; x.beginPath();
      for (const k of [1, 2]) { x.moveTo(P.w * k / 3, 0); x.lineTo(P.w * k / 3, P.h); x.moveTo(0, P.h * k / 3); x.lineTo(P.w, P.h * k / 3); }
      x.stroke(); x.fillStyle = '#0a9e78';
      for (const a of [1, 2]) for (const b of [1, 2]) { x.beginPath(); x.arc(P.w * a / 3, P.h * b / 3, 5 * px, 0, 6.28); x.fill(); }
      x.lineWidth = px;
    }
    if (G.safe) { x.strokeStyle = '#0a9e78aa'; x.setLineDash([6 * px, 6 * px]); for (const k of [0.9, 0.8]) x.strokeRect(P.w * (1 - k) / 2, P.h * (1 - k) / 2, P.w * k, P.h * k); x.setLineDash([]); }
    if (G.center) { x.strokeStyle = '#0a9e78aa'; const cx = P.w / 2, cy = P.h / 2, r = Math.min(P.w, P.h) * 0.03; x.beginPath(); x.moveTo(cx - r * 2, cy); x.lineTo(cx + r * 2, cy); x.moveTo(cx, cy - r * 2); x.lineTo(cx, cy + r * 2); x.stroke(); x.beginPath(); x.arc(cx, cy, r, 0, 6.28); x.stroke(); }
    if (G.pegs) { x.fillStyle = '#0a9e7855'; const cx = P.w / 2, ph = P.h * 0.025, pw = P.w * 0.05; x.beginPath(); x.arc(cx, ph * 1.5, ph * 0.7, 0, 6.28); x.fill(); x.beginPath(); x.roundRect?.(cx - pw * 3, ph, pw, ph, ph / 2); x.roundRect?.(cx + pw * 2, ph, pw, ph, ph / 2); x.fill(); }
  }
  if (lasso && lasso.pts.length > 1) {
    x.lineWidth = 1.5 * px; x.setLineDash([5 * px, 4 * px]); x.strokeStyle = '#0a9e78';
    x.beginPath(); lasso.pts.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); x.closePath(); x.stroke();
    x.fillStyle = '#0a9e7818'; x.fill(); x.setLineDash([]);
  }
  if (float) {
    const F = float;
    x.save(); x.translate(F.cx, F.cy); x.rotate(F.rot); x.scale(F.sx, F.sy);
    x.globalAlpha = 1; x.drawImage(F.c, -F.w / 2, -F.h / 2);
    x.restore();
    x.save(); x.translate(F.cx, F.cy); x.rotate(F.rot);
    const hw = Math.abs(F.w * F.sx) / 2, hh = Math.abs(F.h * F.sy) / 2;
    x.strokeStyle = '#0a9e78'; x.lineWidth = 1.5 * px; x.setLineDash([6 * px, 4 * px]); x.strokeRect(-hw, -hh, hw * 2, hh * 2); x.setLineDash([]);
    x.beginPath(); x.moveTo(0, -hh); x.lineTo(0, -hh - 34 * px); x.stroke();
    const hs = 9 * px;
    for (const [u, v] of handlePts(hw, hh)) { x.fillStyle = '#fff'; x.beginPath(); x.rect(u - hs / 2 * 1.2, v - hs / 2 * 1.2, hs * 1.2, hs * 1.2); x.fill(); x.stroke(); }
    x.fillStyle = '#0a9e78'; x.beginPath(); x.arc(0, -hh - 34 * px, 8 * px, 0, 6.28); x.fill();
    x.restore();
  }
}
const handlePts = (hw, hh) => [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh], [0, -hh], [hw, 0], [0, hh], [-hw, 0]];

/* ============ deshacer ============ */
function snapStruct() { return { t: 'st', al: P.al, frame: P.frame, layers: P.layers.map((L) => ({ L, name: L.name, visible: L.visible, opacity: L.opacity, locked: L.locked, cels: L.cels.map((c) => ({ c, hold: c.hold, label: c.label })) })) }; }
function restoreStruct(s) { P.layers = s.layers.map((l) => { Object.assign(l.L, { name: l.name, visible: l.visible, opacity: l.opacity, locked: l.locked }); l.L.cels = l.cels.map((x) => { x.c.hold = x.hold; x.c.label = x.label; x.c.dirty = true; return x.c; }); return l.L; }); P.al = clamp(s.al, 0, P.layers.length - 1); P.frame = s.frame; }
export function pushStruct() { undoS.push(snapStruct()); trimUndo(); redoS.length = 0; updUndo(); }
function pushPx(cel) { undoS.push({ t: 'px', cel, d: cel.c.getContext('2d').getImageData(0, 0, P.w, P.h) }); trimUndo(); redoS.length = 0; updUndo(); }
function trimUndo() { let px = 0; for (let i = undoS.length - 1; i >= 0; i--) if (undoS[i].t === 'px' && ++px > maxPx) { undoS.splice(i, 1); } if (undoS.length > 80) undoS.shift(); }
function applyEntry(e, to) {
  if (e.t === 'px') { const x = e.cel.c.getContext('2d'); to.push({ t: 'px', cel: e.cel, d: x.getImageData(0, 0, P.w, P.h) }); x.putImageData(e.d, 0, 0); touched(e.cel, true); }
  else { to.push(snapStruct()); restoreStruct(e); }
  refresh(); dirty(); updUndo();
}
export function undo() { if (float) return cancelFloat(); stop(); const e = undoS.pop(); if (e) applyEntry(e, redoS); }
export function redo() { stop(); const e = redoS.pop(); if (e) applyEntry(e, undoS); }
function updUndo() { $('tUndo').disabled = !undoS.length && !float; $('tRedo').disabled = !redoS.length; }

/* ============ miniaturas ============ */
function thumb(cel) {
  let t = thumbs.get(cel); if (!t) { t = mk(120, Math.round(120 * P.h / P.w)); thumbs.set(cel, t); drawThumb(cel, t); }
  return t;
}
function drawThumb(cel, t = thumbs.get(cel)) { if (!t) return; const x = t.getContext('2d'); x.clearRect(0, 0, t.width, t.height); x.drawImage(cel.c, 0, 0, t.width, t.height); }
function touched(cel, quiet) {
  if (isEt()) { const i = AL().cels.indexOf(cel) >= 0 ? AL().cels.indexOf(cel) : P.layers.reduce((r, L) => (r >= 0 ? r : L.cels.indexOf(cel)), -1); requestAnimationFrame(() => document.querySelectorAll(`canvas[data-idx="${i}"]`).forEach((t) => compositeIdx(t.getContext('2d'), i, t.width, t.height))); } cel.dirty = true; cel.v = Math.random().toString(36).slice(2, 10) + Date.now().toString(36); cel._drawn = true; blankCache.delete(cel); drawThumb(cel); document.querySelectorAll(`canvas[data-cel="${cel.id}"]`).forEach((c) => { const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.drawImage(cel.c, 0, 0, c.width, c.height); }); if (!quiet) dirty(); }

/* ============ asegurar un dibujo donde se va a pintar ============ */
function ensureCel() {
  const L = AL(); if (L.locked) { toast('Está bloqueado'); return null; }
  const c = cur(); if (c) return c.cel;
  pushStruct();
  for (const K of linked()) {
    if (PR.celAt(K, P.frame)) continue;
    const ll = PR.layerLen(K);
    if (K.cels.length && P.frame > ll) K.cels[K.cels.length - 1].hold += P.frame - ll;
    else if (!K.cels.length && P.frame > 0) { const pad = PR.newCel(P); pad.hold = P.frame; K.cels.push(pad); }
    K.cels.push(PR.newCel(P));
  }
  refresh(); return curCel();
}
// dibujo de otra etapa en el mismo momento (lo crea si falta)
function stageCel(kind) {
  const L = stageLayer(kind); if (!L) return null;
  let c = PR.celAt(L, P.frame); if (c) return c.cel;
  ensureCel(); c = PR.celAt(L, P.frame); return c ? c.cel : null;
}

/* ============ lápiz, dedos y mouse ============ */
const pts = new Map();
let stroke = null, gest = null, pan = null, holdT = 0, tapInfo = null;

function pressure(e) {
  if (e.pointerType === 'pen') { const p = e.pressure || 0.5; return clamp(Math.pow(p, S.curve), 0.02, 1); }
  if (e.pointerType === 'mouse' && S.mouseSpeed && stroke) { const v = Math.hypot(e.movementX || 0, e.movementY || 0); return clamp(1 - v / 40, 0.15, 1); }
  return 0.55;
}
let penSeen = false;
function drawsWith(e) {
  if (['pan', 'zoom'].includes(T.tool)) return false;
  if (e.pointerType === 'pen') { penSeen = true; return true; }
  if (e.pointerType === 'mouse') return true;
  // con un lápiz activo, el dedo solo mueve el lienzo (así la palma no raya)
  return !(S.penOnly || (S.autoPalm && penSeen));
}
const TOUCH_EV = 'ontouchstart' in window;
let tg = null, tgBlock = false;
function onDown(e) {
  if (e.target.closest('button,.floatbar,.pcb')) return;
  if (e.button === 1 || (e.button === 0 && e.altKey && e.pointerType === 'mouse')) { pan = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }; vp().setPointerCapture(e.pointerId); return; }
  if (e.button === 2) return;
  if (playing) stop();
  if (e.pointerType === 'touch' && (tg || tgBlock)) return;
  vp().setPointerCapture?.(e.pointerId);
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.pointerType, t0: performance.now() });
  const touches = [...pts.values()].filter((p) => p.t === 'touch');
  if (e.pointerType === 'touch' && touches.length >= 2) {
    if (TOUCH_EV) return; // los dos dedos los maneja el gesto táctil
    if (stroke && stroke.touch) endStroke(true);
    if (lasso && lasso.touch) lasso = null;
    pan = null; startGesture(touches.length); return;
  }
  if (float && !stroke) { if (floatDown(e)) return; }
  if (!drawsWith(e)) { pan = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, zoom: T.tool === 'zoom', s0: view.s, w: toWorld(e.clientX, e.clientY) }; return; }
  const w = toWorld(e.clientX, e.clientY);
  switch (T.tool) {
    case 'fill': return fillAt(w);
    case 'picker': return pickAt(w);
    case 'lasso': lasso = { pts: [w], id: e.pointerId, touch: e.pointerType === 'touch' }; return;
    case 'lassofill': lasso = { pts: [w], id: e.pointerId, touch: e.pointerType === 'touch', fill: true }; return;
    case 'text': return textAt(w);
    case 'transform': return startTransform();
    default: return startStroke(e, w);
  }
}
function onMove(e) {
  cursorAt(e);
  if (pan && pan.id === e.pointerId) {
    if (pan.zoom) { const f = Math.exp((e.clientX - pan.x) / 200); view.s = clamp(pan.s0 * f, 0.03, 16); const r = vp().getBoundingClientRect(); placeWorldAt(pan.w, pan.x - r.left, pan.y - r.top); applyView(); }
    else { view.x = pan.vx + e.clientX - pan.x; view.y = pan.vy + e.clientY - pan.y; applyView(); }
    return;
  }
  if (!pts.has(e.pointerId)) return;
  if (e.pointerType === 'touch' && tg) return;
  pts.set(e.pointerId, { ...pts.get(e.pointerId), x: e.clientX, y: e.clientY });
  if (gest) return moveGesture();
  if (float && float.drag && float.drag.id === e.pointerId) return floatMove(e);
  if (lasso && lasso.id === e.pointerId) { const w = toWorld(e.clientX, e.clientY); const l = lasso.pts[lasso.pts.length - 1]; if (Math.hypot(w.x - l.x, w.y - l.y) * view.s > 3) { lasso.pts.push(w); renderOverlay(); } return; }
  if (stroke && stroke.id === e.pointerId) moveStroke(e);
}
function onUp(e) {
  const p = pts.get(e.pointerId); pts.delete(e.pointerId);
  if (pan && pan.id === e.pointerId) { if (pan.zoom && Math.abs(e.clientX - pan.x) < 4) zoomAt(e.shiftKey || e.altKey ? 0.7 : 1.4, e.clientX, e.clientY); pan = null; return; }
  if (gest) {
    if (tapInfo && performance.now() - tapInfo.t0 < 280 && !tapInfo.moved && S.twoTapUndo && pts.size === 0) { tapInfo.n >= 3 ? redo() : undo(); }
    if ([...pts.values()].filter((q) => q.t === 'touch').length < 2) { gest = null; if (!pts.size) tapInfo = null; }
    return;
  }
  if (float && float.drag && float.drag.id === e.pointerId) { float.drag = null; return; }
  if (lasso && lasso.id === e.pointerId) { finishLasso(); return; }
  if (stroke && stroke.id === e.pointerId) endStroke(e.type === 'pointercancel');
}
function touchInfo(e) {
  const a = e.touches[0], b = e.touches[1];
  return { mx: (a.clientX + b.clientX) / 2, my: (a.clientY + b.clientY) / 2, d: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY) || 1, ang: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) };
}
function tStart(e) {
  if (e.target.closest('button,.floatbar,.pcb')) return;
  if (e.touches.length < 2) return;
  e.preventDefault();
  if (stroke && stroke.touch) endStroke(true);
  if (lasso && lasso.touch) { lasso = null; renderOverlay(); }
  if (pan) pan = null;
  for (const [id, p] of [...pts]) if (p.t === 'touch') pts.delete(id);
  const i = touchInfo(e); const r = vp().getBoundingClientRect();
  tg = { ...i, r, s0: view.s, r0: view.r, w: toWorld(i.mx, i.my), t0: tg ? tg.t0 : performance.now(), n: Math.max(e.touches.length, tg ? tg.n : 0), moved: tg ? tg.moved : false, m0: { x: i.mx, y: i.my } };
  tgBlock = true;
}
function tMove(e) {
  if (!tg || e.touches.length < 2) return;
  e.preventDefault();
  const i = touchInfo(e); tg.n = Math.max(tg.n, e.touches.length);
  if (Math.hypot(i.mx - tg.m0.x, i.my - tg.m0.y) > 10 || Math.abs(i.d - tg.d) > 14) tg.moved = true;
  view.s = clamp(tg.s0 * i.d / tg.d, 0.03, 16);
  if (S.twoFingerRotate) { let deg = tg.r0 + (i.ang - tg.ang) * 180 / Math.PI; const near = Math.round(deg / 90) * 90; if (Math.abs(deg - near) < 4) deg = near; view.r = ((deg + 540) % 360) - 180; }
  placeWorldAt(tg.w, i.mx - tg.r.left, i.my - tg.r.top); applyView();
}
function tEnd(e) {
  if (!tg) { if (!e.touches.length) tgBlock = false; return; }
  if (e.touches.length >= 2) { tStart(e); return; }
  if (!e.touches.length) {
    if (!tg.moved && performance.now() - tg.t0 < 320 && S.twoTapUndo) { tg.n >= 3 ? redo() : undo(); toast(tg.n >= 3 ? 'Rehacer' : 'Deshacer', 700); }
    tg = null; tgBlock = false;
    const sel = $('tRotSel'); if (sel) sel.value = String(Math.round(view.r / 15) * 15);
  }
}
function startGesture(n) {
  const t = [...pts.values()].filter((p) => p.t === 'touch'); const [a, b] = t; const r = vp().getBoundingClientRect();
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  gest = { d0: Math.hypot(b.x - a.x, b.y - a.y) || 1, a0: Math.atan2(b.y - a.y, b.x - a.x), r0: view.r, s0: view.s, w: toWorld(mx, my), r, mx, my };
  tapInfo = { t0: performance.now(), n, moved: false, mx, my };
}
function moveGesture() {
  const t = [...pts.values()].filter((p) => p.t === 'touch'); if (t.length < 2) return; const [a, b] = t;
  if (tapInfo) { tapInfo.n = Math.max(tapInfo.n, t.length); }
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (tapInfo && (Math.abs(mx - tapInfo.mx) > 10 || Math.abs(my - tapInfo.my) > 10 || Math.abs(d - gest.d0) > 14)) tapInfo.moved = true;
  view.s = clamp(gest.s0 * d / gest.d0, 0.03, 16);
  if (S.twoFingerRotate) { const da = (Math.atan2(b.y - a.y, b.x - a.x) - gest.a0) * 180 / Math.PI; view.r = gest.r0 + da; }
  placeWorldAt(gest.w, mx - gest.r.left, my - gest.r.top); applyView();
}
function cursorAt(e) {
  const c = $('brushCursor');
  if (e.pointerType === 'touch' || !['brush', 'eraser'].includes(T.tool) || playing) { c.style.display = 'none'; return; }
  const r = vp().getBoundingClientRect(); const d = Math.max(3, sizeOf() * view.s * (T.tool === 'eraser' ? 1.5 : 1));
  c.style.display = 'block'; c.style.width = c.style.height = d + 'px'; c.style.left = (e.clientX - r.left) + 'px'; c.style.top = (e.clientY - r.top) + 'px';
}

/* ---------- trazo ---------- */
function stState(erase) { return { b: brush(), color: T.color, size: sizeOf(), erase, pSize: T.pSize, pOp: T.pOp && !erase }; }
function startStroke(e, w) {
  const cel = ensureCel(); if (!cel) return;
  const erase = T.tool === 'eraser';
  pushPx(cel);
  const p = pressure(e);
  stroke = { cel, id: e.pointerId, touch: e.pointerType === 'touch', erase, st: stState(erase), raw: [{ ...w, p }], last: { ...w, p }, sm: { ...w }, straight: T.straight || e.shiftKey, shape: null, holdAt: { x: e.clientX, y: e.clientY }, base: undoS[undoS.length - 1].d };
  if (isNib()) { stroke.pen = e.pointerType === 'pen'; if (!stroke.straight) stroke.last.p = stroke.raw[0].p = p * 0.25; }
  vp().classList.add('drawing');
  sctx.clearRect(0, 0, P.w, P.h);
  cStroke.style.opacity = erase ? 1 : opOf() / 100;
  if (!stroke.straight) dab(target(), stroke.st, stroke.last);
  armHold(e);
}
const isNib = () => stroke && !stroke.erase && stroke.st.b.kind === 'nib';
const target = () => (stroke.erase ? stroke.cel.c.getContext('2d') : sctx);
function armHold(e) {
  clearTimeout(holdT);
  if (!T.shapes || !stroke) return;
  holdT = setTimeout(() => { if (stroke && !stroke.shape && stroke.raw.length > 4) snapShape(); }, S.shapeHold);
}
function moveStroke(e) {
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : []; const list = evs.length ? evs : [e];
  if (stroke.shape) { return adjustShape(e); }
  const moved = Math.hypot(e.clientX - stroke.holdAt.x, e.clientY - stroke.holdAt.y);
  if (moved > 4) { stroke.holdAt = { x: e.clientX, y: e.clientY }; armHold(e); }
  if (stroke.straight || e.shiftKey) {
    stroke.straight = true; const w = toWorld(e.clientX, e.clientY); stroke.end = { ...w, p: pressure(e) };
    redrawPts([{ ...stroke.raw[0] }, ...densify(stroke.raw[0], stroke.end)], false); return;
  }
  const k = clamp(T.smooth / 100, 0, 0.95) * 0.9; const x = target();
  for (const ev of list) {
    const w = toWorld(ev.clientX, ev.clientY); let p = pressure(ev), kp = 0.5;
    // plumilla sin lápiz con presión (dedo o mouse): lento = grueso, rápido = fino
    if (isNib() && !stroke.pen) { const dt = Math.max(1, ev.timeStamp - (stroke.tm || ev.timeStamp - 16)); const v = Math.hypot(ev.clientX - (stroke.px ?? ev.clientX), ev.clientY - (stroke.py ?? ev.clientY)) / dt; stroke.tm = ev.timeStamp; stroke.px = ev.clientX; stroke.py = ev.clientY; p = clamp(0.95 - v / 2.2, 0.2, 0.9); kp = 0.12; }
    stroke.sm.x += (w.x - stroke.sm.x) * (1 - k); stroke.sm.y += (w.y - stroke.sm.y) * (1 - k);
    const np = { x: stroke.sm.x, y: stroke.sm.y, p: stroke.last.p + (p - stroke.last.p) * kp };
    seg(x, stroke.st, stroke.last, np); stroke.last = np; stroke.raw.push(np);
  }
}
function densify(a, b) { const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3)); const r = []; for (let i = 1; i <= n; i++) r.push({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n, p: a.p + (b.p - a.p) * i / n }); return r; }
function redrawPts(list, closed) {
  if (stroke.erase) stroke.cel.c.getContext('2d').putImageData(stroke.base, 0, 0); else sctx.clearRect(0, 0, P.w, P.h);
  drawPath(target(), stroke.st, list, closed);
}
function snapShape() {
  const s = recognize(stroke.raw, 6 / view.s); if (!s) return;
  const avgP = stroke.raw.reduce((t, q) => t + q.p, 0) / stroke.raw.length;
  stroke.shape = s; stroke.shapeP = avgP; stroke.k = 1;
  const last = [...pts.values()].find(() => true);
  const c = shapeCenter(s); stroke.d0 = null; stroke.c = c;
  redrawPts(shapePoints(s, 1, avgP), false);
  const tag = $('shapeTag'); tag.textContent = s.label + ' · sigue presionando para ajustar'; tag.classList.remove('hide');
  navigator.vibrate?.(15);
}
function adjustShape(e) {
  const w = toWorld(e.clientX, e.clientY);
  if (stroke.shape.type === 'line') { stroke.shape.b = w; redrawPts(shapePoints(stroke.shape, 1, stroke.shapeP), false); return; }
  const d = Math.hypot(w.x - stroke.c.x, w.y - stroke.c.y);
  if (stroke.d0 == null) { stroke.d0 = d || 1; return; }
  stroke.k = clamp(d / stroke.d0, 0.1, 10); redrawPts(shapePoints(stroke.shape, stroke.k, stroke.shapeP), false);
}
function endStroke(cancel) {
  clearTimeout(holdT); $('shapeTag').classList.add('hide'); vp().classList.remove('drawing');
  if (!cancel && isNib() && !stroke.pen && !stroke.shape && !stroke.straight && stroke.raw.length > 4) { // la punta sale fina
    const r = stroke.raw.map((q) => ({ ...q })); const len0 = Math.max(12, stroke.st.size * 4); let d = 0;
    for (let i = r.length - 1; i > 0 && d < len0; i--) { r[i].p *= d / len0; d += Math.hypot(r[i].x - r[i - 1].x, r[i].y - r[i - 1].y); }
    redrawPts(r, false);
  }
  const s = stroke; stroke = null; if (!s) return;
  if (cancel) { s.cel.c.getContext('2d').putImageData(s.base, 0, 0); undoS.pop(); updUndo(); sctx.clearRect(0, 0, P.w, P.h); return; }
  if (!s.erase) { const x = s.cel.c.getContext('2d'); x.save(); x.globalAlpha = opOf() / 100; x.drawImage(cStroke, 0, 0); x.restore(); }
  sctx.clearRect(0, 0, P.w, P.h);
  touched(s.cel);
  if (!s.erase) { T.recent = [T.color, ...T.recent.filter((c) => c !== T.color)].slice(0, 10); saveT(); }
}

/* ---------- relleno con cierre de huecos ---------- */
function fillAt(w) {
  if (isEt()) return fillStage(w);
  const cel = ensureCel(); if (!cel) return; const sx = Math.floor(w.x), sy = Math.floor(w.y);
  if (sx < 0 || sy < 0 || sx >= P.w || sy >= P.h) return;
  pushPx(cel);
  const W = P.w, H = P.h, x = cel.c.getContext('2d'), img = x.getImageData(0, 0, W, H), d = img.data;
  const hex = T.color.replace('#', ''); const fc = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)); const fa = (T.fillOp ?? 100) / 100;
  const i0 = (sy * W + sx) * 4; const t = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]]; const tol = T.fillTol * 3;
  // barrera = líneas (y huecos cerrados con un engrosado)
  const bar = new Uint8Array(W * H);
  const clearSeed = t[3] < 30; const aLim = 18 + T.fillTol * 0.6;
  for (let k = 0, j = 0; k < W * H; k++, j += 4) {
    if (clearSeed) { if (d[j + 3] > aLim) bar[k] = 1; continue; } // zona vacía: cualquier trazo es borde
    const diff = Math.abs(d[j] - t[0]) + Math.abs(d[j + 1] - t[1]) + Math.abs(d[j + 2] - t[2]) + Math.abs(d[j + 3] - t[3]) * 3; if (diff > tol) bar[k] = 1;
  }
  const gap = T.fillGap | 0; let barG = bar;
  if (gap > 0) { barG = dilate(bar, W, H, gap); if (barG[sy * W + sx]) barG = bar; }
  const reg = new Uint8Array(W * H); const st = [sx, sy];
  while (st.length) {
    const y = st.pop(); let xx = st.pop(); let j = y * W + xx;
    while (xx >= 0 && !reg[j] && !barG[j]) { xx--; j--; } xx++; j++;
    let up = false, dn = false;
    while (xx < W && !reg[j] && !barG[j]) {
      reg[j] = 1;
      if (y > 0) { const u = j - W; if (!reg[u] && !barG[u]) { if (!up) { st.push(xx, y - 1); up = true; } } else up = false; }
      if (y < H - 1) { const v = j + W; if (!reg[v] && !barG[v]) { if (!dn) { st.push(xx, y + 1); dn = true; } } else dn = false; }
      xx++; j++;
    }
  }
  // si se cerraron huecos, la zona vuelve a crecer hasta tocar la línea
  const grow = dilate(reg, W, H, gap + 1);
  let count = 0;
  for (let k = 0; k < W * H; k++) {
    if (!grow[k]) continue; const j = k * 4; const ba = d[j + 3] / 255;
    if (!reg[k] && bar[k] && ba > 0.85) continue;
    if (!reg[k] && !bar[k] && gap === 0) continue;
    count++;
    if (T.fillBehind) { const na = ba + fa * (1 - ba); for (let c = 0; c < 3; c++) d[j + c] = (d[j + c] * ba + fc[c] * fa * (1 - ba)) / (na || 1); d[j + 3] = na * 255; }
    else { const na = fa + ba * (1 - fa); for (let c = 0; c < 3; c++) d[j + c] = (fc[c] * fa + d[j + c] * ba * (1 - fa)) / (na || 1); d[j + 3] = na * 255; }
  }
  if (!count) { undoS.pop(); updUndo(); return; }
  x.putImageData(img, 0, 0); touched(cel);
}
// Sin capas: el bote mira las líneas (Línea y, si quieres, Boceto) y pinta en Color, por debajo de la línea
function fillStage(w) {
  const W = P.w, H = P.h; let sx = Math.floor(w.x), sy = Math.floor(w.y); if (sx < 0 || sy < 0 || sx >= W || sy >= H) return;
  const col = stageCel('color'); if (!col) return; const bar = lineBar(cur().i);
  if (bar[sy * W + sx]) { // cayó sobre la línea: busca la zona más cercana
    let best = null; const m = Math.ceil(10 / Math.min(1, view.s)); for (let dy = -m; dy <= m; dy++) for (let dx = -m; dx <= m; dx++) { const x = sx + dx, y = sy + dy; if (x < 0 || y < 0 || x >= W || y >= H || bar[y * W + x]) continue; const d = dx * dx + dy * dy; if (!best || d < best[0]) best = [d, x, y]; }
    if (!best) return toast('Toca dentro de una zona, no sobre la línea'); [, sx, sy] = best;
  }
  const gap = T.fillGap | 0; let barG = gap > 0 ? dilate(bar, W, H, gap) : bar; if (barG[sy * W + sx]) barG = bar;
  const mask = floodRegion(barG, W, H, sx, sy);
  // la zona real (sin pasar al otro lado de la línea) + debajo de la línea, para que no queden bordes blancos
  if (gap > 0) { const reg2 = floodRegion(bar, W, H, sx, sy), near = dilate(mask, W, H, gap + 1); for (let k = 0; k < W * H; k++) if (reg2[k] && near[k]) mask[k] = 1; }
  const under = dilate(mask, W, H, 2); for (let k = 0; k < W * H; k++) if (under[k] && bar[k]) mask[k] = 1;
  pushPx(col);
  const x = col.c.getContext('2d'), img = x.getImageData(0, 0, W, H), d = img.data;
  const hex = T.color.replace('#', ''); const fc = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)); const fa = (T.fillOp ?? 100) / 100;
  let n = 0;
  for (let k = 0, j = 0; k < W * H; k++, j += 4) { if (!mask[k]) continue; n++; const ba = d[j + 3] / 255, na = fa + ba * (1 - fa); for (let c = 0; c < 3; c++) d[j + c] = (fc[c] * fa + d[j + c] * ba * (1 - fa)) / (na || 1); d[j + 3] = na * 255; }
  if (!n) { undoS.pop(); updUndo(); return; }
  x.putImageData(img, 0, 0); touched(col); refresh({ noPanel: true });
}
// líneas del dibujo i que sirven de borde para el color
function lineBar(i) {
  const W = P.w, H = P.h, bx = mk(W, H).getContext('2d', { willReadFrequently: true }); const ln = stageLayer('linea').cels[i], sk = stageLayer('boceto').cels[i]; const hasLn = ln && !isBlankQuick(ln);
  if (hasLn) bx.drawImage(ln.c, 0, 0); if (sk && (T.fillSketch || !hasLn)) bx.drawImage(sk.c, 0, 0);
  const d = bx.getImageData(0, 0, W, H).data, lim = 18 + T.fillTol * 0.6, bar = new Uint8Array(W * H); for (let k = 0, j = 3; k < W * H; k++, j += 4) if (d[j] > lim) bar[k] = 1; return bar;
}
/* ---------- pintar los demás dibujos con los colores de este ---------- */
// ¿tiene líneas el dibujo i?
const inkOf = (i) => { const c = (isEt() ? ['boceto', 'linea'].map((k) => stageLayer(k)) : [AL()]).map((L) => L?.cels[i]).filter(Boolean); return c.length && !c.every(isBlankQuick) ? c.map((x) => x.c) : null; };
function paintOthersBox() {
  const c = cur(), CO = stageLayer('color'), N = CO.cels.length; if (!c) return;
  if (!CO.cels[c.i] || isBlankQuick(CO.cels[c.i])) return toast('Primero pinta este dibujo. Después llevo sus colores a los demás.', 3500);
  if (N < 2) return toast('Todavía no hay otros dibujos');
  const b = modal(`<h2>Pintar los demás dibujos</h2><p>Lleva los colores del dibujo ${c.i + 1} a los otros, buscando las mismas zonas. Funciona mejor con líneas cerradas y dibujos parecidos entre sí. Se deshace con un solo toque.</p>
    <label class="fld">¿Cuáles?<select id="poW">${c.i < N - 1 ? '<option value="next">Los que siguen</option>' : ''}<option value="all">Todos</option></select></label>
    <label class="chk"><input type="checkbox" id="poR"> Reemplazar el color de los que ya están pintados</label>
    <div class="bar hide" id="poB"><i></i></div><p class="small mute" id="poM" style="margin-top:8px"></p>
    <div class="mbtns"><button data-close>Cancelar</button><button class="primary" id="poGo">${ico('fill')}Pintar</button></div>`);
  b.querySelector('#poGo').onclick = async () => {
    const all = $('poW').value === 'all', rep = $('poR').checked, src = c.i; const list = []; for (let i = src + 1; i < N; i++) list.push(i); if (all) for (let i = src - 1; i >= 0; i--) list.push(i);
    b.querySelector('#poGo').disabled = true; b.querySelector('#poB').classList.remove('hide'); const W = P.w, H = P.h, gap = Math.max(1, T.fillGap | 0); stop(); commitFloat(); const made = []; let doubt = [];
    const load = (i, g = gap) => { const bar = lineBar(i); return { gap: g,  bar, G: regions(dilate(bar, W, H, g), W, H) }; };
    const px = (cel) => cel.c.getContext('2d').getImageData(0, 0, W, H).data;
    const first = load(src); readColors(first.G, px(CO.cels[src])); const need = first.G.R.filter((r) => r && r.col).length; let prev = first;
    for (let k = 0; k < list.length; k++) {
      const i = list[k]; if (!document.body.contains(b)) return; // cancelado: no se cambió nada
      $('poM').textContent = `Dibujo ${i + 1}…`; await sleep(0); if (i === src - 1) prev = first;
      const old = CO.cels[i], own = old && !isBlankQuick(old); if (inkOf(i)) { let t = load(i);
        if (own && !rep) { readColors(t.G, px(old)); prev = t; } else {
          let n = matchColors(prev.G, prev.bar, t.G, t.bar);
          for (const g of [gap + 3, gap + 7]) if (n < need) { const t2 = load(i, g), n2 = matchColors(prev.G, prev.bar, t2.G, t2.bar); if (n2 > n) { t = t2; n = n2; } } // líneas con huecos: prueba cerrándolas más
          if (n < need) doubt.push(i + 1);
          if (n >= need || n > 1) { const cel = PR.newCel(P); if (old) { cel.hold = old.hold; cel.label = old.label; } paintRegions(cel.c, t.G, t.bar, t.gap); cel._drawn = true; made.push([i, cel]); prev = t; } } }
      b.querySelector('#poB i').style.width = (k + 1) / list.length * 100 + '%';
    }
    if (!document.body.contains(b)) return; closeModal(); if (!made.length) return toast(doubt.length ? 'No encontré las mismas zonas en los otros dibujos. Revisa que las líneas estén cerradas.' : 'Los demás dibujos ya tienen color', 3500);
    pushStruct(); made.forEach(([i, cel]) => (CO.cels[i] = cel)); refresh(); dirty();
    doubt.sort((x, y) => x - y); toast(`Pinté ${made.length} ${made.length === 1 ? 'dibujo' : 'dibujos'}.` + (doubt.length ? ` Revisa: ${doubt.slice(0, 8).join(', ')}${doubt.length > 8 ? '…' : ''} (les falta alguna zona)` : ''), 5000);
  };
}
function paintRegions(cv, G, bar, gap) { // pinta cada zona y la hace crecer hasta quedar debajo de la línea
  const { W, H } = G, own = new Int32Array(W * H); let edge = []; for (let k = 0; k < W * H; k++) { own[k] = G.lab[k]; if (own[k]) edge.push(k); }
  const deep = new Uint8Array(W * H); for (let r = 0; r < gap + 3 && edge.length; r++) { const nx = []; for (const k of edge) { const x = k % W; for (const q of [x ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) { if (q < 0 || q >= W * H || own[q]) continue; const dd = bar[q] ? deep[k] + 1 : 0; if (dd > 2 || (deep[k] && !bar[q])) continue; own[q] = own[k]; deep[q] = dd; nx.push(q); } } edge = nx; }
  const im = new ImageData(W, H), d = im.data; for (let k = 0; k < W * H; k++) { const c = own[k] && G.R[own[k]].col; if (c) { d[k * 4] = c[0]; d[k * 4 + 1] = c[1]; d[k * 4 + 2] = c[2]; d[k * 4 + 3] = c[3]; } }
  cv.getContext('2d').putImageData(im, 0, 0);
}
/* ---------- color rápido: arrastra el color y suéltalo en una zona ---------- */
function dragColor(el) {
  if (el.dataset.dc) return; el.dataset.dc = 1; el.style.touchAction = 'none'; let d = null, g = null, dropT = -1e9;
  el.addEventListener('click', (e) => { if (performance.now() - dropT < 350) { e.stopImmediatePropagation(); e.preventDefault(); } }, true); // soltar el color no abre la paleta
  el.addEventListener('pointerdown', (e) => { if (e.button) return; d = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => {
    if (!d) return; if (!g) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10) return; g = document.createElement('div'); g.className = 'cdrop'; g.style.background = T.color; document.body.append(g); document.getElementById('popx')?.remove(); }
    g.style.left = e.clientX + 'px'; g.style.top = e.clientY + 'px';
  });
  const end = (e) => { const was = g; d = null; g?.remove(); g = null; if (!was) return; dropT = performance.now();
    if (e.type === 'pointercancel') return; const t = document.elementFromPoint(e.clientX, e.clientY); if (!t || !vp().contains(t) || t.closest('.pcb,button')) return;
    stop(); commitFloat(); fillAt(toWorld(e.clientX, e.clientY)); };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
function floodRegion(barG, W, H, sx, sy) {
  const reg = new Uint8Array(W * H); const st = [sx, sy];
  while (st.length) {
    const y = st.pop(); let xx = st.pop(); let j = y * W + xx;
    while (xx >= 0 && !reg[j] && !barG[j]) { xx--; j--; } xx++; j++;
    let up = false, dn = false;
    while (xx < W && !reg[j] && !barG[j]) {
      reg[j] = 1;
      if (y > 0) { const u = j - W; if (!reg[u] && !barG[u]) { if (!up) { st.push(xx, y - 1); up = true; } } else up = false; }
      if (y < H - 1) { const v = j + W; if (!reg[v] && !barG[v]) { if (!dn) { st.push(xx, y + 1); dn = true; } } else dn = false; }
      xx++; j++;
    }
  }
  return reg;
}
// lazo de color: encierras una zona a mano y se rellena
function lassoFill(pts) {
  const cel = isEt() ? stageCel('color') : ensureCel(); if (!cel) return;
  pushPx(cel); const x = cel.c.getContext('2d'); const p2 = new Path2D(); pts.forEach((p, i) => (i ? p2.lineTo(p.x, p.y) : p2.moveTo(p.x, p.y))); p2.closePath();
  x.save(); x.globalAlpha = (T.fillOp ?? 100) / 100; x.fillStyle = T.color; x.fill(p2); x.restore(); touched(cel); refresh({ noPanel: true });
}
function dilate(m, W, H, r) {
  if (r <= 0) return m;
  const a = new Uint8Array(W * H), b = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) { let last = -1e9; for (let x = 0; x < W; x++) { if (m[y * W + x]) last = x; if (x - last <= r) a[y * W + x] = 1; } last = 1e9; for (let x = W - 1; x >= 0; x--) { if (m[y * W + x]) last = x; if (last - x <= r) a[y * W + x] = 1; } }
  for (let x = 0; x < W; x++) { let last = -1e9; for (let y = 0; y < H; y++) { if (a[y * W + x]) last = y; if (y - last <= r) b[y * W + x] = 1; } last = 1e9; for (let y = H - 1; y >= 0; y--) { if (a[y * W + x]) last = y; if (last - y <= r) b[y * W + x] = 1; } }
  return b;
}
function pickAt(w) {
  const x0 = Math.floor(w.x), y0 = Math.floor(w.y); if (x0 < 0 || y0 < 0 || x0 >= P.w || y0 >= P.h) return;
  const t = mk(1, 1).getContext('2d'); t.fillStyle = P.paper; t.fillRect(0, 0, 1, 1);
  for (const L of P.layers) { if (!L.visible) continue; const c = PR.celAt(L, P.frame); if (c) { t.globalAlpha = L.opacity; t.drawImage(c.cel.c, x0, y0, 1, 1, 0, 0, 1, 1); } }
  const d = t.getImageData(0, 0, 1, 1).data; setColor('#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
  toast('Color tomado'); setTool('brush');
}

/* ---------- selección flotante: lazo, transformar, texto, pegar ---------- */
function finishLasso() {
  const L = lasso; lasso = null;
  if (L.pts.length < 3) { renderOverlay(); return; }
  if (L.fill) { lassoFill(L.pts); renderOverlay(); return; }
  const cel = ensureCel(); if (!cel) { renderOverlay(); return; }
  const xs = L.pts.map((p) => p.x), ys = L.pts.map((p) => p.y);
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const x1 = Math.min(P.w, Math.ceil(Math.max(...xs))), y1 = Math.min(P.h, Math.ceil(Math.max(...ys)));
  if (x1 - x0 < 2 || y1 - y0 < 2) { renderOverlay(); return; }
  pushPx(cel);
  const c = mk(x1 - x0, y1 - y0), cx = c.getContext('2d');
  const pth = new Path2D(); L.pts.forEach((p, i) => (i ? pth.lineTo(p.x - x0, p.y - y0) : pth.moveTo(p.x - x0, p.y - y0))); pth.closePath();
  cx.save(); cx.clip(pth); cx.drawImage(cel.c, -x0, -y0); cx.restore();
  const ctx = cel.c.getContext('2d'); ctx.save(); ctx.translate(x0, y0); ctx.globalCompositeOperation = 'destination-out'; ctx.fill(pth); ctx.restore();
  makeFloat(c, x0, y0, cel, true);
}
function startTransform() {
  const cel = curCel(); if (!cel) return toast('Este fotograma está vacío');
  const b = bbox(cel.c); if (!b) return toast('No hay nada que transformar en este dibujo');
  pushPx(cel);
  const c = mk(b.w, b.h); c.getContext('2d').drawImage(cel.c, -b.x, -b.y);
  cel.c.getContext('2d').clearRect(b.x, b.y, b.w, b.h);
  makeFloat(c, b.x, b.y, cel, true);
}
function bbox(c) {
  const sw = Math.min(c.width, 600), k = c.width / sw, sh = Math.round(c.height / k);
  const t = mk(sw, sh).getContext('2d'); t.drawImage(c, 0, 0, sw, sh); const d = t.getImageData(0, 0, sw, sh).data;
  let x0 = sw, y0 = sh, x1 = -1, y1 = -1;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) if (d[(y * sw + x) * 4 + 3] > 4) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const pad = 2; const X = Math.max(0, Math.floor((x0 - pad) * k)), Y = Math.max(0, Math.floor((y0 - pad) * k));
  return { x: X, y: Y, w: Math.min(c.width, Math.ceil((x1 + pad + 1) * k)) - X, h: Math.min(c.height, Math.ceil((y1 + pad + 1) * k)) - Y };
}
function makeFloat(c, x, y, cel, cut) {
  float = { c, w: c.width, h: c.height, cx: x + c.width / 2, cy: y + c.height / 2, sx: 1, sy: 1, rot: 0, cel, cut };
  touched(cel, true); showFloatBar(); renderOverlay(); updUndo();
}
function showFloatBar() {
  const b = $('floatBar'); b.classList.remove('hide');
  b.innerHTML = [['check', 'Aplicar', 'fApply', 'primary'], ['flipH', 'Voltear', 'fFlipH'], ['flipV', 'Voltear vertical', 'fFlipV'], ['dup', 'Estampar copia', 'fStamp'], ['copy', 'Copiar', 'fCopy'], ['trash', 'Borrar', 'fDel'], ['close', 'Cancelar', 'fCancel']]
    .map(([i, t, id, c]) => `<button id="${id}" class="${c || ''}" title="${t}">${ico(i)}${c ? t : ''}</button>`).join('');
  $('fApply').onclick = commitFloat; $('fCancel').onclick = cancelFloat;
  $('fFlipH').onclick = () => { float.sx *= -1; renderOverlay(); };
  $('fFlipV').onclick = () => { float.sy *= -1; renderOverlay(); };
  $('fStamp').onclick = () => { stampFloat(); float.cx += 20; float.cy += 20; renderOverlay(); toast('Copia estampada'); };
  $('fCopy').onclick = () => { pxClip = { c: float.c, sx: float.sx, sy: float.sy, rot: float.rot }; toast('Recorte copiado (Ctrl+V para pegar)'); };
  $('fDel').onclick = () => { const cel = float.cel; float = null; $('floatBar').classList.add('hide'); touched(cel); renderOverlay(); updUndo(); };
}
function stampFloat() { const F = float; const x = F.cel.c.getContext('2d'); x.save(); x.translate(F.cx, F.cy); x.rotate(F.rot); x.scale(F.sx, F.sy); x.drawImage(F.c, -F.w / 2, -F.h / 2); x.restore(); }
export function commitFloat() { if (!float) return; stampFloat(); const cel = float.cel; float = null; $('floatBar').classList.add('hide'); touched(cel); renderOverlay(); updUndo(); }
function cancelFloat() {
  if (!float) return; const F = float; float = null; $('floatBar').classList.add('hide');
  if (F.cut) { const e = undoS.pop(); if (e && e.t === 'px') e.cel.c.getContext('2d').putImageData(e.d, 0, 0); }
  touched(F.cel, true); renderOverlay(); updUndo();
}
function floatLocal(w) { const F = float; const dx = w.x - F.cx, dy = w.y - F.cy, co = Math.cos(-F.rot), si = Math.sin(-F.rot); return { u: dx * co - dy * si, v: dx * si + dy * co }; }
function floatDown(e) {
  const F = float; const w = toWorld(e.clientX, e.clientY); const { u, v } = floatLocal(w);
  const hw = Math.abs(F.w * F.sx) / 2, hh = Math.abs(F.h * F.sy) / 2, tol = 16 / view.s;
  let mode = null, hi = -1;
  if (Math.hypot(u, v + hh + 34 / view.s) < tol * 1.3) mode = 'rot';
  else handlePts(hw, hh).forEach(([a, b], i) => { if (!mode && Math.hypot(u - a, v - b) < tol) { mode = i < 4 ? 'scale' : 'stretch'; hi = i; } });
  if (!mode && Math.abs(u) <= hw && Math.abs(v) <= hh) mode = 'move';
  if (!mode) { commitFloat(); return false; }
  F.drag = { id: e.pointerId, mode, hi, w0: w, cx: F.cx, cy: F.cy, sx: F.sx, sy: F.sy, rot: F.rot, d0: Math.hypot(u, v) || 1, a0: Math.atan2(w.y - F.cy, w.x - F.cx) };
  return true;
}
function floatMove(e) {
  const F = float, D = F.drag, w = toWorld(e.clientX, e.clientY);
  if (D.mode === 'move') { F.cx = D.cx + w.x - D.w0.x; F.cy = D.cy + w.y - D.w0.y; }
  else if (D.mode === 'rot') { let a = D.rot + Math.atan2(w.y - F.cy, w.x - F.cx) - D.a0; if (e.shiftKey) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12); F.rot = a; }
  else if (D.mode === 'scale') { const { u, v } = floatLocal(w); const k = Math.hypot(u, v) / D.d0; F.sx = D.sx * k; F.sy = D.sy * k; }
  else { const { u, v } = floatLocal(w); if (D.hi === 5 || D.hi === 7) F.sx = Math.sign(D.sx) * Math.max(0.02, Math.abs(u) * 2 / F.w); else F.sy = Math.sign(D.sy) * Math.max(0.02, Math.abs(v) * 2 / F.h); }
  renderOverlay();
}
function pastePx() {
  if (!pxClip) return; commitFloat(); const cel = ensureCel(); if (!cel) return; pushPx(cel);
  const r = vp().getBoundingClientRect(); const w = toWorld(r.left + r.width / 2, r.top + r.height / 2);
  makeFloat(pxClip.c, w.x - pxClip.c.width / 2, w.y - pxClip.c.height / 2, cel, false);
  Object.assign(float, { sx: pxClip.sx, sy: pxClip.sy, rot: pxClip.rot }); renderOverlay();
}
function textAt(w) {
  const b = modal(`<h2>Texto</h2><label class="fld">Escribe el texto<textarea id="txT" rows="3" placeholder="¡Hola!"></textarea></label>
    <div class="grid2"><label class="fld">Letra<select id="txF"><option value="Outfit, sans-serif">Moderna</option><option value="Georgia, serif">Clásica</option><option value="'Comic Sans MS','Comic Neue',cursive">Cómic</option><option value="'Courier New', monospace">Máquina</option></select></label>
    <label class="fld">Tamaño<input id="txS" type="number" min="8" max="600" value="${Math.round(P.h / 12)}"></label></div>
    <label class="chk"><input type="checkbox" id="txB" checked> Negrita</label>
    <div class="mbtns"><button data-close>Cancelar</button><button class="primary" id="txOk">Poner texto</button></div>`);
  setTimeout(() => $('txT').focus(), 40);
  $('txOk').onclick = () => {
    const txt = $('txT').value; if (!txt.trim()) return closeModal(); const size = clamp(+$('txS').value || 60, 8, 600);
    const font = `${$('txB').checked ? 700 : 400} ${size}px ${$('txF').value}`; closeModal();
    const lines = txt.split('\n'); const m = mk(1, 1).getContext('2d'); m.font = font;
    const tw = Math.ceil(Math.max(...lines.map((l) => m.measureText(l).width))) + 8, th = Math.ceil(lines.length * size * 1.2) + 8;
    const c = mk(tw, th), x = c.getContext('2d'); x.font = font; x.fillStyle = T.color; x.textBaseline = 'top';
    lines.forEach((l, i) => x.fillText(l, 4, 4 + i * size * 1.2));
    const cel = ensureCel(); if (!cel) return; pushPx(cel); makeFloat(c, w.x, w.y, cel, false);
  };
}

/* ============ herramientas (barra) ============ */
let once = false;
function setupOnce() {
  once = true;
  const v = vp();
  v.addEventListener('pointerdown', onDown); v.addEventListener('pointermove', onMove);
  v.addEventListener('pointerup', onUp); v.addEventListener('pointercancel', onUp);
  v.addEventListener('pointerleave', () => ($('brushCursor').style.display = 'none'));
  v.addEventListener('contextmenu', (e) => e.preventDefault());
  if (TOUCH_EV) { v.addEventListener('touchstart', tStart, { passive: false }); v.addEventListener('touchmove', tMove, { passive: false }); v.addEventListener('touchend', tEnd); v.addEventListener('touchcancel', tEnd); }
  v.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY / 120), e.clientX, e.clientY); // pellizco en touchpad
    else if (e.shiftKey) { view.x -= e.deltaY; applyView(); }
    else if (e.deltaMode === 0 && (Math.abs(e.deltaX) > 0 || Math.abs(e.deltaY) < 40)) { view.x -= e.deltaX; view.y -= e.deltaY; applyView(); } // touchpad
    else zoomAt(Math.exp(-Math.sign(e.deltaY) * 0.18), e.clientX, e.clientY); // rueda del mouse
  }, { passive: false });
  new ResizeObserver(() => $('editor').style.setProperty('--bh', $('bottom').offsetHeight + 'px')).observe($('bottom'));
  new ResizeObserver(() => { if (P && !playing) { renderOverlay(); } }).observe(v);
  addEventListener('keydown', keys);
  addEventListener('keyup', (e) => { if (e.key === ' ' && spacePan) { spacePan = false; setTool(spacePrev); } });

  // barra inferior
  $('pPlay').onclick = togglePlay;
  $('pFirst').onclick = () => { stop(); P.frame = P.inM ?? 0; refresh({ noPanel: false }); };
  $('pPrev').onclick = () => stepDrawing(-1); $('pNext').onclick = () => stepDrawing(1);
  $('pLoop').onclick = () => { T.loop = !T.loop; saveT(); syncTools(); };
  $('pIn').onclick = () => { P.inM = P.inM === P.frame ? null : P.frame; if (P.outM != null && P.inM != null && P.outM < P.inM) P.outM = null; dirty(); refresh(); };
  $('pOut').onclick = () => { P.outM = P.outM === P.frame ? null : P.frame; if (P.outM != null && P.inM != null && P.outM < P.inM) P.inM = null; dirty(); refresh(); };
  $('pQuality').onchange = (e) => { T.quality = e.target.value; saveT(); };
  const fps = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 20, 24, 25, 30, 48, 50, 60];
  $('pFps').innerHTML = fps.map((f) => `<option value="${f}">${f} fps</option>`).join('');
  $('pFps').onchange = (e) => { P.fps = +e.target.value; dirty(); if (playing) { stop(); play(); } };
  $('pCine').onclick = cine; $('cineX').onclick = exitCine; $('cineX').innerHTML = ico('close') + 'Salir';
  $('pFlip').onclick = (e) => menu(e.currentTarget, [0, 1, 2, 3, 5, 8].map((n) => ({ label: n ? `Este dibujo y ${n} a cada lado` : 'Toda la animación', run: () => { T.flip = n; saveT(); syncTools(); } })));
  $('pWrap').onchange = (e) => { T.wrap = e.target.checked; saveT(); renderOnion(); };
  document.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => setPanel(b.dataset.view)));
  $('pExpand').onclick = () => { T.big = !T.big; saveT(); $('bottom').classList.remove('min'); renderPanel(); setTimeout(fit, 30); };
  $('vpTag').onclick = fit;
  [['pkL', 'prev', 'Antes'], ['pkR', 'next', 'Después'], ['pkCopy', 'copy', 'Copiar'], ['pkLab', 'tag', 'Etiqueta'], ['pkDel', 'trash', 'Borrar']].forEach(([id, i, t]) => ($(id).innerHTML = ico(i) + `<span>${t}</span>`));
  $('pkL').onclick = () => moveCel(-1); $('pkR').onclick = () => moveCel(1); $('pkCopy').onclick = copyCels; $('pkLab').onclick = (e) => labelCels(e.currentTarget);
  $('pkDel').onclick = () => { if (sel.size) { deleteCels(); selMode = false; sel.clear(); renderPanel(); } };
  $('pkOk').onclick = () => { selMode = false; sel.clear(); renderPanel(); };
  $('pHide').onclick = () => { $('pHide').innerHTML = ico($('bottom').classList.toggle('min') ? 'up' : 'down'); setTimeout(fit, 30); };
  $('flipSlider').oninput = (e) => { stop(); commitFloat(); P.frame = +e.target.value; refresh({ noPanel: true }); markPanel(); };
  $('flipSlider').onchange = () => renderPanel();
  $('pPlay').innerHTML = ico('play');
  ['pFirst', 'pPrev', 'pNext', 'pLoop', 'pCine', 'pHide'].forEach((id, i) => ($(id).innerHTML = ico(['first', 'prev', 'next', 'loop', 'screen', 'down'][i])));
  $('eName').addEventListener('change', (e) => { P.name = e.target.value.trim() || 'Animación'; dirty(); });
  $('eName').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  $('eHome').innerHTML = logoSVG({ tile: false, mono: 'currentColor' }); $('eHome').onclick = () => hooks.onHome?.();
  $('eMenu').innerHTML = ico('menu'); $('eMenu').onclick = (e) => mainMenu(e.currentTarget);
  $('eExport').innerHTML = ico('share');
  $('eExport').onclick = () => { commitFloat(); stop(); openExport(api); };
  $('ePro').onclick = () => { S.pro = !S.pro; S.save(); applyLayout(); syncTools(); renderPanel(); setTimeout(fit, 60); };
}
export const api = { get P() { return P; }, composite, len, celAt: PR.celAt, saveNow, toast, sketchInExport };

// menú único: todo lo que no es dibujar
function mainMenu(a) {
  const dark = S.theme === 'dark', full = () => { document.body.classList.add('focus'); $('cineX').classList.remove('hide'); setTimeout(fit, 30); };
  const G = [
    ['Proyecto', [['plus', 'Nuevo proyecto', () => hooks.onNew?.()], ['dup', 'Duplicar este', async () => { await saveNow(); await PR.duplicate(P.id, P.owner); toast('Copia creada en tus proyectos'); }], ['folder', 'Abrir archivo .protop', () => hooks.onOpenFile?.()], ['share', 'Guardar una copia .protop', () => openExport(api, 'project')]]],
    ['Traer', [['image', 'Fotos o dibujos', importImages], ['replace', 'Cambiar este dibujo por una imagen', replaceDrawing], ['video', 'Video para calcar', importVideo]]],
    ['Ver', [['focus', 'Solo el lienzo', full], ['fit', 'Ajustar a la pantalla', fit], ['mirror', view.m < 0 ? 'Quitar el espejo' : 'Espejo', mirror], ['rotate', 'Enderezar el lienzo', () => rotateTo(0)], ['target', 'Guías', () => guidesPop(a)], ['paper', 'Papel', () => paperPop(a)], ['swap', S.lefty ? 'Cambiar a modo diestro' : 'Cambiar a modo zurdo', () => { S.lefty = !S.lefty; S.save(); applyLayout(); setTimeout(fit, 40); toast(S.lefty ? 'Modo zurdo: herramientas a la derecha' : 'Modo diestro: herramientas a la izquierda'); }]]],
    ['Protop', [[dark ? 'sun' : 'moon', dark ? 'Tema claro' : 'Tema oscuro', () => hooks.onTheme?.()], ['gear', 'Ajustes', () => hooks.onSettings?.()], ['help', 'Ayuda', () => hooks.onHelp?.()], ['refresh', 'Buscar actualización', () => hooks.onUpdate?.()]]],
  ];
  const run = []; const p = pop(a, `<button class="mname" id="mmN"><b>${esc(P.name)}</b><small>${P.w} × ${P.h} · ${P.fps} fps · ${esc($('eMeta').textContent)}</small>${ico('text')}</button>` + G.map(([t, L]) => `<section><h3>${t}</h3>${L.map(([i, n, f]) => `<button data-r="${run.push(f) - 1}">${ico(i)}<span>${n}</span></button>`).join('')}</section>`).join(''), 'mainmenu');
  p.querySelector('#mmN').onclick = () => { p.remove(); promptBox('Nombre de la animación', 'Nombre', P.name, (v) => { P.name = v; $('eName').value = v; dirty(); }); };
  p.onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; p.remove(); run[+b.dataset.r](); };
}
function buildToolbar() {
  const set = (id, i, t) => { $(id).innerHTML = ico(i) + (t ? `<span>${t}</span>` : ''); };
  set('tUndo', 'undo'); set('tRedo', 'redo'); set('tZOut', 'minus'); set('tZIn', 'plus'); set('tRot', 'rotate'); set('tMirror', 'mirror');
  set('tOnion', 'onion'); set('tReg', 'target'); set('tPaper', 'paper'); set('tPen', 'pen'); set('tStraight', 'ruler'); set('tShapes', 'shapes'); set('tFocus', 'focus');
  $('tFit').innerHTML = '<span id="tZoomPct">100%</span>';
  $('tRotSel').innerHTML = Array.from({ length: 24 }, (_, i) => (i - 12) * 15).map((a) => `<option value="${a}">${a}°</option>`).join('');
  $('tFocus').onclick = toggleFocus;
  $('tUndo').onclick = undo; $('tRedo').onclick = redo;
  $('tStraight').onclick = () => { T.straight = !T.straight; saveT(); syncTools(); };
  $('tShapes').onclick = () => { T.shapes = !T.shapes; saveT(); syncTools(); toast(T.shapes ? 'Formas activadas: al terminar un trazo, mantén el lápiz quieto y se vuelve una forma perfecta' : 'Formas desactivadas'); };
  $('tZOut').onclick = () => zoomCenter(0.8); $('tZIn').onclick = () => zoomCenter(1.25); $('tFit').onclick = fit;
  $('tRot').onclick = () => rotateTo(view.r + 15); $('tRotSel').onchange = (e) => rotateTo(+e.target.value);
  $('tMirror').onclick = mirror;
  $('tOnion').onclick = (e) => onionPop(e.currentTarget);
  $('tReg').onclick = (e) => guidesPop(e.currentTarget);
  $('tPaper').onclick = (e) => paperPop(e.currentTarget);
  $('tPen').onclick = () => { S.penOnly = !S.penOnly; S.save(); syncTools(); toast(S.penOnly ? 'Solo el lápiz dibuja. Con los dedos mueves y haces zoom.' : 'Ahora también dibujas con el dedo.'); };
}
const TOOLS = [['brush', 'brush', 'Pincel', 'B'], ['eraser', 'eraser', 'Borrador', 'E'], ['fill', 'fill', 'Bote', 'G'], ['lassofill', 'zone', 'Pintar zona', 'K'], ['lasso', 'lasso', 'Lazo', 'L'], ['transform', 'transform', 'Mover', 'V'], ['text', 'text', 'Texto', 'T'], ['picker', 'picker', 'Gotero', 'I'], ['pan', 'hand', 'Mano', 'H'], ['zoom', 'zoom', 'Zoom', 'Z']];
const BREAK = ['lasso', 'pan']; // antes de estas va una línea que separa grupos
const NEEDS_OPT = ['brush', 'eraser', 'fill', 'lassofill'];
function toggleFocus() { const on = document.body.classList.toggle('focus'); $('cineX').classList.toggle('hide', !on); setTimeout(fit, 30); }
// el bote y pintar zona trabajan en Color: si estás en otro paso, te llevan ahí
function pickTool(t) { if ((t === 'fill' || t === 'lassofill') && isEt() && AL().kind !== 'color') setStage('color'); setTool(t); }
function buildRail() {
  $('rail').innerHTML = TOOLS.map(([id, i, n, k]) => (BREAK.includes(id) ? '<hr>' : '') + `<button data-tool="${id}" class="${NEEDS_OPT.includes(id) ? 'opt3' : ''}" title="${n} (${k})" aria-label="${n}">${ico(i)}</button>`).join('');
  $('rail').onclick = (e) => {
    const b = e.target.closest('[data-tool]'); if (!b) return; const t = b.dataset.tool;
    if (t === T.tool && NEEDS_OPT.includes(t)) return toolOptions(b, t); pickTool(t); nameTip(b, TOOLS.find((x) => x[0] === t)[2]);
  };
}
// los botones solo llevan ícono: al elegir uno, su nombre sale un momento al lado
let tipT = 0;
function nameTip(b, n) {
  document.querySelector('.ntip')?.remove(); const t = document.createElement('div'); t.className = 'ntip'; t.textContent = n; document.body.append(t); const r = b.getBoundingClientRect(), left = r.left < innerWidth / 2;
  t.style.top = r.top + r.height / 2 + 'px'; t.style.left = (left ? r.right + 12 : r.left - 12 - t.offsetWidth) + 'px'; clearTimeout(tipT); tipT = setTimeout(() => t.remove(), 1000);
}
export function setTool(t) {
  if (t !== 'transform' && t !== 'lasso' && t !== 'text') commitFloat();
  T.tool = t; saveT(); syncTools();
  if (t === 'transform') startTransform();
  vp().style.cursor = t === 'pan' ? 'grab' : t === 'zoom' ? 'zoom-in' : t === 'picker' ? 'copy' : 'crosshair';
}
function setSize(v) { v = clamp(Math.round(v * 2) / 2, 0.5, 400); if (T.tool === 'eraser') T.eraser = v; else T.sizes[T.brush] = v; saveT(); syncTools(); }
export function setColor(c) { T.color = c; saveT(); syncTools(); }
export function syncTools() {
  if (!P) return;
  document.querySelectorAll('#rail [data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === T.tool));
  $('tStraight').classList.toggle('on', T.straight); $('tShapes').classList.toggle('on', T.shapes);
  $('tOnion').classList.toggle('on', T.onion.on); $('tReg').classList.toggle('on', Object.entries(T.guides || {}).some(([k, v]) => k !== 'gridN' && v)); $('tPen').classList.toggle('on', S.penOnly); $('ePro').classList.toggle('on', S.pro);
  $('pLoop').classList.toggle('on', T.loop); $('pWrap').checked = T.wrap;
  $('pFlip').textContent = T.flip ? `Reproducir ${T.flip} a cada lado` : 'Reproducir todo';
  $('pFlip').classList.toggle('on', !!T.flip);
  const z = $('tZoomPct'); if (z) z.textContent = Math.round(view.s * 100) + '%';
  paintBars();
  const rc = $('rColor')?.querySelector('i'); if (rc) rc.style.background = brush().color && T.tool === 'brush' ? brush().color : T.color;
  $('pExpand').textContent = T.big ? 'Panel normal' : 'Panel más alto';
  paintOpt();
}
// botón de arriba de las barras: abre los pinceles o las opciones de la herramienta
let optKey = '';
function paintOpt() {
  const b = $('pcOpt'); if (!b) return; const has = NEEDS_OPT.includes(T.tool); b.disabled = !has;
  const col = previewColor(), key = [T.tool, T.brush, brush().name, brush().v, col].join('|'); if (key === optKey) return; optKey = key;
  if (T.tool === 'brush') { b.innerHTML = '<canvas width="76" height="60"></canvas>'; brushPreview(b.querySelector('canvas'), brush(), col); b.title = `Pincel: ${brush().name}. Toca para cambiarlo`; }
  else { b.innerHTML = ico('sliders'); b.title = 'Opciones de la herramienta'; }
  b.setAttribute('aria-label', b.title);
}

/* ---------- tamaño y opacidad: barras verticales, se suben y se bajan ---------- */
const maxSize = () => (T.tool === 'eraser' ? 300 : 200);
const fills = () => ['fill', 'lassofill'].includes(T.tool);
const BAR = {
  s: { get: () => Math.pow(clamp((sizeOf() - 0.5) / (maxSize() - 0.5), 0, 1), 1 / 2.4), set: (t) => { const v = 0.5 + (maxSize() - 0.5) * Math.pow(t, 2.4); setSize(v < 20 ? v : Math.round(v)); }, off: fills },
  o: { get: () => (fills() ? T.fillOp ?? 100 : opOf()) / 100, set: (t) => { const v = clamp(Math.round(t * 100), 3, 100); if (fills()) T.fillOp = v; else T.ops[T.brush] = v; saveT(); paintBars(); }, off: () => T.tool === 'eraser' },
};
function buildBars() {
  const el = $('pcb'); if (el.dataset.ok) return; el.dataset.ok = 1;
  el.innerHTML = '<button class="rcol" id="rColor" title="Color: toca para elegir, o arrástralo a una zona para pintarla" aria-label="Color"><i></i></button><button id="pcOpt"></button>' + [['s', 'Tamaño'], ['o', 'Opacidad']].map(([k, n]) => `<div class="pcw" data-k="${k}"><div class="pct" role="slider" tabindex="0" aria-orientation="vertical" aria-label="${n}" aria-valuemin="0" aria-valuemax="100"><i></i></div><small>${n}</small><b></b></div>`).join('') + '<div class="pcv hide" id="pcv"><span><i></i></span><b></b></div>';
  $('rColor').onclick = (e) => colorPop(e.currentTarget); dragColor($('rColor'));
  $('pcOpt').onclick = (e) => toolOptions(e.currentTarget, T.tool);
  el.querySelectorAll('.pcw').forEach((w) => {
    const k = w.dataset.k, B = BAR[k], tr = w.querySelector('.pct'); let d = null;
    tr.onpointerdown = (e) => {
      e.preventDefault(); e.stopPropagation(); if (B.off()) return; tr.setPointerCapture(e.pointerId);
      const r = tr.getBoundingClientRect(), hh = 24, H = r.height - hh; const at = r.bottom - hh / 2 - B.get() * H;
      if (Math.abs(e.clientY - at) > 24) B.set(clamp((r.bottom - hh / 2 - e.clientY) / H, 0, 1)); // tocar la barra lleva la perilla ahí
      d = { y: e.clientY, x: e.clientX, t: B.get(), H }; tip(k);
    };
    tr.onpointermove = (e) => { if (!d) return; const slow = Math.abs(e.clientX - d.x) > 70 ? 0.2 : 1; d.t = clamp(d.t + (d.y - e.clientY) / d.H * slow, 0, 1); d.y = e.clientY; B.set(d.t); tip(k); };
    tr.onpointerup = tr.onpointercancel = () => { d = null; $('pcv').classList.add('hide'); };
    tr.onkeydown = (e) => { const s = { ArrowUp: 0.02, ArrowDown: -0.02 }[e.key]; if (!s || B.off()) return; e.preventDefault(); e.stopPropagation(); B.set(clamp(B.get() + s, 0, 1)); };
  });
  function tip(k) { // vista previa del tamaño real en pantalla
    const v = $('pcv'); v.classList.remove('hide'); const dot = v.querySelector('i'); const s = clamp(sizeOf() * view.s * (T.tool === 'eraser' ? 1.5 : 1), 1.5, 130);
    dot.style.width = dot.style.height = s + 'px'; dot.style.background = T.tool === 'eraser' ? 'transparent' : brush().color || T.color; dot.style.opacity = T.tool === 'eraser' ? 1 : BAR.o.get(); dot.style.outline = T.tool === 'eraser' ? '2px solid #15162c' : '';
    v.querySelector('b').textContent = k === 's' ? 'Tamaño ' + sizeOf() + ' px' : 'Opacidad ' + Math.round(BAR.o.get() * 100) + '%';
    v.style.top = Math.max(0, el.querySelector(`[data-k=${k}]`).offsetTop) + 'px';
  }
}
function paintBars() {
  document.querySelectorAll('#pcb .pcw').forEach((w) => {
    const k = w.dataset.k, B = BAR[k], t = B.get(); w.classList.toggle('off', B.off()); w.style.setProperty('--t', t);
    w.querySelector('.pct').setAttribute('aria-valuenow', Math.round(t * 100)); w.querySelector('b').textContent = k === 's' ? sizeOf() : Math.round(t * 100) + '%';
  });
}

/* ---------- ventanitas de opciones ---------- */
function pop(anchor, html, cls = '') {
  document.getElementById('popx')?.remove();
  const p = document.createElement('div'); p.className = 'pop ' + cls; p.id = 'popx'; p.innerHTML = html; document.body.append(p);
  const r = anchor.getBoundingClientRect(); const pw = p.offsetWidth, ph = p.offsetHeight;
  const side = anchor.closest('.rail,.pcb'), bot = anchor.closest('.ed-bottom');
  let left = side ? (r.left > innerWidth / 2 ? r.left - pw - 12 : r.right + 12) : r.left; left = clamp(left, 8, innerWidth - pw - 8);
  let top = side ? r.top : bot ? r.top - ph - 8 : r.bottom + 6; top = clamp(top, 8, Math.max(8, innerHeight - ph - 8));
  p.style.left = left + 'px'; p.style.top = top + 'px';
  setTimeout(() => addEventListener('pointerdown', out, true));
  function out(e) { if (!p.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) { if (p.isConnected) swallow(e); p.remove(); removeEventListener('pointerdown', out, true); } }
  return p;
}
const previewColor = () => (document.documentElement.dataset.theme === 'light' ? '#15162c' : '#E6ECEC');
function useBrush(id) { T.brush = id; setTool('brush'); }
function toggleFav(id) { const F = T.favs || (T.favs = []); const i = F.indexOf(id); if (i >= 0) F.splice(i, 1); else F.push(id); saveT(); }
onBrushes(() => { if (P) { if (T.brush.startsWith('c_') && brushById(T.brush).id !== T.brush) T.brush = 'pencil'; syncTools(); const p = document.getElementById('popx'); if (p?.classList.contains('bpop')) p.redraw?.(); } });
function brushPop(a) {
  const stK = isEt() ? AL().kind : null, allB = !stK || T.allBrushes, mine = customBrushes();
  const list = allB ? BRUSHES : STAGE_BRUSH[stK].map(brushById); const cell = (b) => `<div class="bcell"><button data-b="${esc(b.id)}" class="${b.id === T.brush && T.tool === 'brush' ? 'on' : ''}"><canvas width="120" height="30"></canvas><span>${esc(b.name)}</span></button><button class="bstar ${T.favs?.includes(b.id) ? 'fav' : ''}" data-s="${esc(b.id)}" title="Favorito" aria-label="Favorito: ${esc(b.name)}">${ico('star')}</button></div>`;
  const favs = (T.favs || []).filter((id) => brushById(id).id === id).map(brushById);
  const p = pop(a, `${favs.length ? `<h3>Favoritos</h3><div class="bgrid bfav">${favs.map(cell).join('')}</div>` : ''}<h3${favs.length ? ' style="margin-top:14px"' : ''}>Pinceles${stK ? ` <small style="font-weight:400;color:var(--mute)">· ${STAGES.find((x) => x[0] === stK)[1]}</small>` : ''}</h3><div class="bgrid">${list.map(cell).join('')}</div>
    <h3 style="margin-top:14px">Mis pinceles</h3>${mine.length ? `<div class="bgrid">${mine.map(cell).join('')}</div>` : '<p class="mute small" style="margin:0">Crea el tuyo o importa los que ya usas en Procreate o Photoshop.</p>'}
    ${mine.some((b) => b.id === T.brush) ? `<div class="row bown"><button class="sm" id="bpE">${ico('sliders')}Editar</button><button class="sm dangerTxt" id="bpD">${ico('trash')}Borrar «${esc(brush().name)}»</button></div>` : ''}
    <div class="row bown"><button id="bpN">${ico('plus')}Crear pincel</button><button id="bpI">${ico('import')}Importar</button></div>
    <div class="lrow"><span>Suavizado</span><input type="range" id="bpM" min="0" max="95" value="${T.smooth}"><b id="bpMv">${T.smooth}</b></div>
    <label class="chk"><input type="checkbox" id="bpPs" ${T.pSize ? 'checked' : ''}> La presión cambia el grosor</label>
    <label class="chk" style="margin-top:6px"><input type="checkbox" id="bpPo" ${T.pOp ? 'checked' : ''}> La presión cambia la intensidad</label>`, 'bpop');
  const again = () => { const y = p.scrollTop; p.remove(); brushPop(a); $('popx').scrollTop = y; }; p.redraw = again;
  p.querySelectorAll('[data-b]').forEach((b) => { brushPreview(b.querySelector('canvas'), brushById(b.dataset.b), previewColor()); b.onclick = () => { if (T.brush === b.dataset.b && T.brush.startsWith('c_')) return; useBrush(b.dataset.b); if (b.dataset.b.startsWith('c_')) again(); else p.remove(); }; });
  p.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => { toggleFav(b.dataset.s); again(); }));
  p.querySelector('#bpN').onclick = () => { p.remove(); newBrush(); }; p.querySelector('#bpI').onclick = () => { p.remove(); $('fBrush').click(); };
  if (p.querySelector('#bpE')) { p.querySelector('#bpE').onclick = () => { p.remove(); brushEditor(brush(), { color: T.color, onSave: (id) => { useBrush(id); toast('Pincel guardado'); } }); };
    p.querySelector('#bpD').onclick = () => { const b = brush(); p.remove(); confirmBox('¿Borrar el pincel?', `«${b.name}» se borra de la computadora y de la tablet. Tus dibujos no cambian.`, 'Borrar', () => { T.favs = (T.favs || []).filter((x) => x !== b.id); deleteBrush(b.id); saveT(); }); }; }
  p.querySelector('#bpM').oninput = (e) => { T.smooth = +e.target.value; saveT(); p.querySelector('#bpMv').textContent = e.target.value; };
  p.querySelector('#bpPs').onchange = (e) => { T.pSize = e.target.checked; saveT(); };
  p.querySelector('#bpPo').onchange = (e) => { T.pOp = e.target.checked; saveT(); };
  if (stK) { const l = document.createElement('button'); l.className = 'link'; l.textContent = allB ? 'Ver solo los de esta pestaña' : 'Ver todos los pinceles'; l.onclick = () => { T.allBrushes = !allB; saveT(); again(); }; p.querySelector('.bgrid:not(.bfav)').after(l); }
}
function newBrush(o = {}) { brushEditor(o.name ? { name: o.name } : null, { color: T.color, image: o.image, onSave: (id) => { useBrush(id); toast('Pincel listo. Con la estrella lo pones en Favoritos.'); } }); }
async function onBrushFiles(files) {
  let n = 0, last = null; toast('Importando pinceles…');
  for (const f of files) { try { const r = await importBrushFile(f); if (r.image) { if (files.length === 1) return newBrush({ name: r.name.slice(0, 28), image: r.image }); saveBrushes([last = { size: 24, op: 100, space: 12, flow: 100, flat: 100, id: 'c_' + Math.random().toString(36).slice(2, 12), name: r.name.slice(0, 28), tip: r.image.toDataURL('image/png') }]); n++; } else { saveBrushes(r.list); n += r.list.length; last = r.list[0]; } } catch (e) { console.warn(e); toast(e.message || 'No se pudo importar', 5000); if (files.length === 1) return; } }
  if (n) { useBrush(last.id); toast(n === 1 ? 'Pincel importado' : `${n} pinceles importados. Están en «Mis pinceles».`, 3500); }
}
const PALETTE = ['#054948', '#20FE83', '#2b2a28', '#000000', '#5f6166', '#9ca0a6', '#ffffff', '#3b7ae6', '#4342FF', '#e0483e', '#FF405F', '#f08a24', '#f2c12e', '#3fae5b', '#16a6a0', '#8a4fd1', '#e86aa8', '#7a4a2a', '#d9b48f', '#1b2a4a'];
function colorPop(a) {
  const p = pop(a, `<h3>Color</h3><div class="sws">${PALETTE.map((c) => `<button data-c="${c}" style="background:${c}" class="${c === T.color ? 'on' : ''}" title="${c}"></button>`).join('')}</div>
    <h3 style="margin-top:14px">Recientes</h3><div class="sws">${T.recent.map((c) => `<button data-c="${esc(c)}" style="background:${esc(c)}"></button>`).join('')}</div>
    <div class="lrow" style="margin-top:12px"><span>Otro color</span><input type="color" id="cpI" value="${T.color}" style="width:70px;padding:2px"></div>`);
  p.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { setColor(b.dataset.c); if (T.tool === 'eraser') setTool('brush'); p.remove(); } });
  p.querySelector('#cpI').oninput = (e) => setColor(e.target.value);
}
function toolOptions(a, t) {
  if (t === 'brush') return brushPop(a);
  if (t === 'eraser') { const p = pop(a, `<h3>Borrador</h3><div class="lrow"><span>Tamaño</span><input type="range" id="erS" min="1" max="300" value="${T.eraser}"><b id="erSv">${T.eraser}</b></div><p class="mute small">Doble toque en el borrador: limpiar todo el dibujo.</p><button id="erAll" style="width:100%">${ico('clear')}Limpiar este dibujo</button>`);
    p.querySelector('#erS').oninput = (e) => { T.eraser = +e.target.value; saveT(); syncTools(); p.querySelector('#erSv').textContent = e.target.value; };
    p.querySelector('#erAll').onclick = () => { p.remove(); clearDrawing(); }; return; }
  const p = pop(a, `<h3>Relleno</h3><div class="lrow"><span>Tolerancia</span><input type="range" id="flT" min="0" max="120" value="${T.fillTol}"><b id="flTv">${T.fillTol}</b></div>
    <div class="lrow"><span>Cerrar huecos</span><input type="range" id="flG" min="0" max="8" value="${T.fillGap}"><b id="flGv">${T.fillGap}px</b></div>
    <div class="lrow"><span>Opacidad</span><input type="range" id="flO" min="5" max="100" value="${T.fillOp ?? 100}"><b id="flOv">${T.fillOp ?? 100}%</b></div>
    <label class="chk"><input type="checkbox" id="flB" ${T.fillBehind ? 'checked' : ''}> Pintar detrás de la línea</label>`);
  p.querySelector('#flO').oninput = (e) => { T.fillOp = +e.target.value; saveT(); p.querySelector('#flOv').textContent = e.target.value + '%'; };
  p.querySelector('#flT').oninput = (e) => { T.fillTol = +e.target.value; saveT(); p.querySelector('#flTv').textContent = e.target.value; };
  p.querySelector('#flG').oninput = (e) => { T.fillGap = +e.target.value; saveT(); p.querySelector('#flGv').textContent = e.target.value + 'px'; };
  p.querySelector('#flB').onchange = (e) => { T.fillBehind = e.target.checked; saveT(); };
}
function onionPop(a) {
  const O = T.onion;
  const col = (side, k) => { const on = O[side + 'On'][k - 1]; const v = O[side][k - 1]; return `<div class="os ${side === 'prev' ? 'prev' : 'nextc'}"><input type="range" min="2" max="80" value="${v}" data-s="${side}" data-k="${k}" aria-label="${side === 'prev' ? 'Anterior' : 'Siguiente'} ${k}"><button class="${on ? 'on' : ''}" data-t="${side}" data-k="${k}">${side === 'prev' ? '−' : '+'}${k}</button></div>`; };
  const p = pop(a, `<h3>Papel cebolla <button class="sm ${O.on ? 'on' : ''}" id="onOn">${O.on ? 'Encendido' : 'Apagado'}</button></h3>
    <p class="mute small" style="margin:0 0 10px">Toca un número para mostrar ese dibujo. Sube la barra para verlo más fuerte. Rojo = antes, verde = después.</p>
    <div class="onion-grid">${[5, 4, 3, 2, 1].map((k) => col('prev', k)).join('')}<div class="os"><b style="color:var(--ink)">0</b><small>actual</small></div>${[1, 2, 3, 4, 5].map((k) => col('next', k)).join('')}</div>
    <label class="chk" style="margin-top:12px"><input type="checkbox" id="onLk" ${O.linked ? 'checked' : ''}> Mover los dos lados igual</label>`);
  p.querySelector('#onOn').onclick = (e) => { O.on = !O.on; saveT(); syncTools(); renderOnion(); e.target.textContent = O.on ? 'Encendido' : 'Apagado'; e.target.classList.toggle('on', O.on); };
  p.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { const s = b.dataset.t, k = +b.dataset.k; O[s + 'On'][k - 1] = O[s + 'On'][k - 1] ? 0 : 1; if (O.linked) O[(s === 'prev' ? 'next' : 'prev') + 'On'][k - 1] = O[s + 'On'][k - 1]; O.on = true; saveT(); syncTools(); renderOnion(); onionPop(a); }));
  p.querySelectorAll('input[data-s]').forEach((r) => (r.oninput = () => { const s = r.dataset.s, k = +r.dataset.k; O[s][k - 1] = +r.value; if (O.linked) { O[(s === 'prev' ? 'next' : 'prev')][k - 1] = +r.value; const o = p.querySelector(`input[data-s="${s === 'prev' ? 'next' : 'prev'}"][data-k="${k}"]`); if (o) o.value = r.value; } saveT(); renderOnion(); }));
  p.querySelector('#onLk').onchange = (e) => { O.linked = e.target.checked; saveT(); };
}
function guidesPop(a) {
  const G = T.guides; const items = [['thirds', 'Regla de los tercios', 'Líneas a 1/3 y 2/3 con sus 4 puntos de interés'], ['grid', 'Cuadrícula', 'Para proporciones y perspectiva'], ['safe', 'Zona segura', 'Lo que se verá en cualquier pantalla'], ['center', 'Centro', 'Cruz al centro del cuadro'], ['pegs', 'Perforaciones', 'Como el papel de animación']];
  const p = pop(a, `<h3>Guías</h3>${items.map(([k, t, d]) => `<label class="chk" style="margin:10px 0;align-items:flex-start"><input type="checkbox" data-g="${k}" ${G[k] ? 'checked' : ''}><span><b style="color:var(--ink);font-weight:600">${t}</b><br><small>${d}</small></span></label>`).join('')}
    <div class="lrow"><span>Cuadros de la cuadrícula</span><input type="range" id="gdN" min="4" max="24" value="${G.gridN || 8}"><b id="gdNv">${G.gridN || 8}</b></div><p class="mute small">Las guías no salen al exportar.</p>`);
  p.querySelectorAll('[data-g]').forEach((c) => (c.onchange = () => { G[c.dataset.g] = c.checked; saveT(); syncTools(); renderOverlay(); }));
  p.querySelector('#gdN').oninput = (e) => { G.gridN = +e.target.value; p.querySelector('#gdNv').textContent = e.target.value; saveT(); renderOverlay(); };
}
const PAPERS = [['Blanco', '#ffffff'], ['Marfil', '#fbfaf6'], ['Crema', '#f3ead4'], ['Celeste', '#e7f0fb'], ['Gris', '#d9dcdf'], ['Pizarra', '#1e2030'], ['Transparente', 'transparent']];
function paperPop(a) {
  const p = pop(a, `<h3>Papel</h3><div class="sws" style="gap:10px">${PAPERS.map(([n, c]) => `<button data-p="${c}" title="${n}" class="${P.paper === c ? 'on' : ''}" style="background:${c === 'transparent' ? 'repeating-conic-gradient(#bbb 0 25%,#fff 0 50%) 0 0/10px 10px' : c};width:40px;height:40px"></button>`).join('')}</div>
    <label class="chk" style="margin-top:12px"><input type="checkbox" id="ppT" ${P.paperTex ? 'checked' : ''}> Textura de papel</label>
    <p class="mute small" style="margin-top:10px">El color del papel también sale al exportar.</p>`);
  p.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { P.paper = b.dataset.p; renderPaper(); dirty(); p.querySelectorAll('[data-p]').forEach((x) => x.classList.toggle('on', x === b)); }));
  p.querySelector('#ppT').onchange = (e) => { P.paperTex = e.target.checked; renderPaper(); dirty(); };
}

/* ============ teclado (computadora) ============ */
let spacePan = false, spacePrev = 'brush';
function keys(e) {
  if (!P || $('editor').classList.contains('hide') || document.getElementById('modal')) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && document.activeElement.type !== 'range' && document.activeElement.type !== 'checkbox') return;
  const m = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (m && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (m && k === 'y') { e.preventDefault(); redo(); return; }
  if (m && k === 's') { e.preventDefault(); saveNow(); toast('Guardado'); return; }
  if (m && k === 'c') { e.preventDefault(); if (float) $('fCopy').click(); else copyCels(); return; }
  if (m && k === 'v') { e.preventDefault(); if (pxClip && !e.shiftKey) pastePx(); else pasteCels(); return; }
  if (m && k === 'd') { e.preventDefault(); duplicateCel(); return; }
  if (m && k === 'e') { e.preventDefault(); openExport(api); return; }
  if (m && k === 'a') { e.preventDefault(); setTool('transform'); return; }
  if (m) return;
  if (e.key === 'Escape') { if (float) cancelFloat(); else if (document.body.matches('.cine,.focus')) exitCine(); else if (playing) stop(); return; }
  if (e.key === 'Enter' && float) { commitFloat(); return; }
  if (e.key === ' ') { e.preventDefault(); if (e.repeat) return; if (e.shiftKey || playing) { togglePlay(); return; } spacePan = true; spacePrev = T.tool; setTool('pan'); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { if (float) $('fDel').click(); else if (e.shiftKey) clearDrawing(); return; }
  const map = { b: 'brush', e: 'eraser', t: 'text', g: 'fill', k: 'lassofill', l: 'lasso', h: 'pan', z: 'zoom', v: 'transform', i: 'picker' };
  if (map[k]) return pickTool(map[k]);
  if (k === ',' || e.key === 'ArrowLeft') return stepDrawing(-1);
  if (k === '.' || e.key === 'ArrowRight') return stepDrawing(1);
  if (e.key === 'ArrowUp') return switchLayer(1);
  if (e.key === 'ArrowDown') return switchLayer(-1);
  if (k === 'o') { T.onion.on = !T.onion.on; saveT(); syncTools(); renderOnion(); return; }
  if (k === 'n') return insertBlank();
  if (k === 'p') return togglePlay();
  if (k === 'f') return toggleFocus();
  if (k === 'r') return rotateTo(view.r + (e.shiftKey ? -15 : 15));
  if (k === 'm') return mirror();
  if (k === '0') return fit();
  if (k === '[') return setSize(sizeOf() * 0.85);
  if (k === ']') return setSize(sizeOf() * 1.18 + 0.5);
  if (k === '+' || k === '=') return zoomCenter(1.25);
  if (k === '-') return zoomCenter(0.8);
}

/* ============ moverse entre dibujos ============ */
function stepDrawing(d) {
  stop(); commitFloat();
  const L = AL(); const c = cur(); const N = L.cels.length; if (!N) return;
  let i = c ? c.i + d : (d < 0 ? N - 1 : 0);
  if (i < 0 || i >= N) { if (!T.wrap) { i = clamp(i, 0, N - 1); if (c && i === c.i) return; } else i = (i + N) % N; }
  P.frame = PR.celStart(L, i); moved();
}
// cambiar de dibujo sin rehacer la tira de abajo: solo se mueve la marca
function moved() { const live = !selMode && $('panelBody').dataset.k?.startsWith('cards') && document.querySelectorAll('#cards .card').length === AL().cels.length; refresh({ noPanel: live }); if (live) markPanel(true); }
function switchLayer(d) { commitFloat(); if (isEt()) { const order = ['boceto', 'linea', 'color']; const i = order.indexOf(AL().kind); return setStage(order[clamp(i - d, 0, 2)]); } P.al = clamp(P.al + d, 0, P.layers.length - 1); refresh(); }
function goCel(i) { const L = AL(); P.frame = PR.celStart(L, clamp(i, 0, L.cels.length - 1)); }

/* ============ operaciones con dibujos (en modo sin capas valen para Boceto, Línea y Color a la vez) ============ */
const isEt = () => P && P.mode === 'etapas';
const stageLayer = (k) => P.layers.find((L) => L.kind === k);
const linked = () => (isEt() ? P.layers : [AL()]);
function selIdx() { const L = AL(); if (selMode && sel.size) return L.cels.map((c, i) => (sel.has(c) ? i : -1)).filter((i) => i >= 0); const c = cur(); return c ? [c.i] : []; }
function selectedOrCurrent() { const L = AL(); return selIdx().map((i) => L.cels[i]); }
function lockedMsg() { if (linked().some((L) => L.locked)) { toast('Está bloqueado'); return true; } return false; }
function insertBlank() {
  stop(); commitFloat(); if (lockedMsg()) return;
  const c = cur(); if (!c) { ensureCel(); return; }
  pushStruct(); linked().forEach((L) => L.cels.splice(c.i + 1, 0, PR.newCel(P)));
  goCel(c.i + 1); refresh(); dirty();
}
function addBlankEnd() { stop(); commitFloat(); if (lockedMsg()) return; pushStruct(); const n = AL().cels.length; linked().forEach((L) => { while (L.cels.length < n) L.cels.push(PR.newCel(P)); L.cels.push(PR.newCel(P)); }); goCel(AL().cels.length - 1); refresh(); dirty(); }
function duplicateCel() {
  const c = cur(); if (!c) return; pushStruct();
  linked().forEach((L) => { const o = L.cels[c.i]; if (!o) return; const n = PR.newCel(P, o.c); n.hold = o.hold; n.label = o.label; n._drawn = o._drawn; L.cels.splice(c.i + 1, 0, n); });
  goCel(c.i + 1); refresh(); dirty();
}
function moveCel(d) {
  const idx = selIdx().sort((a, b) => a - b); if (!idx.length) return; const N = AL().cels.length;
  if ((d < 0 && idx[0] === 0) || (d > 0 && idx[idx.length - 1] === N - 1)) return;
  pushStruct(); const first = AL().cels[idx[0]];
  linked().forEach((L) => { for (const i of d < 0 ? idx : [...idx].reverse()) { const [x] = L.cels.splice(i, 1); L.cels.splice(i + d, 0, x); } });
  goCel(AL().cels.indexOf(first)); refresh(); dirty();
}
function reverseCels() {
  let idx = selIdx(); if (idx.length < 2) idx = AL().cels.map((_, i) => i);
  idx.sort((a, b) => a - b); pushStruct();
  linked().forEach((L) => { const rev = idx.map((i) => L.cels[i]).reverse(); idx.forEach((i, k) => { if (rev[k]) L.cels[i] = rev[k]; }); });
  refresh(); dirty(); toast('Orden invertido');
}
function copyCels() {
  const idx = selIdx(); if (!idx.length) return;
  clip = idx.map((i) => ({ hold: AL().cels[i].hold, label: AL().cels[i].label, parts: linked().map((L) => L.cels[i]?.c || null) }));
  toast(idx.length === 1 ? 'Dibujo copiado' : idx.length + ' dibujos copiados'); renderCelbar();
}
function pasteCels() {
  if (!clip) return toast('Primero copia un dibujo'); if (lockedMsg()) return;
  pushStruct(); const c = cur(); let at = c ? c.i + 1 : AL().cels.length; const start = at;
  for (const k of clip) { linked().forEach((L, j) => { const n = PR.newCel(P, k.parts[j] || k.parts[0]); if (!k.parts[j] && j > 0 && isEt()) n.c.getContext('2d').clearRect(0, 0, P.w, P.h); n.hold = k.hold; n.label = k.label; n._drawn = true; L.cels.splice(at, 0, n); }); at++; }
  goCel(at - 1); refresh(); dirty();
}
function labelCels(a) {
  const cols = [null, '#FF405F', '#f08a24', '#f2c12e', '#3fae5b', '#4342FF', '#8a4fd1'];
  menu(a, cols.map((c) => ({ label: c ? '●  ' + ({ '#FF405F': 'Rojo', '#f08a24': 'Naranja', '#f2c12e': 'Amarillo', '#3fae5b': 'Verde', '#4342FF': 'Azul', '#8a4fd1': 'Morado' })[c] : 'Sin etiqueta', run: () => { pushStruct(); const idx = selIdx(); linked().forEach((L) => idx.forEach((i) => L.cels[i] && (L.cels[i].label = c))); renderPanel(); dirty(); } })));
}
function clearDrawing() { const c = curCel(); if (!c) return; pushPx(c); c.c.getContext('2d').clearRect(0, 0, P.w, P.h); touched(c); refresh(); }
function deleteCels() {
  const idx = selIdx(); if (!idx.length) return; const set = new Set(idx);
  pushStruct(); linked().forEach((L) => (L.cels = L.cels.filter((_, i) => !set.has(i)))); sel.clear();
  if (AL().cels.length) goCel(Math.min(Math.min(...idx), AL().cels.length - 1)); refresh(); dirty();
  toast(idx.length === 1 ? 'Dibujo borrado (puedes deshacer)' : idx.length + ' dibujos borrados (puedes deshacer)');
}
function setHold(cel, h) {
  pushStruct(); const i = AL().cels.indexOf(cel); h = clamp(h, 1, 240);
  if (i >= 0) linked().forEach((L) => L.cels[i] && (L.cels[i].hold = h)); else cel.hold = h;
  refresh(); dirty();
}

/* ============ pestañas Boceto · Línea · Color ============ */
const STAGE_BRUSH = { boceto: ['blue', 'pencil', 'pencil2B', 'red', 'charcoal', 'soft', 'nib', 'tech'], linea: ['nib', 'tech', 'ink', 'fine', 'hard'], color: ['marker', 'soft', 'ink', 'nib', 'tech', 'charcoal', 'hard'] };
const STAGES = [['boceto', 'Boceto', '', 'pencil'], ['linea', 'Vector', '', 'node'], ['color', 'Color', '', 'drop']];
function renderStageBar() {
  const bar = $('stageBar'); if (!bar) return; bar.classList.toggle('hide', !isEt());
  if (!isEt()) { bar.innerHTML = ''; delete bar.dataset.key; delete document.body.dataset.stage; return; }
  const k = AL().kind, show = T.sketchShow !== false; document.body.dataset.stage = k;
  const key = k + '|' + show; if (bar.dataset.key === key) return; bar.dataset.key = key;
  const at = STAGES.findIndex((q) => q[0] === k), was = bar.querySelector('.steps');
  if (was) { was.style.setProperty('--at', at); was.querySelectorAll('.st').forEach((b, i) => { b.classList.toggle('on', i === at); b.setAttribute('aria-selected', i === at); }); while (was.nextSibling) was.nextSibling.remove(); }
  else bar.innerHTML = `<div class="steps" role="tablist" style="--at:${at}"><i class="glide"></i>${STAGES.map(([id, n, c, ic], i) => `<button role="tab" aria-selected="${id === k}" class="st ${id === k ? 'on' : ''}" data-st="${id}">${ico(ic)}<span>${n}</span></button>`).join('')}</div>`;
  bar.insertAdjacentHTML('beforeend', (k === 'boceto' ? '' : `<button class="ib ${show ? 'on' : ''}" id="sbEye" title="El boceto que se ve debajo" aria-label="Boceto debajo">${ico(show ? 'eye' : 'eyeoff')}</button>`)
    + (k === 'linea' ? `<button class="tb go" id="sbVec" title="Convierte el boceto en líneas limpias">${ico('pen')}<span>Pasar a vector</span></button>` : k === 'color' ? `<button class="tb go" id="sbAll" title="Lleva estos colores a los otros dibujos">${ico('fill')}<span>Pintar los demás</span></button>` : ''));
  bar.querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => setStage(b.dataset.st)));
  if ($('sbEye')) $('sbEye').onclick = (e) => sketchPop(e.currentTarget);
  if ($('sbVec')) $('sbVec').onclick = vectorizeBox;
  if ($('sbAll')) $('sbAll').onclick = paintOthersBox;
}
function sketchPop(a) {
  const p = pop(a, `<h3>Boceto debajo</h3><label class="chk sw"><span>Mostrar el boceto</span><input type="checkbox" id="skS" ${T.sketchShow !== false ? 'checked' : ''}></label>
    <div class="lrow"><span>Intensidad</span><input type="range" id="skO" min="5" max="100" value="${T.sketchOp ?? 35}"><b id="skV">${T.sketchOp ?? 35}%</b></div>
    ${AL().kind === 'color' ? `<label class="chk sw"><span>El bote respeta también las líneas del boceto</span><input type="checkbox" id="skF" ${T.fillSketch ? 'checked' : ''}></label>` : ''}`);
  p.querySelector('#skS').onchange = (e) => { T.sketchShow = e.target.checked; saveT(); renderLayers(); };
  p.querySelector('#skO').oninput = (e) => { T.sketchOp = +e.target.value; T.sketchShow = true; p.querySelector('#skS').checked = true; p.querySelector('#skV').textContent = e.target.value + '%'; saveT(); renderLayers(); };
  if (p.querySelector('#skF')) p.querySelector('#skF').onchange = (e) => { T.fillSketch = e.target.checked; saveT(); };
}
export function setStage(kind) {
  if (!isEt()) return; const i = P.layers.findIndex((L) => L.kind === kind); if (i < 0 || i === P.al) return;
  commitFloat(); T.stageBrush = T.stageBrush || {};
  const prev = AL().kind; if (T.tool === 'brush') T.stageBrush[prev] = T.brush;
  P.al = i; if (T.stageBrush[kind]) T.brush = T.stageBrush[kind];
  if (!T.stageBrush[kind]) T.brush = STAGE_BRUSH[kind][0];
  if (kind !== 'color' && (T.tool === 'fill' || T.tool === 'lassofill')) T.tool = 'brush';
  if (kind === 'color' && T.tool === 'brush' && !T.stageBrush.color) T.brush = 'marker';
  saveT(); syncTools(); refresh(); dirty();
}

/* ============ pasar el boceto a vector (líneas limpias en la pestaña Línea) ============ */
let tracerReady = null;
function loadTracer() { return tracerReady || (tracerReady = new Promise((res, rej) => { if (window.ImageTracer) return res(); const sc = document.createElement('script'); sc.src = 'vendor/imagetracer.js'; sc.onload = res; sc.onerror = () => rej(new Error('No se pudo cargar el vectorizador')); document.head.append(sc); })); }
function vectorizeBox() {
  const b = modal(`<h2>Pasar a vector</h2><p>Protop lee las líneas de tu boceto y las vuelve líneas limpias y suaves en la pestaña <b>Vector</b>. El boceto no se toca.</p>
    <label class="fld">¿Qué dibujos?<select id="vzW"><option value="one">Solo este dibujo</option><option value="all">Todos los dibujos (${AL().cels.length})</option></select></label>
    <label class="fld">Detalle<select id="vzD"><option value="1">Más suave (pocas curvas)</option><option value="2" selected>Normal</option><option value="3">Más fiel al boceto</option></select></label>
    <div class="grid2"><label class="fld">Grosor extra<select id="vzT"><option value="0">Igual al boceto</option><option value="1" selected>Un poco más grueso</option><option value="2">Grueso</option></select></label>
    <label class="fld">Color de la línea<input type="color" id="vzC" value="${T.color === '#3b7ae6' ? '#15162c' : T.color}" style="height:44px"></label></div>
    <label class="chk"><input type="checkbox" id="vzR" checked> Reemplazar lo que ya hay en Línea</label>
    <div class="bar hide" id="vzBar"><i></i></div><p class="small mute" id="vzMsg" style="margin-top:8px"></p>
    <div class="mbtns"><button data-close>Cancelar</button><button class="primary" id="vzGo">${ico('pen')}Pasar a vector</button></div>`);
  b.querySelector('#vzGo').onclick = async () => {
    const go = b.querySelector('#vzGo'); go.disabled = true; b.querySelector('#vzBar').classList.remove('hide');
    const all = $('vzW').value === 'all', det = +$('vzD').value, thick = +$('vzT').value, color = $('vzC').value, replace = $('vzR').checked;
    try {
      await loadTracer();
      const SK = stageLayer('boceto'), LN = stageLayer('linea'); const c0 = cur(); const idx = all ? SK.cels.map((_, i) => i) : (c0 ? [c0.i] : []);
      pushStruct();
      for (let k = 0; k < idx.length; k++) {
        const i = idx[k]; const src = SK.cels[i]; let dst = LN.cels[i]; if (!src) continue;
        if (!dst) { dst = PR.newCel(P); LN.cels[i] = dst; }
        $('vzMsg').textContent = `Dibujo ${i + 1} de ${SK.cels.length}…`;
        undoS.push({ t: 'px', cel: dst, d: dst.c.getContext('2d').getImageData(0, 0, P.w, P.h) });
        await traceInto(src.c, dst.c, { det, thick, color, replace });
        touched(dst, true); b.querySelector('#vzBar i').style.width = ((k + 1) / idx.length * 100) + '%'; await sleep(0);
      }
      trimUndo(); updUndo(); closeModal(); refresh(); dirty(); toast(idx.length === 1 ? 'Listo: el dibujo pasó a vector' : `Listo: ${idx.length} dibujos pasaron a vector`);
    } catch (e) { $('vzMsg').textContent = 'No se pudo: ' + (e.message || e); go.disabled = false; }
  };
}
async function traceInto(srcC, dstC, o) {
  // 1) boceto a blanco y negro, a un tamaño cómodo para trazar
  const k = Math.min(1, 1400 / Math.max(P.w, P.h)); const w = Math.round(P.w * k), h = Math.round(P.h * k);
  const t = mk(w, h), x = t.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
  x.filter = `blur(${o.thick ? 0.8 + o.thick * 0.6 : 0.6}px)`; x.drawImage(srcC, 0, 0, w, h); x.filter = 'none';
  const img = x.getImageData(0, 0, w, h), d = img.data; const thr = o.thick === 2 ? 235 : o.thick === 1 ? 222 : 205;
  for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; const v = l < thr ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
  // 2) trazar: contornos en curvas
  const opts = { ltres: o.det === 1 ? 2.5 : o.det === 3 ? 0.6 : 1.2, qtres: o.det === 1 ? 2.5 : o.det === 3 ? 0.6 : 1.2, pathomit: 6, rightangleenhance: false, colorsampling: 0, numberofcolors: 2, mincolorratio: 0, colorquantcycles: 1,
    pal: [{ r: 0, g: 0, b: 0, a: 255 }, { r: 255, g: 255, b: 255, a: 255 }], blurradius: 0, strokewidth: 0, linefilter: true, scale: 1, roundcoords: 1, viewbox: false, desc: false };
  const td = window.ImageTracer.imagedataToTracedata(img, opts);
  // 3) dibujar solo las formas negras, como trazos limpios
  const out = dstC.getContext('2d'); if (o.replace) out.clearRect(0, 0, P.w, P.h);
  out.save(); out.scale(1 / k, 1 / k); out.fillStyle = o.color;
  const layer = td.layers[0] || [];
  for (const pth of layer) {
    if (pth.isholepath) continue;
    const p2 = new Path2D(); segs(p2, pth.segments);
    for (const hi of pth.holechildren || []) segs(p2, layer[hi].segments);
    out.fill(p2, 'evenodd');
  }
  out.restore();
}
function segs(p2, sg) {
  if (!sg || !sg.length) return; p2.moveTo(sg[0].x1, sg[0].y1);
  for (const q of sg) { if (q.type === 'L') p2.lineTo(q.x2, q.y2); else p2.quadraticCurveTo(q.x2, q.y2, q.x3, q.y3); }
  p2.closePath();
}

/* ============ capas ============ */
function addLayer(below) {
  pushStruct(); const L = PR.newLayer(P, 'Animación ' + (P.layers.filter((l) => /^Animación/.test(l.name)).length + 1));
  P.layers.splice(below ? P.al : P.al + 1, 0, L); P.al = below ? P.al : P.al + 1; refresh(); dirty();
}
function layerMenu(a, i = P.al) {
  const L = P.layers[i];
  menu(a, [
    { icon: 'text', label: 'Cambiar nombre', run: () => promptBox('Nombre de la capa', 'Nombre', L.name, (v) => { pushStruct(); L.name = v; refresh(); dirty(); }) },
    { icon: L.visible ? 'eyeoff' : 'eye', label: L.visible ? 'Ocultar capa' : 'Mostrar capa', run: () => { L.visible = !L.visible; refresh(); dirty(); } },
    { icon: L.locked ? 'unlock' : 'lock', label: L.locked ? 'Desbloquear' : 'Bloquear', run: () => { L.locked = !L.locked; refresh(); dirty(); } },
    { icon: 'sliders', label: `Opacidad (${Math.round(L.opacity * 100)}%)`, run: () => opacityBox(L) },
    '-',
    { icon: 'up', label: 'Subir capa', disabled: i >= P.layers.length - 1, run: () => { pushStruct(); [P.layers[i], P.layers[i + 1]] = [P.layers[i + 1], P.layers[i]]; if (P.al === i) P.al++; refresh(); dirty(); } },
    { icon: 'down', label: 'Bajar capa', disabled: i <= 0, run: () => { pushStruct(); [P.layers[i], P.layers[i - 1]] = [P.layers[i - 1], P.layers[i]]; if (P.al === i) P.al--; refresh(); dirty(); } },
    { icon: 'dup', label: 'Duplicar capa', run: () => { pushStruct(); const n = PR.newLayer(P, L.name + ' copia'); n.opacity = L.opacity; n.cels = L.cels.map((c) => { const x = PR.newCel(P, c.c); x.hold = c.hold; x.label = c.label; return x; }); P.layers.splice(i + 1, 0, n); P.al = i + 1; refresh(); dirty(); } },
    { icon: 'trash', label: 'Borrar capa', disabled: P.layers.length <= 1, run: () => confirmBox('¿Borrar la capa?', `Se borra «${L.name}» con todos sus dibujos. Puedes deshacer.`, 'Borrar capa', () => { pushStruct(); P.layers.splice(i, 1); P.al = clamp(P.al, 0, P.layers.length - 1); refresh(); dirty(); }) },
  ]);
}
function opacityBox(L) {
  const b = modal(`<h2>Opacidad de «${esc(L.name)}»</h2><div class="lrow" style="display:flex;gap:12px;align-items:center"><input type="range" id="opR" min="5" max="100" value="${Math.round(L.opacity * 100)}" style="flex:1"><b id="opV">${Math.round(L.opacity * 100)}%</b></div><div class="mbtns"><button class="primary" data-close>Listo</button></div>`);
  b.querySelector('#opR').oninput = (e) => { L.opacity = +e.target.value / 100; b.querySelector('#opV').textContent = e.target.value + '%'; renderLayers(); dirty(); };
}

/* ============ panel de abajo: Capa, Línea de tiempo, X-Sheet ============ */
function setPanel(v) { T.panel = v; saveT(); document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === v)); renderPanel(); }
function renderCelbar() { // solo proyectos antiguos, que todavía usan capas
  const b = $('celBar'); if (isEt()) { b.innerHTML = ''; return; } const L = AL();
  b.innerHTML = `<button id="cbLayer" class="sm" title="Opciones de la capa">${ico(L.locked ? 'lock' : 'layers')}<span>${esc(L.name)}</span>${ico('down')}</button><button class="sm" id="cbAddL">${ico('plus')}<span>Capa</span></button>`;
  $('cbLayer').onclick = (e) => { const a = e.currentTarget; menu(a, [...P.layers.map((x, i) => ({ icon: i === P.al ? 'check' : 'layers', label: x.name, run: () => { commitFloat(); P.al = i; refresh(); } })).reverse(), '-', { icon: 'sliders', label: 'Opciones de «' + L.name + '»', run: () => layerMenu($('cbLayer')) }]); };
  $('cbAddL').onclick = () => addLayer(false);
}
export function renderPanel() {
  if (!P) return; renderCelbar(); const body = $('panelBody'), view2 = S.pro ? T.panel : 'cards', bot = $('bottom');
  document.body.classList.toggle('picking', selMode); $('pkN').textContent = sel.size ? sel.size + (sel.size === 1 ? ' elegido' : ' elegidos') : 'Toca los dibujos';
  const k = view2 + (S.pro && T.big ? ' big' : ''); if (body.dataset.k !== k) { body.dataset.k = k; body.className = 'panelbody ' + k; setTimeout(fit, 40); }
  bot.classList.toggle('big', !!T.big && S.pro);
  if (view2 === 'timeline') return renderTimeline(body);
  if (view2 === 'xsheet') return renderXSheet(body);
  renderCards(body);
}
function markPanel(seen) {
  const c = cur();
  document.querySelectorAll('.card').forEach((el) => {
    const on = !!c && +el.dataset.i === c.i; if (on !== el.classList.contains('cur')) el.classList.toggle('cur', on);
    if (on) { el.style.setProperty('--k', P.frame - c.start); if (playing || seen) keepSeen(el); }
  });
  const ph = document.querySelector('.tl-play'); if (ph) ph.style.left = (P.frame * cw + cw / 2) + 'px';
  document.querySelectorAll('.xs tr[data-f]').forEach((r) => r.classList.toggle('cur', +r.dataset.f === P.frame));
}
// el ancho del dibujo cuenta su tiempo: cada fotograma más lo alarga
const FW = 16, CW0 = 68;
const cardW = (h) => CW0 + (Math.min(h, 12) - 1) * FW + Math.max(0, h - 12) * 5;
const holdText = (h) => (h === 1 ? '1 fot.' : cardW(h) > 120 ? frames(h) : h + ' fot.');
function keepSeen(el) { const s = el.parentElement, add = 62; if (el.offsetLeft < s.scrollLeft) s.scrollLeft = el.offsetLeft - 8; else if (el.offsetLeft + el.offsetWidth > s.scrollLeft + s.clientWidth - add) s.scrollLeft = el.offsetLeft + el.offsetWidth - s.clientWidth + add; }
function paintHold(el, h) { el.style.width = cardW(h) + 'px'; el.style.setProperty('--n', h); el.querySelector('.hold b').textContent = holdText(h); }
function renderCards(body) {
  const L = AL(); const c = cur();
  const sc = body.querySelector('.cards')?.scrollLeft || 0;
  body.innerHTML = `<div class="cards" id="cards">${L.cels.map((cel, i) => `<div class="card ${c && c.i === i ? 'cur' : ''} ${sel.has(cel) ? 'sel' : ''}" data-i="${i}" style="width:${cardW(cel.hold)}px;--n:${cel.hold};--k:${c && c.i === i ? P.frame - c.start : 0}">
      <div class="cth"><span data-th="${i}"></span><span class="num" ${cel.label ? `style="background:${cel.label};color:#fff"` : ''}>${i + 1}</span></div>
      <div class="tk"><i></i></div><div class="hold"><b title="Escribir cuántos fotogramas dura">${holdText(cel.hold)}</b></div><i class="grip" title="Arrastra para darle más o menos tiempo"></i></div>`).join('')}
    <button class="addcard" id="cdAdd" title="Agregar un dibujo en blanco" aria-label="Agregar un dibujo">${ico('plus')}</button></div>`;
  body.querySelectorAll('[data-th]').forEach((s) => { const i = +s.dataset.th; const cel = L.cels[i]; const t = thumbFor(i, cel); if (P.paper !== 'transparent') t.style.background = P.paper; s.replaceWith(t); });
  const cards = $('cards'); cards.scrollLeft = sc;
  const cur2 = cards.querySelector('.card.cur'); if (cur2) keepSeen(cur2);
  holdMenu(cards);
  cards.onclick = (ev) => {
    if (heldT) { heldT = false; return; }
    const e = { target: downT && cards.contains(downT) ? downT : ev.target, shiftKey: ev.shiftKey }; downT = null; // donde cayó el dedo de verdad: Android corre el toque al botón más cercano
    if (e.target.closest('#cdAdd')) return addBlankEnd();
    const card = e.target.closest('.card'); if (!card) return; const i = +card.dataset.i; const cel = L.cels[i], was = cur()?.i === i && !playing;
    const hb = e.target.closest('[data-h]'); if (hb) return setHold(cel, cel.hold + +hb.dataset.h);
    if (was && e.target.closest('.hold b')) return promptBox('Tiempo del dibujo', '¿Cuántos fotogramas dura?', String(cel.hold), (v) => setHold(cel, parseInt(v) || 1));
    if (!selMode && was) return cardMenu(i);
    stop(); commitFloat();
    if (selMode) { if (e.shiftKey && sel.size) { const ids = [...sel].map((x) => L.cels.indexOf(x)); const a = Math.min(...ids, i), b = Math.max(...ids, i); for (let k = a; k <= b; k++) sel.add(L.cels[k]); } else sel.has(cel) ? sel.delete(cel) : sel.add(cel); }
    goCel(i); moved();
  };
}
const tcache = new WeakMap();
function thumbFor(i, cel) {
  const et = isEt(), key = et ? P.layers.map((L) => { const c = L.cels[i]; return c ? c.id + (c.v || '') + L.visible + L.opacity : '-'; }).join('|') + P.al : cel.id + (cel.v || '');
  let e = tcache.get(cel); if (e && e.key === key && e.t.height === Math.round(128 * P.h / P.w)) { if (et) e.t.dataset.idx = i; return e.t; }
  const t = mk(128, Math.round(128 * P.h / P.w)); if (et) { t.dataset.idx = i; compositeIdx(t.getContext('2d'), i, t.width, t.height); } else { t.dataset.cel = cel.id; t.getContext('2d').drawImage(cel.c, 0, 0, t.width, t.height); }
  tcache.set(cel, { key, t }); return t;
}
// arrastrar el borde derecho: más o menos tiempo
function dragHold(cards, card, e) {
  e.preventDefault(); heldT = true; stop(); commitFloat(); if (lockedMsg()) return; const i = +card.dataset.i, cel = AL().cels[i], h0 = cel.hold, x0 = e.clientX; let h = h0;
  const tip = document.createElement('div'); tip.className = 'htip'; document.body.append(tip); card.classList.add('sizing');
  const paint = () => { tip.textContent = `${frames(h)} · ${secs(h)}`; const r = card.getBoundingClientRect(); tip.style.left = clamp(r.right, 80, innerWidth - 80) + 'px'; tip.style.top = r.top - 40 + 'px'; }; paint();
  const mv = (ev) => { const w = cardW(h0) + ev.clientX - x0; let n = 1; while (n < 240 && w > (cardW(n) + cardW(n + 1)) / 2) n++; if (n !== h) { h = n; paintHold(card, h); paint(); } };
  const up = (ev) => { cards.removeEventListener('pointermove', mv); cards.removeEventListener('pointerup', up); cards.removeEventListener('pointercancel', up); tip.remove(); card.classList.remove('sizing'); if (ev.type === 'pointerup' && h !== h0) setHold(cel, h); else renderPanel(); };
  try { cards.setPointerCapture(e.pointerId); } catch (x) {}
  cards.addEventListener('pointermove', mv); cards.addEventListener('pointerup', up); cards.addEventListener('pointercancel', up);
}
// mantener presionado (o clic derecho): opciones. Mantener y mover (o arrastrar con el mouse): cambiar el orden
let heldT = false, downT = null;
function holdMenu(cards) {
  let t = 0, h = null; // h = tarjeta tomada
  const open = (i) => { heldT = true; navigator.vibrate?.(15); cardMenu(i); };
  const quit = () => { clearTimeout(t); cancelAnimationFrame(h?.raf); cards.classList.remove('sorting'); cards.querySelectorAll('.card').forEach((c) => { c.style.transform = ''; c.classList.remove('lift'); }); h = null; };
  const place = () => { // las demás tarjetas se corren para mostrar dónde va a caer
    const cx = h.x + cards.scrollLeft, GAP = 5; let at = 0; const rest = h.list.filter((c) => !h.grp.has(c.i)), grp = h.list.filter((c) => h.grp.has(c.i));
    rest.forEach((c) => { if (c.mid < cx) at++; }); h.at = at; let x = h.list[0].left; const gw = grp.reduce((s, c) => s + c.w + GAP, 0);
    rest.forEach((c, k) => { if (k === at) x += gw; c.el.style.transform = `translateX(${x - c.left}px)`; x += c.w + GAP; });
    let gx = h.list[h.i].left - grp.filter((c) => c.i < h.i).reduce((s, c) => s + c.w + GAP, 0) + cx - h.x0; grp.forEach((c) => { c.el.style.transform = `translateX(${gx - c.left}px) translateY(-4px)`; gx += c.w + GAP; });
  };
  const start = (e) => {
    closeMenu(); heldT = true; h.drag = true; cards.classList.add('sorting'); const els = [...cards.querySelectorAll('.card')]; h.list = els.map((el, i) => ({ el, i, left: el.offsetLeft, w: el.offsetWidth, mid: el.offsetLeft + el.offsetWidth / 2 }));
    const cel = AL().cels[h.i]; h.grp = new Set(selMode && sel.has(cel) ? selIdx() : [h.i]); h.x0 = h.sx + h.scroll; h.list.forEach((c) => c.el.classList.toggle('lift', h.grp.has(c.i))); try { cards.setPointerCapture(e.pointerId); } catch (x) {}
    const roll = () => { if (!h) return; const r = cards.getBoundingClientRect(), v = h.x < r.left + 50 ? -9 : h.x > r.right - 50 ? 9 : 0; if (v) { cards.scrollLeft += v; place(); } h.raf = requestAnimationFrame(roll); }; roll();
  };
  cards.onpointerdown = (e) => {
    heldT = false; downT = document.elementFromPoint(e.clientX, e.clientY) || e.target; quit(); const card = e.target.closest('.card'); if (!card || e.button) return; if (e.target.closest('.grip')) return dragHold(cards, card, e); if (downT.closest('.hold button,.cmore')) return;
    h = { i: +card.dataset.i, sx: e.clientX, sy: e.clientY, x: e.clientX, scroll: cards.scrollLeft, mouse: e.pointerType === 'mouse', ready: false }; t = setTimeout(() => { if (h) { h.ready = true; open(h.i); } }, 420);
  };
  cards.onpointermove = (e) => {
    if (!h) return; h.x = e.clientX; const far = Math.hypot(e.clientX - h.sx, e.clientY - h.sy) > 9;
    if (!h.drag) { if (!far) return; clearTimeout(t); if (!h.ready && !h.mouse) { h = null; return; } start(e); } place();
  };
  cards.onpointerup = () => { const g = h; if (!g?.drag) { clearTimeout(t); h = null; return; } const idx = [...g.grp].sort((a, b) => a - b), at = g.at ?? g.i; quit(); reorder(idx, at); };
  cards.onpointercancel = quit;
  cards.addEventListener('touchmove', (e) => { if (h && h.ready) e.preventDefault(); }, { passive: false }); // ya tomada: el dedo mueve la tarjeta, no la lista
  cards.oncontextmenu = (e) => { e.preventDefault(); if (h?.drag) return; clearTimeout(t); const card = e.target.closest('.card'); if (card && !heldT) { open(+card.dataset.i); heldT = false; } };
}
function reorder(idx, at) {
  if (idx.every((v, k) => v === at + k)) return; if (lockedMsg()) return; const g = new Set(idx), first = AL().cels[idx[0]]; pushStruct();
  linked().forEach((L) => { const mv = idx.map((i) => L.cels[i]).filter(Boolean), rest = L.cels.filter((_, i) => !g.has(i)); rest.splice(at, 0, ...mv); L.cels = rest; });
  goCel(AL().cels.indexOf(first)); refresh(); dirty();
}
function cardMenu(i) {
  stop(); commitFloat(); if (selMode && !sel.has(AL().cels[i])) sel.add(AL().cels[i]); goCel(i); refresh({ noPanel: true }); markPanel(); // sin redibujar las tarjetas: el dedo sigue encima
  const a = document.querySelector(`.card[data-i="${i}"]`); if (!a) return; const n = selIdx().length, N = AL().cels.length, cel = AL().cels[i];
  const A = [['dup', 'Duplicar', duplicateCel], ['blank', 'En blanco después', insertBlank], ['prev', 'Mover antes', () => moveCel(-1), i === 0], ['next', 'Mover después', () => moveCel(1), i >= N - 1],
    ['copy', 'Copiar', copyCels], ['paste', 'Pegar después', pasteCels, !clip], ['select', 'Elegir varios', () => { selMode = true; sel = new Set([cel]); renderPanel(); }], ['tag', 'Etiqueta', () => labelCels(document.querySelector('.card.cur') || $('bottom'))],
    ['replace', 'Cambiar por imagen', replaceDrawing], ['sort', n > 1 ? 'Invertir los elegidos' : 'Invertir todo', reverseCels], ['clear', 'Limpiar', clearDrawing], ['trash', n > 1 ? `Borrar los ${n}` : 'Borrar', deleteCels, false, 1]];
  const p = pop(a, `<h3>${n > 1 ? n + ' dibujos elegidos' : 'Dibujo ' + (i + 1)}</h3><div class="ctime"><button data-d="-1" aria-label="Menos tiempo">${ico('minus')}</button><span><b></b><small></small></span><button data-d="1" aria-label="Más tiempo">${ico('plus')}</button></div>
    <div class="cacts">${A.map(([ic, t, , off, red], k) => `<button data-k="${k}" ${off ? 'disabled' : ''} class="${red ? 'dangerTxt' : ''}">${ico(ic)}<span>${t}</span></button>`).join('')}</div>`, 'cpop');
  const time = () => { p.querySelector('.ctime b').textContent = frames(cel.hold); p.querySelector('.ctime small').textContent = secs(cel.hold); }; time();
  p.onclick = (e) => { const d = e.target.closest('[data-d]'), k = e.target.closest('[data-k]'); if (d) { setHold(cel, cel.hold + +d.dataset.d); time(); } else if (k) { p.remove(); A[+k.dataset.k][2](); } };
}
let cw = 26;
function renderTimeline(body) {
  const n = Math.max(len() + 12, 48); const sc = body.scrollLeft, st = body.scrollTop;
  const rows = P.layers.map((L, i) => ({ L, i })).reverse();
  const inout = P.inM != null || P.outM != null ? `<div class="tl-inout" style="left:${(P.inM ?? 0) * cw}px;width:${((P.outM ?? len() - 1) - (P.inM ?? 0) + 1) * cw}px"></div>` : '';
  body.innerHTML = `<div class="tl"><div class="tl-heads"><div class="tl-ruler" style="padding-left:8px;font-weight:600">${isEt() ? 'Etapas' : 'Capas'}</div>
      ${rows.map(({ L, i }) => `<div class="tl-head ${i === P.al ? 'cur' : ''}" data-l="${i}"><button data-a="vis" title="Mostrar u ocultar">${ico(L.visible ? 'eye' : 'eyeoff')}</button><button data-a="lock" title="Bloquear">${ico(L.locked ? 'lock' : 'unlock')}</button><span class="nm">${esc(L.name)}</span><button data-a="more" title="Opciones">${ico('more')}</button></div>`).join('')}
      ${isEt() ? '' : `<div class="tl-head-add"><button class="sm" id="tlAdd">${ico('plus')}Capa</button></div>`}</div>
    <div class="tl-body" style="width:${n * cw}px"><div class="tl-ruler">${Array.from({ length: n }, (_, f) => `<span style="position:absolute;left:${f * cw}px;width:${cw}px;text-align:center">${(f + 1) % 5 === 0 || f === 0 ? f + 1 : '·'}</span>`).join('')}${inout}</div>
      ${rows.map(({ L, i }) => { let s = 0; return `<div class="tl-row" data-l="${i}">${L.cels.map((c, k) => { const x = s; s += c.hold; const isCur = i === P.al && P.frame >= x && P.frame < s; return `<div class="tl-cel ${isCur ? 'cur' : ''}" data-l="${i}" data-k="${k}" style="left:${x * cw + 1}px;width:${c.hold * cw - 2}px;${c.label ? 'box-shadow:inset 0 -3px 0 ' + c.label : ''}"><span data-th="${i}:${k}"></span><span>${k + 1}</span><i class="grip" data-g="${i}:${k}"></i></div>`; }).join('')}</div>`; }).join('')}
      <div class="tl-play" style="left:${P.frame * cw + cw / 2}px"></div></div></div>`;
  body.scrollLeft = sc; body.scrollTop = st;
  body.querySelectorAll('[data-th]').forEach((s) => { const [i, k] = s.dataset.th.split(':').map(Number); const cel = P.layers[i].cels[k]; if (cel.hold * cw < 44) { s.remove(); return; } const t = mk(60, Math.round(60 * P.h / P.w)); t.dataset.cel = cel.id; t.getContext('2d').drawImage(cel.c, 0, 0, t.width, t.height); s.replaceWith(t); });
  if ($('tlAdd')) $('tlAdd').onclick = () => addLayer(false);
  body.querySelector('.tl-heads').onclick = (e) => {
    const h = e.target.closest('.tl-head'); if (!h) return; const i = +h.dataset.l; const L = P.layers[i]; const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'vis') { L.visible = !L.visible; refresh(); dirty(); return; }
    if (a === 'lock') { L.locked = !L.locked; refresh(); dirty(); return; }
    if (a === 'more') return layerMenu(e.target.closest('button'), i);
    commitFloat(); P.al = i; refresh();
  };
  const tb = body.querySelector('.tl-body');
  tb.onpointerdown = (e) => {
    const g = e.target.closest('.grip');
    if (g) { // arrastrar para cambiar el tiempo
      e.preventDefault(); const [i, k] = g.dataset.g.split(':').map(Number); const cel = P.layers[i].cels[k]; const h0 = cel.hold, x0 = e.clientX; pushStruct();
      const mv = (ev) => { const h = clamp(h0 + Math.round((ev.clientX - x0) / cw), 1, 240); (isEt() ? P.layers : [P.layers[i]]).forEach((L) => L.cels[k] && (L.cels[k].hold = h)); const el = g.parentElement; el.style.width = (h * cw - 2) + 'px'; };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); refresh(); dirty(); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); return;
    }
    const r = tb.getBoundingClientRect(); const f = Math.floor((e.clientX - r.left) / cw);
    const row = e.target.closest('[data-l]'); stop(); commitFloat();
    if (row) P.al = +row.dataset.l; P.frame = clamp(f, 0, len() + 40); refresh();
    const scrub = (ev) => { const ff = clamp(Math.floor((ev.clientX - r.left) / cw), 0, len() + 40); if (ff !== P.frame) { P.frame = ff; refresh({ noPanel: true }); markPanel(); } };
    const up = () => { removeEventListener('pointermove', scrub); removeEventListener('pointerup', up); renderPanel(); };
    addEventListener('pointermove', scrub); addEventListener('pointerup', up);
  };
}
function renderXSheet(body) {
  const n = len(); const rows = Math.max(n + 8, 24); const layers = P.layers.map((L, i) => ({ L, i })).reverse(); const st = body.scrollTop;
  const cell = (L, f) => { const c = PR.celAt(L, f); if (!c) return { t: '', cls: '' }; return c.start === f ? { t: String(c.i + 1), cls: 'c-on' } : { t: '|', cls: 'cont' }; };
  body.innerHTML = `<div class="xs"><div><table><thead><tr><th>Fot.</th>${layers.map(({ L }) => `<th>${esc(L.name)}</th>`).join('')}<th>Notas</th></tr></thead><tbody>
    ${Array.from({ length: rows }, (_, f) => `<tr data-f="${f}" class="${f === P.frame ? 'cur' : ''}"><td class="fr">${f + 1}</td>${layers.map(({ L, i }) => { const c = cell(L, f); return `<td class="${c.cls}" data-l="${i}">${c.t}</td>`; }).join('')}<td class="notes"><input data-n="${f}" value="${esc(P.notes[f] || '')}" aria-label="Nota del fotograma ${f + 1}"></td></tr>`).join('')}
    <tr><td colspan="${layers.length + 2}" class="mute" style="text-align:left">FIN · después del fotograma ${n}</td></tr></tbody></table></div>
    <div class="side"><label>INSTRUCCIONES DE CÁMARA</label><textarea id="xsCam" rows="4">${esc(P.camera || '')}</textarea><label>NOTAS GENERALES</label><textarea id="xsNotes" rows="6">${esc(P.xnotes || '')}</textarea></div></div>`;
  body.scrollTop = st;
  body.querySelector('tbody').onclick = (e) => { if (e.target.closest('input')) return; const tr = e.target.closest('tr[data-f]'); if (!tr) return; const td = e.target.closest('td[data-l]'); stop(); commitFloat(); if (td) P.al = +td.dataset.l; P.frame = +tr.dataset.f; refresh(); };
  body.querySelectorAll('input[data-n]').forEach((i) => (i.onchange = () => { if (i.value) P.notes[i.dataset.n] = i.value; else delete P.notes[i.dataset.n]; dirty(); }));
  $('xsCam').onchange = (e) => { P.camera = e.target.value; dirty(); }; $('xsNotes').onchange = (e) => { P.xnotes = e.target.value; dirty(); };
}

/* ============ reproducir ============ */
function range() {
  let a = P.inM ?? 0, b = P.outM ?? len() - 1;
  if (T.flip) { const L = AL(); const c = cur(); if (c) { const i0 = Math.max(0, c.i - T.flip), i1 = Math.min(L.cels.length - 1, c.i + T.flip); a = PR.celStart(L, i0); b = PR.celStart(L, i1) + L.cels[i1].hold - 1; } }
  return [a, Math.max(a, b)];
}
function togglePlay() { playing ? stop() : play(); }
function play() {
  commitFloat(); if (playing) return; playing = true;
  $('pPlay').innerHTML = ico('pause'); $('pPlay').title = 'Pausa (Espacio)';
  const q = T.quality === '1' ? 1 : Math.min(1, +T.quality / P.h);
  cPlay.width = Math.round(P.w * q); cPlay.height = Math.round(P.h * q); cPlay.classList.remove('hide');
  const ctx = cPlay.getContext('2d'); renderOnion();
  const [a, b] = range(); let f = P.frame >= a && P.frame <= b ? P.frame : a; const n = b - a + 1;
  const t0 = performance.now() - (f - a) * 1000 / P.fps; let last = -1;
  const tick = (now) => {
    if (!playing) return;
    let k = Math.floor((now - t0) * P.fps / 1000);
    if (k >= n) { if (!T.loop) { P.frame = b; stop(); return; } k %= n; }
    const fr = a + k;
    if (fr !== last) { last = fr; P.frame = fr; composite(ctx, fr, cPlay.width, cPlay.height, P.paper !== 'transparent', { screen: true }); counters(); markPanel(); }
    playT = requestAnimationFrame(tick);
  };
  playT = requestAnimationFrame(tick);
}
export function stop() {
  if (!playing) return; playing = false; cancelAnimationFrame(playT);
  cPlay.classList.add('hide'); $('pPlay').innerHTML = ico('play'); $('pPlay').title = 'Reproducir (Espacio)'; refresh();
}
function cine() { document.body.classList.add('cine'); $('cineX').classList.remove('hide'); setTimeout(() => { fit(); play(); }, 60); try { document.documentElement.requestFullscreen?.().catch(() => {}); } catch (e) {} }
function exitCine() { document.body.classList.remove('cine', 'focus'); $('cineX').classList.add('hide'); setTimeout(fit, 60); try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {} }

/* ============ importar ============ */
function importImages() {
  const b = modal(`<h2>Importar dibujos</h2><p>Elige fotos o escaneos de tus dibujos. Se ordenan por nombre (dibujo01, dibujo02…) y entran después del dibujo actual, en «${esc(AL().name)}».</p>
    <label class="opt"><input type="checkbox" id="imW" checked><span><b>Quitar el papel blanco</b><small>Deja solo la línea, para usar papel cebolla y colorear detrás</small></span></label>
    <label class="opt"><input type="checkbox" id="imG"><span><b>Pasar a gris</b><small>Útil si el escaneo salió amarillento</small></span></label>
    <label class="opt"><input type="checkbox" id="imF" checked><span><b>Ajustar al lienzo</b><small>Si no, se pone a su tamaño real, centrado</small></span></label>
    <div class="mbtns"><button data-close>Cancelar</button><button class="primary" id="imGo">${ico('image')}Elegir imágenes</button></div>`);
  b.querySelector('#imGo').onclick = () => { imp = { w: $('imW').checked, g: $('imG').checked, f: $('imF').checked }; closeModal(); $('fImgs').click(); };
}
let imp = { w: true, g: false, f: true };
function processImage(cnv, opt) {
  const x = cnv.getContext('2d'); const img = x.getImageData(0, 0, cnv.width, cnv.height); const d = img.data;
  for (let k = 0; k < d.length; k += 4) {
    if (!d[k + 3]) continue; const l = 0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2];
    if (opt.g) d[k] = d[k + 1] = d[k + 2] = l * 0.85;
    if (opt.w) { const a = clamp((232 - l) / 170, 0, 1); d[k + 3] *= a; if (!opt.g && a > 0) { const g = Math.min(1, (232 - l) / 232) * 0.25; d[k] *= 1 - g; d[k + 1] *= 1 - g; d[k + 2] *= 1 - g; } }
  }
  x.putImageData(img, 0, 0);
}
function placeImage(cnv, bmp, fitIt) {
  const x = cnv.getContext('2d'); const s = fitIt ? Math.min(P.w / bmp.width, P.h / bmp.height) : 1;
  const w = bmp.width * s, h = bmp.height * s; x.drawImage(bmp, (P.w - w) / 2, (P.h - h) / 2, w, h);
}
async function onImages(files) {
  files = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); if (!files.length) return;
  const L = AL(); if (L.locked) return toast('La capa está bloqueada');
  stop(); commitFloat(); pushStruct();
  const b = modal(`<h2>Importando…</h2><p id="imTxt"></p><div class="bar"><i id="imBar"></i></div>`);
  const c = cur(); let at = c ? c.i + 1 : L.cels.length; const startAt = at; let ok = 0;
  if (c && L.cels.length === 1 && isBlankQuick(c.cel) && !c.cel._drawn) { L.cels = []; at = 0; }
  const first = at;
  for (let i = 0; i < files.length; i++) {
    $('imTxt').textContent = `${i + 1} de ${files.length}: ${files[i].name}`;
    try { const bmp = await createImageBitmap(files[i]); const n = PR.newCel(P); placeImage(n.c, bmp, imp.f); bmp.close?.(); if (imp.w || imp.g) processImage(n.c, imp); n._drawn = true; L.cels.splice(at, 0, n); if (isEt()) P.layers.forEach((K) => { if (K !== L) K.cels.splice(at, 0, PR.newCel(P)); }); at++; ok++; } catch (e) {}
    $('imBar').style.width = ((i + 1) / files.length * 100) + '%'; await sleep(0);
  }
  closeModal(); if (L.cels.length) goCel(first); refresh(); dirty();
  toast(ok ? `${ok} ${ok === 1 ? 'dibujo importado' : 'dibujos importados'}` : 'No se pudo abrir ninguna imagen');
}
function replaceDrawing() { const c = curCel(); if (!c) return toast('Elige primero un dibujo'); $('fImg1').click(); }
async function onReplace(file) {
  const c = curCel(); if (!c || !file) return;
  try { const bmp = await createImageBitmap(file); pushPx(c); const x = c.c.getContext('2d'); x.clearRect(0, 0, P.w, P.h); placeImage(c.c, bmp, true); processImage(c.c, { w: true, g: false }); touched(c); refresh(); } catch (e) { toast('No se pudo abrir esa imagen'); }
}
function importVideo() { $('fVideo').click(); }
async function onVideo(file) {
  if (!file) return; const url = URL.createObjectURL(file); const v = document.createElement('video'); v.muted = true; v.src = url; v.playsInline = true;
  try { await new Promise((r, j) => { v.onloadedmetadata = r; v.onerror = j; }); } catch (e) { toast('No se pudo abrir ese video'); return; }
  const total = Math.min(Math.floor(v.duration * P.fps), 600);
  const b = modal(`<h2>Video de referencia</h2><p>${isEt() ? 'Se agregan al final, en la pestaña Boceto,' : 'Se crea una capa «Referencia» con'} ${total} fotogramas a ${P.fps} fps (máximo 600). Queda semitransparente y bloqueada para que dibujes encima.</p><div class="bar"><i id="vdBar"></i></div><div class="mbtns"><button data-close>Cancelar</button><button class="primary" id="vdGo">Importar</button></div>`);
  b.querySelector('#vdGo').onclick = async () => {
    b.querySelector('#vdGo').disabled = true; pushStruct(); const et = isEt(); const L = et ? stageLayer('boceto') : PR.newLayer(P, 'Referencia'); if (!et) { L.opacity = 0.45; L.locked = true; }
    for (let i = 0; i < total; i++) {
      v.currentTime = i / P.fps; await new Promise((r) => { v.onseeked = r; setTimeout(r, 1500); });
      const n = PR.newCel(P); placeImageAny(n.c, v, true); n._drawn = true; L.cels.push(n); if (et) P.layers.forEach((K) => { if (K !== L) K.cels.push(PR.newCel(P)); });
      $('vdBar').style.width = ((i + 1) / total * 100) + '%'; if (i % 4 === 0) await sleep(0);
    }
    if (!et) { P.layers.splice(1, 0, L); if (P.al >= 1) P.al++; } URL.revokeObjectURL(url); closeModal(); refresh(); dirty(); toast(et ? 'Video importado en el Boceto, al final de la animación' : 'Video importado en la capa «Referencia»');
  };
}
// placeImage para <video>: usa videoWidth/videoHeight
const _pi = placeImage;
function placeImageAny(cnv, src, f) { if (src instanceof HTMLVideoElement) { const x = cnv.getContext('2d'); const s = Math.min(P.w / src.videoWidth, P.h / src.videoHeight); const w = src.videoWidth * s, h = src.videoHeight * s; x.drawImage(src, (P.w - w) / 2, (P.h - h) / 2, w, h); } else _pi(cnv, src, f); }
export function bindFileInputs() {
  $('fImgs').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; onImages(f); };
  $('fImg1').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; onReplace(f); };
  $('fBrush').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) onBrushFiles(f); };
  $('fVideo').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; onVideo(f); };
}
export { placeImageAny };
