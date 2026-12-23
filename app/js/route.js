// Ruta: la línea guía por donde pasa el movimiento. Se dibuja a mano, no es parte de ningún dibujo y no sale al exportar.
// Cada ruta: { id, pts: [[x, y]…], n: cuántas marcas, from: primer dibujo (0 = el 1), ease }
export const EASES = [['par', 'Parejo', (t) => t], ['in', 'Empieza lento', (t) => t * t], ['out', 'Termina lento', (t) => 1 - (1 - t) * (1 - t)], ['io', 'Lento en las puntas', (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t))]];
const RED = '#ef1f3a';
const lens = (p) => { const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return L; };
function at(p, L, d) { let i = 1; while (i < p.length - 1 && L[i] < d) i++; const s = L[i] - L[i - 1] || 1, k = Math.max(0, Math.min(1, (d - L[i - 1]) / s)), a = p[i - 1], b = p[i], m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, nx: -(b[1] - a[1]) / m, ny: (b[0] - a[0]) / m }; }
// del pulso de la mano a una curva limpia: puntos parejos y promediados, con las puntas en su sitio
export function clean(raw) {
  let p = raw.map((q) => [q.x, q.y]), L = lens(p); const T = L[L.length - 1], n = Math.max(3, Math.min(72, Math.round(p.length / 1.5) + 8));
  p = Array.from({ length: n }, (_, i) => { const q = at(p, L, T * i / (n - 1)); return [q.x, q.y]; });
  for (let k = 0; k < 5; k++) p = p.map((q, i) => (i && i < n - 1 ? [(p[i - 1][0] + q[0] * 2 + p[i + 1][0]) / 4, (p[i - 1][1] + q[1] * 2 + p[i + 1][1]) / 4] : q));
  return p.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
}
export const total = (p) => { const L = lens(p); return L[L.length - 1]; };
export function marks(r) { const L = lens(r.pts), T = L[L.length - 1], f = (EASES.find((e) => e[0] === r.ease) || EASES[0])[2]; return Array.from({ length: r.n }, (_, i) => at(r.pts, L, T * f(r.n > 1 ? i / (r.n - 1) : 0))); }
export function distTo(r, w) { let b = Infinity; for (let i = 1; i < r.pts.length; i++) { const [ax, ay] = r.pts[i - 1], [bx, by] = r.pts[i], dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, ((w.x - ax) * dx + (w.y - ay) * dy) / (dx * dx + dy * dy || 1))); b = Math.min(b, Math.hypot(w.x - ax - dx * k, w.y - ay - dy * k)); } return b; }
function line(x, p) { x.beginPath(); x.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length - 1; i++) x.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); const z = p[p.length - 1]; x.lineTo(z[0], z[1]); }
// px = un píxel de pantalla; cur = dibujo en el que estás; o = { on: ruta elegida, m: espejo, rot }
export function drawRoute(x, r, px, cur, o) {
  x.save(); x.lineCap = x.lineJoin = 'round'; line(x, r.pts); x.strokeStyle = '#ffffffb0'; x.lineWidth = 5 * px; x.stroke(); x.strokeStyle = RED; x.lineWidth = (o.on ? 2.6 : 2) * px; x.stroke();
  const M = marks(r); let last = null;
  M.forEach((q, i) => {
    const d = r.from + i, me = d === cur, k = (i === 0 || i === M.length - 1 ? 9 : 7) * px;
    if (!me) { x.beginPath(); x.moveTo(q.x - q.nx * k, q.y - q.ny * k); x.lineTo(q.x + q.nx * k, q.y + q.ny * k); x.strokeStyle = '#ffffffb0'; x.lineWidth = 4.5 * px; x.stroke(); x.strokeStyle = RED; x.lineWidth = 2 * px; x.stroke(); }
    else { x.beginPath(); x.arc(q.x, q.y, 8 * px, 0, 7); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 2.4 * px; x.strokeStyle = RED; x.stroke(); x.beginPath(); x.arc(q.x, q.y, 3.6 * px, 0, 7); x.fillStyle = RED; x.fill(); }
    if (!me && last && i < M.length - 1 && Math.hypot(q.x - last.x, q.y - last.y) < 22 * px) return; last = q; // los números no se enciman
    x.save(); const s = q.ny * o.m > 0 ? -1 : 1; x.translate(q.x + q.nx * 20 * px * s, q.y + q.ny * 20 * px * s); x.scale(o.m, 1); x.rotate(-o.rot); x.font = `${me ? 700 : 600} ${(me ? 14 : 12) * px}px Outfit,system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 3.5 * px; x.strokeStyle = '#ffffffd8'; x.strokeText(d + 1, 0, 0); x.fillStyle = RED; x.fillText(d + 1, 0, 0); x.restore();
  });
  x.restore();
}
export function drawRaw(x, pts, px) { if (pts.length < 2) return; x.save(); x.lineCap = x.lineJoin = 'round'; line(x, pts.map((p) => [p.x, p.y])); x.strokeStyle = RED; x.lineWidth = 2.6 * px; x.stroke(); x.restore(); }
