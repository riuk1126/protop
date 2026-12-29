// Exportar: video, GIF, secuencia PNG, imagen y proyecto
import { $, esc, sleep, mk, ico, modal, closeModal, toast } from './ui.js';
import { saveFile } from './platform.js';
import * as PR from './project.js';

const FORMATS = [
  ['video', 'Video MP4', 'Para redes, WhatsApp y editores de video', 'Recomendado'],
  ['gif', 'GIF animado', 'Imagen que se mueve sola; colores reducidos, sin sonido'],
  ['png', 'Secuencia PNG', 'Un PNG por fotograma, en un ZIP; puede ser transparente'],
  ['frame', 'Imagen del fotograma actual', 'Un solo PNG'],
  ['project', 'Proyecto .protop', 'Respaldo completo para abrirlo en otro equipo'],
];

export function openExport(api, preset = 'video') {
  const P = api.P; let fmt = preset;
  const n = api.len(); const hasRange = P.inM != null || P.outM != null;
  const b = modal(`<h2>Exportar animación</h2>
    <p>${esc(P.name)} · ${(n / P.fps).toLocaleString('es-PE', { maximumFractionDigits: 2 })} s · ${n} fotogramas a ${P.fps} fps</p>
    <div class="exg"><div>${FORMATS.map(([k, t, d, tag]) => `<button class="opt ${k === fmt ? 'on' : ''}" data-f="${k}"><span><b>${t}</b><small>${d}</small></span>${tag ? `<span class="tag">${tag}</span>` : ''}</button>`).join('')}</div>
    <div id="exOpts">
      <label class="fld">Tamaño<select id="exS"><option value="1">${P.w} × ${P.h}</option><option value="0.5">${Math.round(P.w / 2)} × ${Math.round(P.h / 2)}</option><option value="0.25">${Math.round(P.w / 4)} × ${Math.round(P.h / 4)}</option></select></label>
      <label class="fld">Qué exportar<select id="exR"><option value="all">Toda la animación</option>${hasRange ? '<option value="io" selected>Solo de Inicio a Final</option>' : ''}</select></label>
      <label class="fld">Repetir (video)<select id="exL"><option value="1">1 vez</option><option value="2">2 veces</option><option value="3">3 veces</option><option value="5">5 veces</option></select></label>
      <label class="chk"><input type="checkbox" id="exP" checked> Incluir el papel</label>
      ${P.mode === 'etapas' ? `<label class="chk"><input type="checkbox" id="exK" ${api.sketchInExport() ? 'checked' : ''}> Incluir el boceto</label>` : ''}
    </div></div>
    <div class="bar hide" id="exBar"><i></i></div><p class="small mute" id="exMsg" style="margin-top:8px"></p>
    <div class="mbtns"><button data-close>Cerrar</button><button class="primary" id="exGo">${ico('share')}Exportar</button></div>`, { wide: true });
  if (P.w * P.h > 2.2e6 && !window.VideoEncoder) b.querySelector('#exS').value = '0.5';
  const sync = () => { b.querySelectorAll('[data-f]').forEach((o) => o.classList.toggle('on', o.dataset.f === fmt)); b.querySelector('#exOpts').classList.toggle('hide', fmt === 'project'); b.querySelector('#exP').closest('label').classList.toggle('hide', fmt !== 'png' && fmt !== 'frame'); };
  b.querySelectorAll('[data-f]').forEach((o) => (o.onclick = () => { fmt = o.dataset.f; sync(); })); sync();
  const bar = b.querySelector('#exBar i'), msg = b.querySelector('#exMsg');
  const prog = (v, m) => { bar.style.width = Math.round(v * 100) + '%'; if (m) msg.textContent = m; };
  b.querySelector('#exGo').onclick = async () => {
    const go = b.querySelector('#exGo'); go.disabled = true; b.querySelector('#exBar').classList.remove('hide');
    const scale = +b.querySelector('#exS').value; const io = b.querySelector('#exR').value === 'io'; const loops = +b.querySelector('#exL').value; const paper = fmt === 'png' || fmt === 'frame' ? b.querySelector('#exP').checked : true;
    const a = io ? (P.inM ?? 0) : 0, z = io ? (P.outM ?? n - 1) : n - 1;
    const sk = b.querySelector('#exK'); const opt = { sketch: sk ? sk.checked : true };
    const xa = Object.assign(Object.create(api), { composite: (x, f, w, h, paper) => api.composite(x, f, w, h, paper, opt) });
    try {
      let file;
      if (fmt === 'video') file = await video(xa, a, z, scale, loops, prog);
      else if (fmt === 'gif') file = await gif(xa, a, z, scale, prog);
      else if (fmt === 'png') file = await pngs(xa, a, z, scale, paper, prog);
      else if (fmt === 'frame') { const c = canvasFor(P, scale); xa.composite(c.getContext('2d'), P.frame, c.width, c.height, paper && P.paper !== 'transparent'); file = { name: base(P) + `_f${P.frame + 1}.png`, blob: await new Promise((r) => c.toBlob(r, 'image/png')) }; }
      else { await api.saveNow(); file = { name: base(P) + '.protop', blob: await PR.toFile(P, (v) => prog(v, 'Empaquetando dibujos…')) }; }
      prog(1, 'Guardando…');
      const where = await saveFile(file.name, file.blob);
      if (where) { msg.textContent = `Listo: ${file.name} se guardó en ${where}.`; toast('Exportado ✓'); }
      else msg.textContent = 'Cancelado.';
    } catch (e) { console.error(e); msg.textContent = 'No se pudo exportar: ' + (e?.message || e); }
    go.disabled = false;
  };
}
const base = (P) => (P.name || 'animacion').replace(/[^\w\- áéíóúñÁÉÍÓÚÑ]/g, '').trim().replace(/\s+/g, '-') || 'animacion';
function canvasFor(P, s) { return mk(Math.max(2, Math.round(P.w * s / 2) * 2), Math.max(2, Math.round(P.h * s / 2) * 2)); }

// Lienzos más grandes que Full HD: se codifica fotograma por fotograma, sin apuro, para que ninguno se pierda
async function videoBig(api, a, z, scale, loops, prog) {
  const P = api.P, c = canvasFor(P, scale), x = c.getContext('2d'), W = c.width, H = c.height; if (W * H <= 1920 * 1088 || !window.VideoEncoder) return null;
  const base0 = { width: W, height: H, framerate: P.fps, bitrate: Math.min(6e7, Math.round(W * H * P.fps * 0.18)) }; let cfg = null;
  for (const codec of ['avc1.640033', 'avc1.640034', 'avc1.4d0033', 'avc1.42e033']) { try { if ((await VideoEncoder.isConfigSupported({ codec, ...base0 })).supported) { cfg = { codec, ...base0, avc: { format: 'avc' } }; break; } } catch (e) {} }
  if (!cfg) return null;
  const { Muxer, ArrayBufferTarget } = await import('../vendor/mp4-muxer.min.js');
  const target = new ArrayBufferTarget(), mux = new Muxer({ target, video: { codec: 'avc', width: W, height: H, frameRate: P.fps }, fastStart: 'in-memory' }); let err = null;
  const enc = new VideoEncoder({ output: (k, m) => mux.addVideoChunk(k, m), error: (e) => (err = e) }); enc.configure(cfg);
  const total = (z - a + 1) * loops, us = 1e6 / P.fps;
  try {
    for (let i = 0; i < total && !err; i++) {
      api.composite(x, a + (i % (z - a + 1)), W, H, true);
      if (P.paper === 'transparent') { x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; }
      const f = new VideoFrame(c, { timestamp: Math.round(i * us), duration: Math.round(us) }); enc.encode(f, { keyFrame: i % (P.fps * 2) === 0 }); f.close();
      while (enc.encodeQueueSize > 3 && !err) await sleep(5);
      prog((i + 1) / total * 0.95, `Armando el video en ${W} × ${H}… fotograma ${i + 1} de ${total}`); await sleep(0);
    }
    if (!err) await enc.flush();
  } catch (e) { err = err || e; }
  if (err) { console.warn('video grande', err); try { enc.close(); } catch (e) {} return null; }
  enc.close(); mux.finalize(); return { name: base(P) + '.mp4', blob: new Blob([target.buffer], { type: 'video/mp4' }) };
}
async function video(api, a, z, scale, loops, prog) {
  const P = api.P; const big = await videoBig(api, a, z, scale, loops, prog); if (big) return big;
  if (!window.MediaRecorder) throw new Error('este equipo no puede grabar video; prueba GIF o PNG');
  const types = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const type = types.find((t) => MediaRecorder.isTypeSupported(t)); if (!type) throw new Error('no hay formato de video disponible');
  const ext = type.startsWith('video/mp4') ? 'mp4' : 'webm';
  const c = canvasFor(P, scale), x = c.getContext('2d'); const bg = P.paper === 'transparent' ? '#ffffff' : null;
  const draw = (f) => { api.composite(x, f, c.width, c.height, true); if (bg) { x.globalCompositeOperation = 'destination-over'; x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'source-over'; } };
  draw(a);
  const stream = c.captureStream(0); const track = stream.getVideoTracks()[0];
  const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Math.round(c.width * c.height * P.fps * 0.18) });
  const chunks = []; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data); const done = new Promise((r) => (rec.onstop = r));
  rec.start(250); const dt = 1000 / P.fps; const total = (z - a + 1) * loops; const t0 = performance.now();
  for (let i = 0; i < total; i++) {
    draw(a + (i % (z - a + 1))); track.requestFrame?.();
    prog((i + 1) / total * 0.95, `Grabando ${ext.toUpperCase()}… fotograma ${i + 1} de ${total}`);
    const w = t0 + (i + 1) * dt - performance.now(); if (w > 0) await sleep(w);
  }
  await sleep(dt); rec.stop(); await done;
  if (ext === 'webm') prog(0.97, 'Este equipo grabó en WebM: se abre en YouTube, CapCut, Premiere y la mayoría de programas.');
  return { name: base(P) + '.' + ext, blob: new Blob(chunks, { type: type.split(';')[0] }) };
}
async function gif(api, a, z, scale, prog) {
  const P = api.P; const { GIFEncoder, quantize, applyPalette } = await import('../vendor/gifenc.esm.js');
  const s = Math.min(scale, 960 / P.w); const c = canvasFor(P, s), x = c.getContext('2d', { willReadFrequently: true }); const g = GIFEncoder();
  // agrupa fotogramas iguales seguidos (dibujos con hold) en uno solo más largo
  const key = (f) => P.layers.map((L) => (L.visible ? PR.celAt(L, f)?.cel.id || '-' : '')).join('|');
  const groups = []; for (let f = a; f <= z; f++) { const k = key(f); if (groups.length && groups[groups.length - 1].k === k) groups[groups.length - 1].n++; else groups.push({ f, k, n: 1 }); }
  for (let i = 0; i < groups.length; i++) {
    const G = groups[i]; api.composite(x, G.f, c.width, c.height, true);
    if (P.paper === 'transparent') { x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'source-over'; }
    const { data } = x.getImageData(0, 0, c.width, c.height); const pal = quantize(data, 256); const idx = applyPalette(data, pal);
    g.writeFrame(idx, c.width, c.height, { palette: pal, delay: Math.round(1000 / P.fps * G.n), repeat: 0 });
    prog((i + 1) / groups.length, `Fotograma ${G.f + 1}…`); await sleep(0);
  }
  g.finish(); return { name: base(P) + '.gif', blob: new Blob([g.bytes()], { type: 'image/gif' }) };
}
async function pngs(api, a, z, scale, paper, prog) {
  const P = api.P; const zip = new window.JSZip(); const c = canvasFor(P, scale), x = c.getContext('2d');
  for (let f = a; f <= z; f++) {
    api.composite(x, f, c.width, c.height, paper && P.paper !== 'transparent');
    zip.file(`${base(P)}_${String(f + 1).padStart(4, '0')}.png`, await new Promise((r) => c.toBlob(r, 'image/png')));
    prog((f - a + 1) / (z - a + 1) * 0.85, `Fotograma ${f + 1} de ${z + 1}`);
  }
  return { name: base(P) + '_png.zip', blob: await zip.generateAsync({ type: 'blob' }, (m) => prog(0.85 + m.percent / 700)) };
}
