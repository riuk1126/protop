// Ventanita de color: Paleta, Círculo, Deslizantes y Tarjeta. Todas mueven el mismo color y el cambio se ve al instante.
import { esc, clamp, ico } from './ui.js';

const hex2 = (n) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');
export const toHex = (r, g, b) => '#' + hex2(r) + hex2(g) + hex2(b);
export const toRgb = (h) => { h = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0); };
export function hsv2rgb(h, s, v) { const f = (n) => { const k = (n + h / 60) % 6; return 255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))); }; return [f(5), f(3), f(1)]; }
export function rgb2hsv(r, g, b) { r /= 255; g /= 255; b /= 255; const m = Math.max(r, g, b), d = m - Math.min(r, g, b); let h = 0; if (d) h = m === r ? ((g - b) / d) % 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, m ? d / m : 0, m]; }
const hsl = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return toHex(f(0), f(8), f(4)); };
// acepta #abc, abc, #aabbcc
export function parseHex(t) { t = String(t).trim().replace(/^#/, ''); if (/^[0-9a-f]{3}$/i.test(t)) t = [...t].map((c) => c + c).join(''); return /^[0-9a-f]{6}$/i.test(t) ? '#' + t.toLowerCase() : null; }

const SETS = [
  ['Básicos', ['#000000', '#2b2a28', '#5f6166', '#9ca0a6', '#ffffff', '#e0483e', '#ff405f', '#f08a24', '#f2c12e', '#3fae5b', '#16a6a0', '#3b7ae6', '#4342ff', '#7545f9', '#e86aa8', '#7a4a2a']],
  ['Piel y cabello', ['#ffe3d0', '#fbd0b0', '#efb48c', '#d9945f', '#b06f42', '#7f4a2b', '#54301f', '#f2a2a0', '#1d1a1c', '#4a2c1e', '#8b5a34', '#c98f4c', '#f0cf7e', '#b5452c', '#9aa0a8', '#e9e4dc']],
  ['Pasteles', ['#ffd1dc', '#ffc9b5', '#ffe5b4', '#fff6b8', '#d6f2c4', '#bdeedd', '#bfe6f7', '#c5d3ff', '#dccbff', '#f3c8f0', '#f7efe5', '#dfe3ea']],
];
const K = 'protop-mis-colores';
const mine = () => { try { const l = JSON.parse(localStorage.getItem(K) || '[]'); return Array.isArray(l) ? l.filter((c) => parseHex(c)) : []; } catch (e) { return []; } };
const saveMine = (l) => { try { localStorage.setItem(K, JSON.stringify(l.slice(0, 60))); } catch (e) {} };

const HUES = [0, 20, 38, 52, 80, 130, 165, 190, 212, 235, 268, 320], LIGHT = [0.93, 0.85, 0.75, 0.65, 0.55, 0.45, 0.36, 0.27, 0.18];
const CARD = [...Array.from({ length: 12 }, (_, i) => { const v = 255 * (1 - i / 11); return toHex(v, v, v); }), ...LIGHT.flatMap((l) => HUES.map((h) => hsl(h, 0.88, l)))];
const TABS = [['pal', 'Paleta'], ['ring', 'Círculo'], ['sld', 'Deslizantes'], ['card', 'Tarjeta']];
const RING = 0.82, DISC = 0.75; // borde de adentro del aro y radio del disco del centro, sobre el radio total
// el disco del centro es el cuadrado de saturación y brillo llevado a un círculo: las esquinas quedan en las diagonales
const toDisc = (u, v) => [u * Math.sqrt(1 - v * v / 2), v * Math.sqrt(1 - u * u / 2)];
function toSquare(x, y) { const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } const a = x * x - y * y, k = 2 * Math.SQRT2, q = (n) => Math.sqrt(Math.max(0, n)) / 2; return [clamp(q(2 + a + k * x) - q(2 + a - k * x), -1, 1), clamp(q(2 - a + k * y) - q(2 - a - k * y), -1, 1)]; }
let disc = null; // saturación y brillo de cada punto, para no recalcularlos al mover el tono
function drawDisc(h, n) {
  if (!disc || disc.n !== n) { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), S = new Float32Array(n * n), V = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [u, v] = toSquare((i + 0.5) / n * 2 - 1, (j + 0.5) / n * 2 - 1); S[j * n + i] = (u + 1) / 2; V[j * n + i] = (1 - v) / 2; } disc = { n, c, x, S, V, im: x.createImageData(n, n) }; }
  const D = disc, d = D.im.data, [r, g, b] = hsv2rgb(h, 1, 1); for (let k = 0, j = 0; k < n * n; k++, j += 4) { const a = D.S[k], v = D.V[k]; d[j] = (255 + (r - 255) * a) * v; d[j + 1] = (255 + (g - 255) * a) * v; d[j + 2] = (255 + (b - 255) * a) * v; d[j + 3] = 255; }
  D.x.putImageData(D.im, 0, 0); return D.c;
}

// p: ventanita ya creada. o: { color, tab, recent, set(color), done(color), onTab(tab), pick() }
export function colorPanel(p, o) {
  const was = o.color; let cur = parseHex(o.color) || '#000000', [h, s, v] = rgb2hsv(...toRgb(cur)), tab = TABS.some((t) => t[0] === o.tab) ? o.tab : 'ring', edit = false, raf = 0, mode = 'hsb';
  p.innerHTML = `<div class="cp-tabs" role="tablist">${TABS.map(([k, t]) => `<button role="tab" data-tab="${k}">${t}</button>`).join('')}</div><div class="cp-body"></div>
    <div class="cp-foot"><button class="cp-old" title="Volver al color de antes" aria-label="Volver al color de antes" style="background:${esc(was)}"></button><i class="cp-new"></i><input class="cp-hex" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Código del color"><button class="cp-add" title="Guardar en Mis colores" aria-label="Guardar en Mis colores">${ico('plus')}</button><button class="cp-pick" title="Tomar un color del dibujo" aria-label="Tomar un color del dibujo">${ico('picker')}</button></div>
    ${o.recent.length ? `<div class="cp-rec" aria-label="Recientes">${o.recent.map((c) => sw(c)).join('')}</div>` : ''}`;
  const body = p.querySelector('.cp-body'), hexI = p.querySelector('.cp-hex');
  function sw(c) { return `<button class="cp-s" data-c="${esc(c)}" style="background:${esc(c)}" aria-label="Color ${esc(c)}"></button>`; }
  const push = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; o.set(cur); }); };
  function use(c, keepHsv) { cur = c; if (!keepHsv) { const n = rgb2hsv(...toRgb(c)); if (n[1] > 0 && n[2] > 0) h = n[0]; if (n[2] > 0) s = n[1]; v = n[2]; } push(); paint(); }
  const hsv = () => use(toHex(...hsv2rgb(h, s, v)), true);
  const end = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; o.set(cur); } o.done?.(cur); };
  // arrastrar con lápiz, dedo o mouse
  function drag(el, fn) { let on = null; el.style.touchAction = 'none'; el.onpointerdown = (e) => { if (e.button) return; e.preventDefault(); on = e.pointerId; el.setPointerCapture(on); fn(e, true); }; el.onpointermove = (e) => { if (on === e.pointerId) fn(e, false); }; el.onpointerup = el.onpointercancel = (e) => { if (on === e.pointerId) { on = null; end(); } }; }

  const views = {
    pal() {
      const M = mine();
      body.innerHTML = `<div class="cp-scroll"><h4>Mis colores ${M.length ? `<button class="sm" id="cpEd">${edit ? 'Listo' : 'Quitar'}</button>` : ''}</h4>${M.length ? `<div class="cp-g ${edit ? 'edit' : ''}" id="cpM">${M.map(sw).join('')}</div>` : '<p class="mute small">Elige un color y toca + para guardarlo aquí.</p>'}${SETS.map(([t, l]) => `<h4>${t}</h4><div class="cp-g">${l.map(sw).join('')}</div>`).join('')}</div>`;
      const e = body.querySelector('#cpEd'); if (e) e.onclick = () => { edit = !edit; views.pal(); paint(); };
    },
    ring() {
      body.innerHTML = '<div class="cp-ring"><canvas></canvas><i class="cp-k kh"></i><i class="cp-k ks"></i></div>'; const box = body.firstChild, c = box.firstChild, D = box.clientWidth || 260, d = Math.min(2, devicePixelRatio || 1); c.width = c.height = Math.round(D * d); let part = null;
      drag(box, (e, first) => {
        const r = box.getBoundingClientRect(), R = r.width / 2, x = e.clientX - r.left - R, y = e.clientY - r.top - R;
        if (first) part = Math.hypot(x, y) > R * (RING + DISC) / 2 ? 'h' : 's';
        if (part === 'h') h = (Math.atan2(y, x) * 180 / Math.PI + 450) % 360; else { const [a, b] = toSquare(x / (R * DISC), y / (R * DISC)); s = (a + 1) / 2; v = (1 - b) / 2; } hsv();
      });
    },
    sld() {
      const rows = mode === 'hsb' ? [['h', 'Tono', 360, '°'], ['s', 'Saturación', 100, '%'], ['v', 'Brillo', 100, '%']] : [['r', 'Rojo', 255, ''], ['g', 'Verde', 255, ''], ['b', 'Azul', 255, '']];
      body.innerHTML = `<div class="cp-mode"><button data-m="hsb">Tono y brillo</button><button data-m="rgb">Rojo, verde y azul</button></div>${rows.map(([k, t, m, u]) => `<div class="cp-r" data-k="${k}" data-max="${m}"><span>${t}</span><b data-u="${u}"></b><div class="cp-t" role="slider" tabindex="0" aria-label="${t}" aria-valuemin="0" aria-valuemax="${m}"><i class="cp-k"></i></div></div>`).join('')}`;
      body.querySelectorAll('[data-m]').forEach((b) => { b.classList.toggle('on', b.dataset.m === mode); b.onclick = () => { mode = b.dataset.m; views.sld(); paint(); }; });
      body.querySelectorAll('.cp-r').forEach((r) => {
        const k = r.dataset.k, max = +r.dataset.max, t = r.querySelector('.cp-t');
        const put = (f) => { f = clamp(f, 0, 1); if (k === 'h') h = Math.min(359.9, f * 360); else if (k === 's') s = f; else if (k === 'v') v = f; else { const c = toRgb(cur); c['rgb'.indexOf(k)] = f * 255; return use(toHex(...c)); } hsv(); };
        drag(t, (e) => { const q = t.getBoundingClientRect(), g = 13; put((e.clientX - q.left - g) / (q.width - g * 2)); });
        t.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); put((+t.getAttribute('aria-valuenow') + d) / max); end(); };
      });
    },
    card() {
      body.innerHTML = `<div class="cp-card">${CARD.map((c) => `<i style="background:${c}"></i>`).join('')}</div>`; const g = body.firstChild, rows = CARD.length / 12;
      drag(g, (e) => { const r = g.getBoundingClientRect(), x = clamp(Math.floor((e.clientX - r.left) / r.width * 12), 0, 11), y = clamp(Math.floor((e.clientY - r.top) / r.height * rows), 0, rows - 1), c = CARD[y * 12 + x]; if (c !== cur) use(c); });
    },
  };
  let ringHue = -1;
  function paint() {
    p.querySelector('.cp-new').style.background = cur; if (document.activeElement !== hexI) hexI.value = cur.toUpperCase();
    p.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('on', b.dataset.c.toLowerCase() === cur));
    if (tab === 'ring') {
      const c = body.querySelector('canvas'), x = c.getContext('2d'), R = c.width / 2, q = Math.round(R * DISC);
      if (ringHue !== h) { ringHue = h; x.clearRect(0, 0, c.width, c.width); const w = R * (1 - RING), g = x.createConicGradient(-Math.PI / 2, R, R); for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, `hsl(${i * 30} 100% 50%)`); x.strokeStyle = g; x.lineWidth = w - 1; x.beginPath(); x.arc(R, R, R - w / 2 - 0.5, 0, 7); x.stroke();
        x.save(); x.beginPath(); x.arc(R, R, q - 0.5, 0, 7); x.clip(); x.drawImage(drawDisc(h, q * 2), R - q, R - q); x.restore(); }
      const a = (h - 90) * Math.PI / 180, rr = 50 * (1 + RING) / 2, [px, py] = toDisc(s * 2 - 1, 1 - v * 2), kh = body.querySelector('.kh'), ks = body.querySelector('.ks');
      kh.style.cssText = `left:${50 + Math.cos(a) * rr}%;top:${50 + Math.sin(a) * rr}%;background:hsl(${h} 100% 50%)`; ks.style.cssText = `left:${50 + px * 50 * DISC}%;top:${50 + py * 50 * DISC}%;background:${cur}`;
    } else if (tab === 'sld') {
      const c = toRgb(cur), val = { h: h / 360, s, v, r: c[0] / 255, g: c[1] / 255, b: c[2] / 255 }, at = (k, f) => { if (k === 'h') return `hsl(${f * 360} 100% 50%)`; if (k === 's') return toHex(...hsv2rgb(h, f, v)); if (k === 'v') return toHex(...hsv2rgb(h, s, f)); const n = [...c]; n['rgb'.indexOf(k)] = f * 255; return toHex(...n); };
      body.querySelectorAll('.cp-r').forEach((r) => { const k = r.dataset.k, n = Math.round(val[k] * r.dataset.max), t = r.querySelector('.cp-t'), b = r.querySelector('b'); b.textContent = n + b.dataset.u; t.setAttribute('aria-valuenow', n); t.style.background = `linear-gradient(90deg,${(k === 'h' ? [0, 1, 2, 3, 4, 5, 6].map((i) => i / 6) : [0, 0.5, 1]).map((f) => at(k, f)).join(',')})`; const i = t.firstChild; i.style.left = `calc(13px + (100% - 26px) * ${val[k]})`; i.style.background = k === 'h' ? at('h', val.h) : cur; });
    } else if (tab === 'card') { const cs = body.firstChild.children; for (let i = 0; i < CARD.length; i++) cs[i].classList.toggle('on', CARD[i] === cur); }
  }
  function show(k) { tab = k; edit = false; ringHue = -1; p.querySelectorAll('[data-tab]').forEach((b) => { b.classList.toggle('on', b.dataset.tab === k); b.setAttribute('aria-selected', b.dataset.tab === k); }); views[k](); paint(); }
  p.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]'); if (t) { show(t.dataset.tab); o.onTab?.(tab); return; }
    const b = e.target.closest('[data-c]'); if (!b) return;
    if (edit && b.closest('#cpM')) { saveMine(mine().filter((c) => c !== b.dataset.c)); if (!mine().length) edit = false; views.pal(); paint(); return; }
    use(b.dataset.c.toLowerCase()); end();
  });
  p.querySelector('.cp-old').onclick = () => { use(parseHex(was) || cur); end(); };
  p.querySelector('.cp-add').onclick = () => { saveMine([cur, ...mine().filter((c) => c !== cur)]); if (tab === 'pal') { views.pal(); paint(); } o.saved?.(); };
  p.querySelector('.cp-pick').onclick = () => o.pick?.();
  hexI.oninput = () => { const c = parseHex(hexI.value); if (c && (hexI.value.replace('#', '').length === 6)) { use(c); end(); } };
  hexI.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') hexI.blur(); }; hexI.onfocus = () => hexI.select();
  hexI.onblur = () => { const c = parseHex(hexI.value); if (c && c !== cur) { use(c); end(); } hexI.value = cur.toUpperCase(); };
  show(tab);
}
