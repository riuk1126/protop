// Pantalla de carga a pantalla completa: una pelota cruza el papel en boceto, pasa a vector, toma color y arma el nombre.
// intro() es la misma escena en la tablet, en la ventana de carga de la computadora y en el navegador.
const INK = '#26272b', BLUE = '#4342FF', RED = '#FF405F', PENCIL = '#2f6fe0', PAPER = '#fbfaf6';
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const out3 = (t) => 1 - Math.pow(1 - cl(t), 3), inOut = (t) => { t = cl(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const back = (t) => { t = cl(t); const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const HIT = [0.62, 1.22, 1.78], FLOOD = 1.78, NAME = 2.02, END = 3.0; // segundos

export function mountSplash(host, version, { start = 0 } = {}) {
  const c = document.createElement('canvas'); c.className = 'sp-c'; c.setAttribute('aria-label', 'Protop'); host.replaceChildren(c);
  const x = c.getContext('2d'), still = matchMedia('(prefers-reduced-motion:reduce)').matches; let W = 0, H = 0, u = 0, raf = 0, leave = 0, font = 'Outfit,system-ui,sans-serif';
  const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; u = Math.min(W * 0.72, H); c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); };
  size(); addEventListener('resize', size); document.fonts?.load?.('800 80px Outfit').catch(() => {});
  if (start > FLOOD || still) host.style.background = BLUE; // al agrandar la ventana no parpadea
  let t0 = performance.now() - (still ? END : start) * 1000;
  const floor = () => H * 0.74, R = () => u * 0.1;
  // dónde está la pelota en el segundo t, y cuánto se aplasta
  function ball(t) {
    const r = R(), f = floor() - r, xs = [-r * 1.5, W * 0.24, W * 0.42, W * 0.5], ts = [0, ...HIT]; let i = 0; while (i < 2 && t > ts[i + 1]) i++;
    const k = cl((t - ts[i]) / (ts[i + 1] - ts[i])), top = [H * 0.52, H * 0.42, H * 0.3][i], px = mix(xs[i], xs[i + 1], k); let py;
    if (i === 0) py = f - top * (1 - k * k); else py = f - top * 4 * k * (1 - k);
    const near = Math.min(...HIT.map((h) => Math.abs(t - h))), sq = near < 0.07 ? 1 - near / 0.07 : 0, v = i === 0 ? k : Math.abs(2 * k - 1); // aplasta al chocar, estira al caer
    return { x: px, y: py + sq * r * 0.36, sx: 1 + sq * 0.4 - (1 - sq) * v * 0.1, sy: 1 - sq * 0.36 + (1 - sq) * v * 0.14 };
  }
  function rough(px, py, sx, sy, r, seed) { // trazo de lápiz que tiembla, como dibujado a mano
    const n = (k) => { const s = Math.sin(seed * 91.7 + k * 47.3) * 9301.7; return s - Math.floor(s) - 0.5; };
    x.strokeStyle = PENCIL; x.lineCap = 'round';
    for (let p = 0; p < 3; p++) { x.globalAlpha = [0.85, 0.5, 0.3][p]; x.lineWidth = Math.max(1.5, u * [0.006, 0.004, 0.003][p]); x.beginPath(); const a0 = n(p) * 6; for (let i = 0; i <= 34; i++) { const a = a0 + i / 34 * 6.9, d = 1 + n(p * 9 + 3) * 0.09 + Math.sin(a * 2 + n(p + 5) * 6) * 0.03; const X = px + Math.cos(a) * r * sx * d + n(p + 7) * r * 0.08, Y = py + Math.sin(a) * r * sy * d; i ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke(); }
    x.globalAlpha = 0.35; x.lineWidth = Math.max(1, u * 0.002); x.beginPath(); x.moveTo(px - r * sx * 1.25, py); x.lineTo(px + r * sx * 1.25, py); x.moveTo(px, py - r * sy * 1.25); x.lineTo(px, py + r * sy * 1.25); x.stroke(); x.globalAlpha = 1;
  }
  const oval = (b, r) => { x.beginPath(); x.ellipse(b.x, b.y, r * b.sx, r * b.sy, 0, 0, 7); };
  function frame(now) {
    const t = Math.min((now - t0) / 1000, 9), r = R(), fl = floor(); x.clearRect(0, 0, W, H); x.fillStyle = PAPER; x.fillRect(0, 0, W, H);
    if (t < FLOOD + 0.7) {
      const step = Math.floor(t * 12), mode = t < HIT[0] ? 0 : t < HIT[1] ? 1 : 2, b = ball(t);
      // suelo: se dibuja solo
      const g = out3(t / 0.7); x.strokeStyle = mode ? INK : PENCIL; x.lineWidth = Math.max(2, u * 0.006); x.lineCap = 'round'; x.beginPath(); x.moveTo(0, fl); for (let i = 1; i <= 40; i++) x.lineTo(W * g * i / 40, fl + (mode ? 0 : Math.sin(i * 3.1 + step * 2.3) * u * 0.0035)); x.stroke();
      // papel cebolla: rojo lo de antes, azul lo que viene
      for (let k = 5; k >= 1; k--) { const q = t - k * 0.075; if (q < 0) continue; oval(ball(q), r); x.globalAlpha = 0.34 - k * 0.055; x.strokeStyle = RED; x.lineWidth = Math.max(2, u * 0.005); x.stroke(); }
      if (t < HIT[2] - 0.08) { oval(ball(t + 0.08), r); x.globalAlpha = 0.2; x.strokeStyle = BLUE; x.stroke(); } x.globalAlpha = 1;
      // marcas de cada golpe
      HIT.slice(0, 2).forEach((h) => { const a = (t - h) / 0.35; if (a <= 0 || a >= 1) return; const p = ball(h), e = out3(a); x.strokeStyle = INK; x.lineWidth = Math.max(2, u * 0.007 * (1 - a)); for (const s of [-1, 1]) for (const v of [0.12, 0.42, 0.8]) { x.beginPath(); x.moveTo(p.x + s * r * (1.5 + e * 0.5) * Math.cos(v), fl - r * 0.1 - r * (1 + e * 0.6) * Math.sin(v)); x.lineTo(p.x + s * r * (1.65 + e * 0.95) * Math.cos(v), fl - r * 0.1 - r * (1.1 + e * 1.1) * Math.sin(v)); x.stroke(); } });
      if (mode === 0) rough(b.x, b.y, b.sx, b.sy, r, step);
      else { oval(b, r); if (mode === 2) { x.save(); x.clip(); x.fillStyle = RED; const e = out3((t - HIT[1]) / 0.32); x.fillRect(b.x - r * 2, b.y + r * 1.5 - r * 3.2 * e, r * 4, r * 3.4); x.restore(); oval(b, r); } x.strokeStyle = INK; x.lineWidth = Math.max(3, u * 0.011); x.stroke(); }
      // los tres pasos, escritos grandes
      const w = ['Boceto', 'Vector', 'Color'][mode], ta = t - [0, HIT[0], HIT[1]][mode], e = out3(ta / 0.28); x.save(); x.globalAlpha = e; x.font = `800 ${u * 0.17}px ${font}`; x.textBaseline = 'top'; const tx = W * 0.94 - x.measureText(w).width, ty = H * 0.09 + (1 - e) * u * 0.05;
      if (mode === 0) { x.strokeStyle = PENCIL; x.lineWidth = Math.max(1.5, u * 0.0035); x.strokeText(w, tx + Math.sin(step * 5) * 1.4, ty + Math.cos(step * 3) * 1.4); x.globalAlpha = e * 0.45; x.strokeText(w, tx + Math.sin(step * 7 + 2) * 2.6, ty + 2); x.globalAlpha = e; x.fillStyle = PAPER; x.fillText(w, tx, ty); } else if (mode === 1) { x.strokeStyle = INK; x.lineWidth = Math.max(4, u * 0.012); x.lineJoin = 'round'; x.strokeText(w, tx, ty); x.fillStyle = PAPER; x.fillText(w, tx, ty); } else { x.fillStyle = RED; x.fillText(w, tx, ty); } x.restore();
      // la barra de carga es una tira de fotogramas
      const n = Math.max(12, Math.round(W / 46)), pad = W * 0.06, cw = (W - pad * 2) / n, done = Math.floor(cl(t / FLOOD) * n); for (let i = 0; i < n; i++) { x.fillStyle = i === done ? RED : i < done ? INK : '#dcdbd5'; x.fillRect(pad + i * cw, H - Math.max(26, H * 0.06), cw - 4, Math.max(8, H * 0.012)); }
    }
    if (t >= FLOOD) {
      // el último golpe llena todo de color
      const p = ball(FLOOD), k = inOut((t - FLOOD) / 0.55), far = Math.hypot(W, H); x.fillStyle = BLUE; x.beginPath(); x.arc(p.x, p.y, Math.max(0.1, r * 0.5 + far * k), 0, 7); x.fill();
      // el nombre: la pelota roja es la primera «o»
      const fs = u * 0.3; x.font = `800 ${fs}px ${font}`; x.textBaseline = 'alphabetic'; const L = ['P', 'r', '', 't', 'o', 'p'], ow = x.measureText('o').width, ws = L.map((l) => (l ? x.measureText(l).width : ow)), tw = ws.reduce((a, b) => a + b, 0), by = H * 0.5 + fs * 0.24; let lx = (W - tw) / 2;
      L.forEach((l, i) => { const a = back((t - NAME - i * 0.045) / 0.42); if (l && t > NAME + i * 0.045) { x.save(); x.fillStyle = '#fff'; x.beginPath(); x.rect(0, by - fs, W, fs * 1.32); x.clip(); x.fillText(l, lx, by + (1 - a) * fs * 1.2); x.restore(); } if (!l) { const q = cl((t - FLOOD) / 0.62), e = inOut(q), rr = mix(r, ow * 0.46, e), X = mix(p.x, lx + ow / 2, e), Y = mix(p.y, by - fs * 0.245, e) - Math.sin(q * Math.PI) * H * 0.26, land = cl((t - FLOOD - 0.62) / 0.28), sq = q >= 1 ? Math.sin(land * Math.PI) * (1 - land) * 0.5 : 0; x.fillStyle = RED; x.beginPath(); x.ellipse(X, Y + rr * sq, rr * (1 + sq), rr * (1 - sq), 0, 0, 7); x.fill(); } lx += ws[i]; });
      const a = out3((t - 2.45) / 0.4); if (a > 0) { x.globalAlpha = a; x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = `500 ${Math.max(15, u * 0.034)}px ${font}`; x.fillText('Dibuja. Dale tiempo. Míralo moverse.', W / 2, by + fs * 0.55 + (1 - a) * 12); x.textAlign = 'left'; x.globalAlpha = 1; x.globalAlpha = a * 0.75; x.font = `400 14px ${font}`; x.fillText(version || '', W * 0.03, H - 24); x.globalAlpha = 1; }
    }
    if (leave) { // se abre desde la «o» y deja ver la app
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
