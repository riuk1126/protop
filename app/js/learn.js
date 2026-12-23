// Aprender: lecciones cortas que se ven moverse. Cada una se abre como proyecto para dibujar encima.
import { esc, ico, modal, closeModal } from './ui.js';
import * as PR from './project.js';

const W = 960, H = 540, PENCIL = '#2f6fe0';
const line = (x, w = 5) => { x.strokeStyle = PENCIL; x.fillStyle = PENCIL; x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; };
const seg = (x, ...p) => { x.beginPath(); for (let i = 0; i < p.length; i += 2) i ? x.lineTo(p[i], p[i + 1]) : x.moveTo(p[i], p[i + 1]); x.stroke(); };
const oval = (x, cx, cy, a, b, rot = 0) => { x.beginPath(); x.ellipse(cx, cy, a, b, rot, 0, 7); x.stroke(); };

const bounce = [[130, 90, 1, 1.05], [165, 150, 1, 1.12], [200, 255, 0.92, 1.2], [235, 408, 1.32, 0.68], [285, 290, 0.92, 1.18], [340, 205, 1, 1.06], [400, 170, 1, 1], [460, 200, 1, 1.05], [515, 285, 0.93, 1.16], [560, 412, 1.24, 0.76], [610, 330, 0.95, 1.12], [670, 285, 1, 1], [730, 325, 0.96, 1.08], [775, 416, 1.14, 0.86], [830, 385, 1, 1], [885, 425, 1.02, 0.98]];
const ball = (x, [cx, cy, a, b]) => { line(x); seg(x, 40, 470, 920, 470); oval(x, cx, cy, 44 * a, 44 * b); };
const swing = [-58, -52, -36, -10, 18, 40, 52, 56, 50, 34, 8, -20, -42, -54];
const pend = (x, d, i) => { line(x); const a = d * Math.PI / 180, lag = (swing[(i + 13) % 14] - d) * Math.PI / 180 * 0.9, px = 480, py = 60, L = 270, ex = px + Math.sin(a) * L, ey = py + Math.cos(a) * L; seg(x, px - 60, py, px + 60, py); seg(x, px, py, ex, ey); oval(x, ex, ey, 34, 34); x.beginPath(); x.moveTo(ex + Math.sin(a) * 34, ey + Math.cos(a) * 34); x.quadraticCurveTo(ex + Math.sin(a) * 80, ey + Math.cos(a) * 80, ex + Math.sin(a) * 80 + Math.sin(a + lag) * 60, ey + Math.cos(a) * 80 + Math.cos(a + lag) * 60); x.stroke(); };
const face = (x, open, dy) => { // cabeza original, tipo chibi
  line(x); const cy = 270 + dy; oval(x, 480, cy, 168, 150); x.beginPath(); x.moveTo(318, cy - 30); x.quadraticCurveTo(400, cy - 60, 420, cy - 118); x.quadraticCurveTo(470, cy - 50, 560, cy - 100); x.quadraticCurveTo(580, cy - 55, 642, cy - 34); x.stroke(); x.beginPath(); x.moveTo(470, cy - 150); x.quadraticCurveTo(480, cy - 205, 530, cy - 200); x.stroke();
  for (const s of [-1, 1]) { const ex = 480 + s * 72, ey = cy + 30; if (open > 0.15) { oval(x, ex, ey, 28, 38 * open); x.beginPath(); x.ellipse(ex, ey + 4, 13, 20 * open, 0, 0, 7); x.fill(); } else { x.beginPath(); x.moveTo(ex - 30, ey + 6); x.quadraticCurveTo(ex, ey + 24, ex + 30, ey + 6); x.stroke(); } }
  x.beginPath(); x.moveTo(462, cy + 84); x.quadraticCurveTo(480, cy + 98, 498, cy + 84); x.stroke(); };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), N = 15;
const slide = (x, i) => { line(x); const t = i / (N - 1); [[170, t], [370, ease(t)]].forEach(([y, k]) => { seg(x, 60, y + 52, 900, y + 52); x.strokeRect(80 + k * 720, y - 32, 80, 80); x.globalAlpha = 0.45; for (let j = 0; j < N; j++) { const q = j / (N - 1), px = 120 + (y === 170 ? q : ease(q)) * 720; seg(x, px, y + 62, px, y + 78); } x.globalAlpha = 1; }); };

export const LESSONS = [
  { id: 'rebote', t: 'La pelota que rebota', s: 'Peso y ritmo', fps: 24, cels: bounce.map((b, i) => [[3, 6, 9, 11, 13].includes(i) ? 1 : 2, (x) => ball(x, b)]),
    p: ['Arriba, los dibujos van juntos: la pelota parece flotar. Al caer se separan: por eso acelera.', 'Se estira cuando va rápido y se aplasta al chocar. Siempre con el mismo tamaño por dentro.', 'Cada rebote es más bajo y más corto que el anterior.'] },
  { id: 'freno', t: 'Acelera y frena', s: 'Espacio entre dibujos', fps: 24, cels: Array.from({ length: N }, (_, i) => [i === 0 || i === N - 1 ? 8 : 2, (x) => slide(x, i)]),
    p: ['Los dos cuadros tienen la misma cantidad de dibujos y llegan a la vez.', 'El de arriba avanza siempre igual: se siente mecánico.', 'El de abajo arranca y frena suave: junta los dibujos al inicio y al final. Mira las marcas.'] },
  { id: 'pendulo', t: 'El péndulo', s: 'Arcos y arrastre', fps: 24, cels: swing.map((d, i) => [2, (x) => pend(x, d, i)]),
    p: ['La punta siempre dibuja un arco, nunca una línea recta.', 'La cola llega tarde: sigue a la bola con un poco de retraso.', 'Sirve igual para el pelo, la ropa, una cola o un brazo.'] },
  { id: 'parpadeo', t: 'Un parpadeo', s: 'Tiempo de cada dibujo', fps: 24, cels: [[26, 1, 0], [1, 0.5, 3], [2, 0, 6], [2, 0.55, 3], [14, 1, 0]].map(([h, o, d]) => [h, (x) => face(x, o, d)]),
    p: ['Son solo cinco dibujos. Lo que lo hace vivo es cuánto dura cada uno.', 'Cerrar es muy rápido, abrir es un poco más lento.', 'La cabeza baja apenas al cerrar los ojos. Prueba a cambiar el ancho de cada dibujo abajo.'] },
];

// reproduce una lección dentro de un lienzo mientras esté en pantalla
export function playLesson(cv, L) {
  const x = cv.getContext('2d'), frames = L.cels.flatMap(([h, d]) => Array(h).fill(d)); let last = -1;
  const tick = (now) => {
    if (!cv.isConnected) return; requestAnimationFrame(tick); if (!cv.offsetParent) return;
    const f = Math.floor(now / 1000 * L.fps) % frames.length; if (f === last) return; last = f; const cel = L.cels.findIndex((c) => c[1] === frames[f]);
    x.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); x.clearRect(0, 0, W, H); frames[f](x);
    cv.dispatchEvent(new CustomEvent('cel', { detail: cel }));
  };
  requestAnimationFrame(tick);
}
export function lessonProject(L, owner) {
  const P = PR.createProject({ owner, name: 'Práctica: ' + L.t, w: 1280, h: 720, fps: L.fps });
  P.layers.forEach((K) => { while (K.cels.length < L.cels.length) K.cels.push(PR.newCel(P)); K.cels.forEach((c, i) => { c.hold = L.cels[i][0]; if (K.kind === 'boceto') { const x = c.c.getContext('2d'); x.scale(1280 / W, 720 / H); L.cels[i][1](x); x.setTransform(1, 0, 0, 1, 0, 0); c._drawn = true; c.dirty = true; } }); });
  return P;
}
export function openLesson(L, onPractice) {
  const b = modal(`<h2>${esc(L.t)}</h2><div class="lsn"><div><canvas width="960" height="540"></canvas><div class="lsnt">${L.cels.map(([h]) => `<i style="flex:${h}"></i>`).join('')}</div></div>
    <ol>${L.p.map((t) => `<li>${esc(t)}</li>`).join('')}</ol></div><div class="mbtns"><button data-close>Cerrar</button><button class="primary" id="lsGo">${ico('brush')}Practicar encima</button></div>`, { wide: true });
  const cv = b.querySelector('canvas'), ti = [...b.querySelectorAll('.lsnt i')]; cv.addEventListener('cel', (e) => ti.forEach((t, i) => t.classList.toggle('on', i === e.detail))); playLesson(cv, L);
  b.querySelector('#lsGo').onclick = () => { closeModal(); onPractice(L); };
}
