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
// curva redonda que pasa por los puntos k (Catmull-Rom centrípeta: no hace rizos)
export function spline(k, n = 60) {
  const K = [[2 * k[0][0] - k[1][0], 2 * k[0][1] - k[1][1]], ...k, [2 * k.at(-1)[0] - k.at(-2)[0], 2 * k.at(-1)[1] - k.at(-2)[1]]], per = Math.max(6, Math.round(n / (k.length - 1))), out = [];
  for (let i = 1; i < K.length - 2; i++) {
    const [p0, p1, p2, p3] = [K[i - 1], K[i], K[i + 1], K[i + 2]], dt = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1]))), t1 = dt(p0, p1), t2 = t1 + dt(p1, p2), t3 = t2 + dt(p2, p3), mix = (a, b, x, y, t) => [(a[0] * (y - t) + b[0] * (t - x)) / (y - x), (a[1] * (y - t) + b[1] * (t - x)) / (y - x)];
    for (let j = 0; j < per; j++) { const t = t1 + (t2 - t1) * j / per, A1 = mix(p0, p1, 0, t1, t), A2 = mix(p1, p2, t1, t2, t), A3 = mix(p2, p3, t2, t3, t), B1 = mix(A1, A2, 0, t2, t), B2 = mix(A2, A3, t1, t3, t); out.push(mix(B1, B2, t1, t2, t)); }
  }
  out.push(k.at(-1)); return out.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
}
// puntos para editar: los menos posibles que todavía siguen la forma dibujada
const memo = new WeakMap();
export function knobs(r) {
  if (r.k) return r.k; let k = memo.get(r); if (k) return k; const L = lens(r.pts), T = L[L.length - 1], tol = T * 0.012;
  for (let H = 3; H <= 12; H++) { k = Array.from({ length: H }, (_, j) => { const q = at(r.pts, L, T * j / (H - 1)); return [q.x, q.y]; }); const c = { pts: spline(k) }; if (r.pts.every(([x, y]) => distTo(c, { x, y }) < tol)) break; }
  memo.set(r, k); return k;
}
export function drawKnobs(x, r, px, hot) { x.save(); knobs(r).forEach(([a, b], i) => { x.beginPath(); x.arc(a, b, (i === hot ? 13 : 10) * px, 0, 7); x.fillStyle = '#fff'; x.shadowColor = '#0006'; x.shadowBlur = 5; x.fill(); x.shadowBlur = 0; x.lineWidth = 3 * px; x.strokeStyle = '#7545F9'; x.stroke(); }); x.restore(); }
function line(x, p) { x.beginPath(); x.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length - 1; i++) x.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); const z = p[p.length - 1]; x.lineTo(z[0], z[1]); }
// px = un píxel de pantalla; cur = dibujo en el que estás; o = { on: ruta elegida, m: espejo, rot }
export function drawRoute(x, r, px, cur, o) {
  x.save(); x.globalAlpha = o.dim ? 0.38 : 1; x.lineCap = x.lineJoin = 'round'; line(x, r.pts); x.strokeStyle = '#ffffffb0'; x.lineWidth = 5 * px; x.stroke(); x.strokeStyle = RED; x.lineWidth = (o.on ? 2.6 : 2) * px; x.stroke();
  const M = marks(r); let last = null;
  M.forEach((q, i) => {
    const d = r.from + i, me = d === cur; x.globalAlpha = o.dim ? (me ? 0.85 : 0.38) : 1; const k = (i === 0 || i === M.length - 1 ? 9 : 7) * px;
    if (!me) { x.beginPath(); x.moveTo(q.x - q.nx * k, q.y - q.ny * k); x.lineTo(q.x + q.nx * k, q.y + q.ny * k); x.strokeStyle = '#ffffffb0'; x.lineWidth = 4.5 * px; x.stroke(); x.strokeStyle = RED; x.lineWidth = 2 * px; x.stroke(); }
    else { x.beginPath(); x.arc(q.x, q.y, 8 * px, 0, 7); x.fillStyle = '#fff'; x.fill(); x.lineWidth = 2.4 * px; x.strokeStyle = RED; x.stroke(); x.beginPath(); x.arc(q.x, q.y, 3.6 * px, 0, 7); x.fillStyle = RED; x.fill(); }
    if (!me && last && i < M.length - 1 && Math.hypot(q.x - last.x, q.y - last.y) < 22 * px) return; last = q; // los números no se enciman
    x.save(); const s = q.ny * o.m > 0 ? -1 : 1; x.translate(q.x + q.nx * 20 * px * s, q.y + q.ny * 20 * px * s); x.scale(o.m, 1); x.rotate(-o.rot); x.font = `${me ? 700 : 600} ${(me ? 14 : 12) * px}px Outfit,system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 3.5 * px; x.strokeStyle = '#ffffffd8'; x.strokeText(d + 1, 0, 0); x.fillStyle = RED; x.fillText(d + 1, 0, 0); x.restore();
  });
  x.restore();
}
export function drawRaw(x, pts, px) { if (pts.length < 2) return; x.save(); x.lineCap = x.lineJoin = 'round'; line(x, pts.map((p) => [p.x, p.y])); x.strokeStyle = RED; x.lineWidth = 2.6 * px; x.stroke(); x.restore(); }
