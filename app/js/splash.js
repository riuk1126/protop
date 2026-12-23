// Pantalla de carga a pantalla completa: un bloc de hojas pasa cuadro a cuadro (boceto, vector, color),
// la pelota salta fuera del papel, cae sobre la esquina y forma el logo; al lado sale el nombre.
// Es la misma escena en la tablet, en la ventana de carga de la computadora y en el navegador.
import { SQ, BALL } from './logo.js';
const BACK = '#161616', INK = '#1b1b1b', NEON = '#20FE83', PENCIL = '#7a7a7a', PAPER = '#f6f6f4', EDGE = '#cfcfcc';
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const out3 = (t) => 1 - Math.pow(1 - cl(t), 3), inOut = (t) => { t = cl(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const back = (t) => { t = cl(t); const c = 1.5; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
// tiempos en segundos: hojas, salto, golpe, nombre y final
const N = 12, FLIP0 = 0.34, STEP = 0.092, TURN = 0.15, JUMP = FLIP0 + STEP * N, LAND = JUMP + 0.46, NAME = LAND + 0.2, END = 3.0;
// medidas del logo, en las unidades de su SVG
const Q = { x: 566.62, y: 571.15, s: 1009.55, r: 214.36 }, B = { x: 1445.6, y: 1284, r: 383 }, L0 = 546, LS = 1320;

export function mountSplash(host, version, { start = 0 } = {}) {
  const c = document.createElement('canvas'); c.className = 'sp-c'; c.setAttribute('aria-label', 'Protop'); host.replaceChildren(c);
  const x = c.getContext('2d'), still = matchMedia('(prefers-reduced-motion:reduce)').matches, pSq = new Path2D(SQ), pBall = new Path2D(BALL), font = 'Outfit,system-ui,sans-serif';
  let W = 0, H = 0, u = 0, raf = 0, leave = 0;
  const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; u = Math.min(W * 0.74, H); c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); };
  size(); addEventListener('resize', size); document.fonts?.load?.('700 80px Outfit').catch(() => {});
  let t0 = performance.now() - (still ? END : start) * 1000;
  // la pelota en cada hoja (0 a 1 dentro del papel): entra, rebota dos veces y queda lista para saltar
  const R = 0.12, GY = 0.8;
  function drawn(i) {
    const p = i / (N - 1), X = mix(0.17, 0.72, p), k = p < 0.36 ? 1 - p / 0.36 : p < 0.8 ? (p - 0.36) / 0.44 : 1, h = p < 0.36 ? 0.5 * (1 - (1 - k) * (1 - k)) : p < 0.8 ? 0.4 * 4 * k * (1 - k) : 0, hit = h < 0.03 ? 1 : 0;
    return { x: X, y: GY - R * (hit ? 0.76 : 1) - h, sx: hit ? 1.22 : 0.96, sy: hit ? 0.76 : 1.06 };
  }
  const kind = (i) => (i < 4 ? 0 : i < 8 ? 1 : 2);
  function rough(px, py, rx, ry, seed, lw) { // trazo de lápiz, como dibujado a mano
    const n = (k) => { const s = Math.sin(seed * 91.7 + k * 47.3) * 9301.7; return s - Math.floor(s) - 0.5; };
    x.strokeStyle = PENCIL; x.lineCap = 'round';
    for (let p = 0; p < 3; p++) { x.globalAlpha = [0.95, 0.55, 0.35][p]; x.lineWidth = lw * [0.8, 0.55, 0.4][p]; x.beginPath(); const a0 = n(p) * 6; for (let i = 0; i <= 34; i++) { const a = a0 + i / 34 * 6.9, d = 1 + n(p * 9 + 3) * 0.1 + Math.sin(a * 2 + n(p + 5) * 6) * 0.035, X = px + Math.cos(a) * rx * d + n(p + 7) * rx * 0.1, Y = py + Math.sin(a) * ry * d; i ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke(); }
    x.globalAlpha = 1;
  }
  const round = (X, Y, s, h, r) => { x.beginPath(); x.roundRect(X, Y, s, h, Math.min(r, h / 2)); };
  function sheet(i, X, Y, s) { // una hoja con su dibujo; lo de antes se ve calcado
    const r = s * Q.r / Q.s, m = kind(i), lw = Math.max(1.6, s * 0.014);
    x.save(); round(X, Y, s, s, r); x.fillStyle = PAPER; x.fill(); x.clip();
    const jit = m ? 0 : Math.sin(i * 7) * s * 0.004; x.strokeStyle = m ? INK : PENCIL; x.lineWidth = m ? lw : lw * 0.7; x.lineCap = 'round'; x.beginPath(); x.moveTo(X + s * 0.1, Y + s * GY + jit); x.lineTo(X + s * 0.9, Y + s * GY - jit); x.stroke();
    for (let k = 2; k >= 1; k--) if (i - k >= 0) { const g = drawn(i - k); x.globalAlpha = 0.3 / k; x.strokeStyle = PENCIL; x.lineWidth = lw * 0.7; x.beginPath(); x.ellipse(X + g.x * s, Y + g.y * s, R * s * g.sx, R * s * g.sy, 0, 0, 7); x.stroke(); }
    x.globalAlpha = 1; const b = drawn(i), px = X + b.x * s, py = Y + b.y * s, rx = R * s * b.sx, ry = R * s * b.sy;
    if (m === 0) rough(px, py, rx, ry, i + 1, lw); else { x.beginPath(); x.ellipse(px, py, rx, ry, 0, 0, 7); if (m === 2) { x.fillStyle = NEON; x.fill(); } x.strokeStyle = INK; x.lineWidth = lw; x.stroke(); }
    x.restore();
  }
  function word(t, cy, s) { // en qué paso va, chiquito debajo del bloc
    const i = cl(Math.floor((t - FLIP0) / STEP), 0, N - 1), m = kind(i), a = cl((t - 0.2) / 0.2) * (1 - cl((t - JUMP) / 0.18)); if (a <= 0) return;
    const names = ['Boceto', 'Vector', 'Color'], fs = Math.max(13, u * 0.03), gap = fs * 1.5; x.font = `500 ${fs}px ${font}`; x.textBaseline = 'alphabetic'; const w = names.map((n) => x.measureText(n).width); let lx = W / 2 - (w[0] + w[1] + w[2] + gap * 2) / 2;
    names.forEach((n, k) => { x.globalAlpha = a * (k === m ? 1 : 0.32); x.fillStyle = '#fff'; x.fillText(n, lx, cy + s / 2 + fs * 2.6); lx += w[k] + gap; }); x.globalAlpha = 1;
  }
  function frame(now) {
    const t = Math.min((now - t0) / 1000, 9), cy = H * 0.47; x.clearRect(0, 0, W, H); x.fillStyle = BACK; x.fillRect(0, 0, W, H);
    if (t < JUMP) {
      const pop = back(t / 0.34), s = u * 0.44 * mix(0.8, 1, pop), X = W / 2 - s / 2, Y = cy - s / 2 + (1 - pop) * u * 0.06, r = s * Q.r / Q.s; x.globalAlpha = cl(t / 0.14);
      for (let k = 3; k >= 1; k--) { round(X + s * 0.012 * k, Y + s * 0.02 * k, s * (1 - 0.024 * k), s, r); x.fillStyle = ['#e2e2df', '#c4c4c1', '#9c9c99'][k - 1]; x.fill(); } // hojas de abajo
      const f = (t - FLIP0) / STEP, top = cl(Math.floor(f) + 1, 0, N - 1); sheet(top, X, Y, s); x.globalAlpha = 1;
      for (let i = Math.max(0, top - 2); i < top; i++) { // la hoja que se levanta gira sobre el borde de arriba
        const q = (t - FLIP0 - i * STEP) / TURN; if (q >= 1) continue; const a = inOut(q) * Math.PI, k = Math.cos(a), lift = Math.sin(a);
        x.save(); x.translate(W / 2, Y); x.transform(1 + lift * 0.07, 0, 0, k || 0.001, 0, 0); x.globalAlpha = q > 0.6 ? 1 - (q - 0.6) / 0.4 : 1;
        if (k > 0) { sheet(i, -s / 2, 0, s); round(-s / 2, 0, s, s, r); x.globalAlpha = lift * 0.28; x.fillStyle = '#000'; x.fill(); } else { round(-s / 2, 0, s, s, r); x.fillStyle = EDGE; x.fill(); } x.restore();
      }
      word(t, cy, s);
    } else {
      // del papel al logo: la hoja se pinta de verde y toma su medida
      const g = inOut((t - JUMP) / 0.4), mv = inOut((t - NAME) / 0.5), big = u * 0.44, ls = u * 0.3, S1 = big * LS / Q.s, sc = mix(S1, ls, Math.max(mv, 0)) / LS;
      const fs = u * 0.25; x.font = `700 ${fs}px ${font}`; const tw = x.measureText('Protop').width, gap = u * 0.055, all = ls + gap + tw;
      const hit = t - LAND, sh = hit > 0 ? Math.exp(-hit * 9) * Math.sin(hit * 34) * u * 0.02 : 0; // rebote del golpe
      const cx0 = W / 2 - (Q.x + Q.s / 2 - L0) * (S1 / LS), cy0 = cy - (Q.y + Q.s / 2 - 467) * (S1 / LS); // cuadrado centrado
      const ox = mix(cx0, W / 2 - all / 2, mv), oy = mix(cy0, cy - ls / 2, mv);
      if (mv > 0) { // el nombre sale de detrás del logo
        const nx = ox + LS * sc + gap * mv; x.save(); x.beginPath(); x.rect(ox + LS * sc * 0.98, 0, W, H); x.clip(); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; let lx = nx; [...'Protop'].forEach((l, i) => { const a = out3((t - NAME - 0.1 - i * 0.04) / 0.45); x.globalAlpha = a; x.fillText(l, lx - (1 - a) * fs * 0.9, cy + fs * 0.25); lx += x.measureText(l).width; }); x.restore();
      }
      const at = (dx, dy) => { x.translate(ox + dx, oy + dy); x.scale(sc, sc); x.translate(-L0, -467); };
      const from = drawn(N - 1), bx0 = Q.x + from.x * Q.s, by0 = Q.y + from.y * Q.s;
      x.save(); at(sh * -0.5, sh); // cuadrado
      if (t < LAND) { x.beginPath(); x.roundRect(Q.x, Q.y, Q.s, Q.s, Q.r); x.fillStyle = PAPER; x.fill(); x.save(); x.clip(); x.strokeStyle = INK; x.lineWidth = 14; x.lineCap = 'round'; x.beginPath(); x.moveTo(Q.x + Q.s * 0.1, Q.y + Q.s * GY); x.lineTo(Q.x + Q.s * 0.9, Q.y + Q.s * GY); x.stroke(); x.fillStyle = NEON; x.beginPath(); x.arc(bx0, Q.y + Q.s * GY, Math.max(0.1, g * 1350), 0, 7); x.fill(); x.restore(); }
      else { x.fillStyle = NEON; x.fill(pSq); }
      x.restore();
      x.save(); at(sh * 0.35, t < LAND ? 0 : Math.abs(sh) * 0.4); // pelota: salta hacia nosotros y cae en la esquina
      if (t < LAND) {
        const q = (t - JUMP) / (LAND - JUMP), up = 4 * q * (1 - q), r = mix(R * Q.s, B.r, inOut(q)), X = mix(bx0, B.x, q), Y = mix(by0, B.y, q) - up * 620, v = Math.abs(2 * q - 1);
        x.translate(X, Y); x.scale(1 - v * 0.08, 1 + v * 0.1); x.beginPath(); x.arc(0, 0, r, 0, 7); x.fillStyle = NEON; x.fill(); x.strokeStyle = BACK; x.lineWidth = mix(14, 76, q); x.stroke();
      } else { const k = Math.exp(-hit * 11) * Math.cos(hit * 30) * 0.2; x.translate(B.x, B.y); x.scale(1 + k, 1 - k); x.translate(-B.x, -B.y); x.fillStyle = NEON; x.fill(pBall); }
      x.restore();
      const w = hit / 0.34; if (w > 0 && w < 1) { // marcas del golpe
        x.save(); at(0, 0); x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineWidth = 20 * (1 - w); const e = out3(w); for (const a of [-0.55, -0.1, 0.35, 0.8, 1.25, 1.7, 2.15]) { x.beginPath(); x.moveTo(B.x + Math.cos(a) * (440 + e * 120), B.y + Math.sin(a) * (440 + e * 120)); x.lineTo(B.x + Math.cos(a) * (480 + e * 210), B.y + Math.sin(a) * (480 + e * 210)); x.stroke(); } x.restore();
      }
      const a = out3((t - NAME - 0.5) / 0.4); if (a > 0) { x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.globalAlpha = a * 0.7; x.font = `400 ${Math.max(15, u * 0.032)}px ${font}`; x.fillText('Dibuja. Dale tiempo. Míralo moverse.', W / 2, cy + ls * 0.5 + u * 0.1 + (1 - a) * 12); x.textAlign = 'left'; x.globalAlpha = a * 0.5; x.font = `400 13px ${font}`; x.fillText(version || '', 24, H - 22); x.globalAlpha = 1; }
    }
    if (leave) { // se abre desde el centro y deja ver la app
      const k = inOut((now - leave) / 620); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(W / 2, H / 2, Math.max(0.1, Math.hypot(W, H) * 0.55 * k), 0, 7); x.fill(); x.globalCompositeOperation = 'source-over'; if (now - leave > 640) { host.remove(); removeEventListener('resize', size); return; }
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return {
    setStep() {}, total: still ? 0.5 : END,
    out() { if (leave) return; if (still) { cancelAnimationFrame(raf); host.remove(); return; } leave = performance.now(); host.style.pointerEvents = 'none'; host.style.background = 'none'; },
    skip() { t0 = Math.min(t0, performance.now() - 2.6 * 1000); },
  };
}
