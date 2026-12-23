// Pantalla de carga a pantalla completa: una estrella gira cuadro a cuadro en una tira de hojas (boceto, vector, color);
// la tira se junta en una sola hoja, el fondo violeta aparece y la estrella sale del papel dejando su hueco: ese es el logo.
// Es la misma escena en la tablet, en la ventana de carga de la computadora y en el navegador.
import { TILE, SQ, STAR } from './logo.js';
const BACK = '#161616', INK = '#1b1b1b', VIOLET = '#7545F9', SOFT = '#b9a3ff', PENCIL = '#7a7a7a', PAPER = '#FEFEFE';
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const out3 = (t) => 1 - Math.pow(1 - cl(t), 3), inOut = (t) => { t = cl(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const back = (t, c = 1.5) => { t = cl(t); return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
// tiempos en segundos
const N = 6, STEP = 0.155, F0 = 0.1, JOIN = F0 + N * STEP + 0.12, TILE_AT = JOIN + 0.4, OUT = TILE_AT + 0.12, NAME = OUT + 0.42, END = 3.1;
// medidas del logo en las unidades de su SVG: cuadrado, hueco (la estrella un cuadro antes) y estrella
const U = 2769.3, Q = { x: 726.92, y: 732.73, s: 1295.15, r: 275 }, A = { x: 1587.4, y: 1535.5 }, B = { x: 1854.6, y: 1647.2 }, TILT = 34.03;

export function mountSplash(host, version, { start = 0 } = {}) {
  const c = document.createElement('canvas'); c.className = 'sp-c'; c.setAttribute('aria-label', 'Protop'); host.replaceChildren(c);
  const x = c.getContext('2d'), still = matchMedia('(prefers-reduced-motion:reduce)').matches, pSq = new Path2D(SQ), pStar = new Path2D(STAR), pTile = new Path2D(TILE), font = 'Outfit,system-ui,sans-serif';
  let W = 0, H = 0, u = 0, raf = 0, leave = 0;
  const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; u = Math.min(W * 0.78, H); c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); };
  size(); addEventListener('resize', size); document.fonts?.load?.('700 80px Outfit').catch(() => {});
  let t0 = performance.now() - (still ? END : start) * 1000;
  // estrella con centro en (px, py), girada «deg» grados; k = escala
  const star = (px, py, deg, k, fn) => { x.save(); x.translate(px, py); x.rotate((deg - TILT) * Math.PI / 180); x.scale(k, k); x.translate(-B.x, -B.y); fn(); x.restore(); };
  // cada dibujo de la tira, en unidades del cuadrado: la estrella sube, gira y baja
  const pose = (i) => { const p = i / (N - 1); return { x: Q.x + Q.s * mix(0.34, 0.6645, p), y: Q.y + Q.s * (mix(0.66, 0.62, p) - Math.sin(p * Math.PI) * 0.26), a: -180 + 180 * p, k: mix(0.5, 1, p) }; };
  // hoja i en su sitio; s = lado en pantalla
  function sheet(i, X, Y, s, a = 1) {
    const m = i >> 1, g = pose(i); x.save(); x.globalAlpha = a; x.translate(X, Y); x.scale(s / Q.s, s / Q.s); x.translate(-Q.x, -Q.y);
    x.beginPath(); x.roundRect(Q.x, Q.y, Q.s, Q.s, Q.r); x.fillStyle = PAPER; x.fill(); x.clip(); x.lineJoin = 'round';
    if (i) { const q = pose(i - 1); star(q.x, q.y, q.a, q.k, () => { x.globalAlpha = a * 0.55; x.strokeStyle = m === 2 ? SOFT : '#b5b5b5'; x.lineWidth = 16 / q.k; x.stroke(pStar); x.globalAlpha = a; }); }
    if (m === 0) for (let k = 0; k < 3; k++) star(g.x + [0, 14, -12][k], g.y + [0, -10, 13][k], g.a + [0, 3, -3.5][k], g.k * [1, 1.03, 0.97][k], () => { x.globalAlpha = a * [0.9, 0.5, 0.4][k]; x.strokeStyle = PENCIL; x.lineWidth = 15 / g.k; x.stroke(pStar); });
    else star(g.x, g.y, g.a, g.k, () => { if (m === 2) { x.fillStyle = VIOLET; x.fill(pStar); } else { x.strokeStyle = INK; x.lineWidth = 30 / g.k; x.stroke(pStar); } });
    x.restore();
  }
  function frame(now) {
    const t = Math.min((now - t0) / 1000, 9), cy = H * 0.47; x.clearRect(0, 0, W, H); x.fillStyle = BACK; x.fillRect(0, 0, W, H);
    const big = u * 0.3, j = inOut((t - JOIN) / 0.38);
    if (t < TILE_AT) {
      const s = Math.min(W * 0.86 / (N + (N - 1) * 0.14), H * 0.3), gap = s * 0.14, x0 = W / 2 - (N * s + (N - 1) * gap) / 2;
      const names = ['Boceto', 'Vector', 'Color'], fs = Math.max(13, u * 0.03); x.textBaseline = 'alphabetic'; x.textAlign = 'center'; x.font = `500 ${fs}px ${font}`; x.fillStyle = '#fff';
      names.forEach((n, m) => { const a = out3((t - F0 - m * 2 * STEP) / 0.25) * (1 - cl((t - JOIN) / 0.12)); if (a > 0) { x.globalAlpha = a * 0.8; x.fillText(n, x0 + (m * 2 + 1) * (s + gap) - gap / 2, cy + s / 2 + fs * 2.3); } }); x.globalAlpha = 1; x.textAlign = 'left';
      for (let i = 0; i < N; i++) { // las hojas aparecen una por una y luego se juntan
        const q = (t - F0 - i * STEP) / 0.24; if (q <= 0) continue; const p = back(q), k = mix(0.7, 1, p), S = mix(s * k, big, j), cx = mix(x0 + i * (s + gap) + s / 2, W / 2, j);
        x.save(); x.translate(cx, cy + (1 - p) * s * 0.18); x.rotate((1 - p) * 0.12 + Math.sin(j * Math.PI) * (i - 2.5) * 0.05); sheet(i, -S / 2, -S / 2, S, cl(q * 3)); x.restore();
      }
    } else {
      const mv = inOut((t - NAME) / 0.5), ls = u * 0.27, fs = u * 0.235; x.font = `700 ${fs}px ${font}`; const tw = x.measureText('Protop').width, gap = u * 0.055, all = ls + gap + tw;
      const T = mix(big * U / Q.s, ls, mv), k = T / U, ox = mix(W / 2 - (Q.x + Q.s / 2) * k, W / 2 - all / 2, mv), oy = mix(cy - (Q.y + Q.s / 2) * k, cy - ls / 2, mv);
      if (mv > 0) { // el nombre sale de detrás del logo
        x.save(); x.beginPath(); x.rect(ox + T * 0.98, 0, W, H); x.clip(); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; let lx = ox + T + gap; [...'Protop'].forEach((l, i) => { const a = out3((t - NAME - 0.1 - i * 0.04) / 0.45); x.globalAlpha = a; x.fillText(l, lx - (1 - a) * fs * 0.9, cy + fs * 0.25); lx += x.measureText(l).width; }); x.restore();
      }
      x.save(); x.translate(ox, oy); x.scale(k, k);
      const g = back((t - TILE_AT) / 0.34, 1.2), e = cl((t - OUT) / 0.42), m = back(e, 1.3), z = mix(Q.s / U * 0.98, 1, g); // el violeta crece por detrás de la hoja
      const mx = mix(Q.x + Q.s / 2, U / 2, cl(g)), my = mix(Q.y + Q.s / 2, U / 2, cl(g)); x.save(); x.translate(mx, my); x.scale(z, z); x.translate(-U / 2, -U / 2); x.fillStyle = VIOLET; x.fill(pTile); x.restore();
      x.fillStyle = PAPER;
      if (e >= 1) { x.fill(pSq); x.fill(pStar); } else {
        if (e > 0.38) x.fill(pSq); else { x.beginPath(); x.roundRect(Q.x, Q.y, Q.s, Q.s, Q.r); x.fill(); star(A.x, A.y, 0, 1, () => { x.fillStyle = VIOLET; x.fill(pStar); }); } // el hueco: la estrella un cuadro antes
        if (e > 0) { const at = (v) => [mix(A.x, B.x, v), mix(A.y, B.y, v) - Math.sin(cl(v) * Math.PI) * 170, mix(-180, TILT, v), 1 + Math.sin(cl(v) * Math.PI) * 0.14];
          star(...at(m), () => { x.globalAlpha = cl(e * 6); x.strokeStyle = VIOLET; x.lineWidth = 118; x.lineJoin = 'miter'; x.stroke(pStar); x.fillStyle = PAPER; x.fill(pStar); });
          for (const d of [0.12, 0.24]) star(...at(back(cl(e - d), 1.3)), () => { x.globalAlpha = (1 - e) * 0.5; x.strokeStyle = SOFT; x.lineWidth = 14; x.stroke(pStar); }); x.globalAlpha = 1; }
      }
      x.restore();
      const a = out3((t - NAME - 0.45) / 0.4); if (a > 0) { x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.globalAlpha = a * 0.7; x.font = `400 ${Math.max(15, u * 0.032)}px ${font}`; x.fillText('Dibuja. Dale tiempo. Míralo moverse.', W / 2, cy + ls * 0.5 + u * 0.1 + (1 - a) * 12); x.textAlign = 'left'; x.globalAlpha = a * 0.5; x.font = `400 13px ${font}`; x.fillText(version || '', 24, H - 22); x.globalAlpha = 1; }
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
