// Creador de pinceles: eliges o dibujas la punta, ajustas y pruebas en el momento
import { $, esc, ico, mk, modal, closeModal, toast } from './ui.js';
import { seg, dab, path } from './brushes.js';
import { DEF, newId, roundTip, imageTip, saveBrushes, tipCanvas } from './brushlib.js';

const R = [['size', 'Tamaño', 2, 200, ' px'], ['space', 'Separación', 2, 200, '%'], ['tex', 'Textura', 0, 100, '%'], ['soft', 'Borde suave', 0, 100, '%'], ['scatter', 'Dispersión', 0, 200, '%'], ['spin', 'Giro al azar', 0, 100, '%'], ['angle', 'Ángulo', 0, 180, '°'], ['flat', 'Redondez', 10, 100, '%'], ['flow', 'Tinta', 5, 100, '%']];
export function brushEditor(src, { color, image, onSave } = {}) {
  const b = { ...DEF, name: 'Mi pincel', ...(src || {}) }; const edit = !!(src && src.id); if (!edit) b.id = newId();
  let mode = image || edit ? 'image' : 'round', base = image || (edit && tipCanvas(src)) || null; const pad = mk(128, 128);
  const box = modal(`<h2>${edit ? 'Editar pincel' : 'Crear pincel'}</h2><div class="bed"><div>
      <label class="fld" style="margin-top:0">Nombre<input id="beN" maxlength="28" value="${esc(b.name)}"></label>
      <div class="row beT"><button data-m="round">Redonda</button><button data-m="draw">Dibujar</button><button data-m="image">${ico('image')}Imagen</button></div>
      <div class="beTip"><canvas id="beC" width="256" height="256"></canvas><p class="small" id="beH"></p></div></div>
      <div class="beR">${R.map(([k, n, a, z]) => `<label class="lrow" data-r="${k}"><span>${n}</span><input type="range" min="${a}" max="${z}" value="${b[k]}"><b></b></label>`).join('')}
      <label class="chk"><input type="checkbox" id="beF" ${b.follow ? 'checked' : ''}> La punta sigue la dirección del trazo</label></div></div>
      <canvas id="beP" width="1000" height="260"></canvas><p class="small mute" style="margin:4px 0 0">Prueba aquí con el lápiz o el dedo.</p>
      <div class="mbtns"><button data-close>Cancelar</button><button id="beX">Limpiar prueba</button><button class="primary" id="beS">${edit ? 'Guardar cambios' : 'Guardar pincel'}</button></div><input type="file" id="beI" accept="image/*" hidden>`, { wide: true });
  const q = (s) => box.querySelector(s), tipView = q('#beC'), test = q('#beP');
  const st = () => ({ b: { ...b, kind: 'stamp', tipC: b.tipC, v: ver }, color: color || '#15162c', size: b.size, pSize: true, pOp: false }); let ver = 0;
  const tip = () => (mode === 'round' ? roundTip(b.soft) : mode === 'draw' ? pad : base || roundTip(b.soft));
  function demo() { const x = test.getContext('2d'); x.clearRect(0, 0, 1000, 260); const pts = []; for (let i = 0; i <= 80; i++) { const t = i / 80; pts.push({ x: 90 + t * 820, y: 130 + Math.sin(t * 6.28) * 62, p: 0.12 + Math.sin(t * 3.14) * 0.75 }); } path(x, st(), pts); }
  let raf = 0; function paint() { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { b.tipC = tip(); ver++; const x = tipView.getContext('2d'); x.clearRect(0, 0, 256, 256); x.drawImage(b.tipC, 0, 0, 256, 256); demo(); }); }
  function sync() {
    box.querySelectorAll('[data-m]').forEach((e) => e.classList.toggle('on', e.dataset.m === mode)); q('[data-r=soft]').style.display = mode === 'round' ? '' : 'none';
    R.forEach(([k, , , , u]) => (q(`[data-r=${k}] b`).textContent = b[k] + u));
    q('#beH').textContent = mode === 'draw' ? 'Dibuja la punta en el cuadro.' : mode === 'image' ? 'Toca «Imagen» para cambiarla. Lo oscuro pinta y lo blanco no.' : 'Así se ve la punta.'; tipView.style.cursor = mode === 'draw' ? 'crosshair' : ''; paint();
  }
  box.querySelectorAll('[data-m]').forEach((e) => (e.onclick = () => { if (e.dataset.m === 'image') return q('#beI').click(); if (e.dataset.m === 'draw' && mode === 'draw') pad.getContext('2d').clearRect(0, 0, 128, 128); mode = e.dataset.m; sync(); }));
  q('#beI').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const t = await imageTip(f); if (!t) return toast('La imagen está vacía o es toda blanca'); base = t; mode = 'image'; sync(); } catch (x) { toast('No se pudo abrir esa imagen'); } };
  R.forEach(([k, , , , u]) => { const w = q(`[data-r=${k}]`); w.querySelector('input').oninput = (e) => { b[k] = +e.target.value; w.querySelector('b').textContent = b[k] + u; paint(); }; });
  q('#beF').onchange = (e) => { b.follow = e.target.checked; paint(); };
  const draw = (c, fn) => { let l = null; c.onpointerdown = (e) => { e.preventDefault(); c.setPointerCapture(e.pointerId); l = fn(e, null) || null; }; c.onpointermove = (e) => { if (l) l = fn(e, l) || l; }; c.onpointerup = c.onpointercancel = () => (l = null); };
  const at = (e, c) => { const r = c.getBoundingClientRect(); return { x: (e.clientX - r.left) * c.width / r.width, y: (e.clientY - r.top) * c.height / r.height, p: e.pointerType === 'pen' ? e.pressure || 0.3 : 0.55 }; };
  draw(tipView, (e, l) => { if (mode !== 'draw') return null; const p = at(e, tipView), x = pad.getContext('2d'); x.lineCap = 'round'; x.lineWidth = 7 + p.p * 10; x.beginPath(); x.moveTo((l || p).x / 2, (l || p).y / 2); x.lineTo(p.x / 2 + 0.01, p.y / 2); x.stroke(); paint(); return p; });
  let ts = null; draw(test, (e, l) => { const p = at(e, test), x = test.getContext('2d'); if (!l) { ts = st(); dab(x, ts, p); } else seg(x, ts, l, p); return p; });
  q('#beX').onclick = () => test.getContext('2d').clearRect(0, 0, 1000, 260);
  q('#beS').onclick = () => {
    if (mode === 'draw' && !pad.getContext('2d').getImageData(0, 0, 128, 128).data.some((v, i) => i % 4 === 3 && v > 20)) return toast('Primero dibuja la punta en el cuadro');
    const o = { ...b, name: $('beN').value.trim() || 'Mi pincel', tip: tip().toDataURL('image/png') };
    try { saveBrushes([o]); closeModal(); onSave?.(o.id); } catch (e) { toast(e.message, 4000); }
  };
  sync();
}
