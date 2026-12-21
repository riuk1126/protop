// Llevar los colores de un dibujo a otro: busca qué zona corresponde a cuál y copia su color
// labels: zonas cerradas por las líneas (0 = línea). Devuelve cada zona con su tamaño, centro y caja
export function regions(bar, W, H) {
  const lab = new Int32Array(W * H), R = [null], q = new Int32Array(W * H);
  for (let s = 0; s < W * H; s++) {
    if (bar[s] || lab[s]) continue; const id = R.length; let a = 0, b = 1, sx = 0, sy = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; q[0] = s; lab[s] = id;
    while (a < b) { const k = q[a++], x = k % W, y = (k / W) | 0; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x && !lab[k - 1] && !bar[k - 1]) { lab[k - 1] = id; q[b++] = k - 1; } if (x < W - 1 && !lab[k + 1] && !bar[k + 1]) { lab[k + 1] = id; q[b++] = k + 1; } if (y && !lab[k - W] && !bar[k - W]) { lab[k - W] = id; q[b++] = k - W; } if (y < H - 1 && !lab[k + W] && !bar[k + W]) { lab[k + W] = id; q[b++] = k + W; } }
    R.push({ id, n: b, cx: sx / b, cy: sy / b, x0, x1, y0, y1, out: x0 === 0 || y0 === 0 || x1 === W - 1 || y1 === H - 1, col: null });
  }
  return { lab, R, W, H };
}
// color que ya tiene cada zona (si está pintada en su mayor parte)
export function readColors(G, d) {
  const N = G.R.length, m = Array.from({ length: N }, () => new Map()), n = new Uint32Array(N);
  for (let k = 0, j = 0; k < G.lab.length; k++, j += 4) { const i = G.lab[k]; if (!i || d[j + 3] < 40) continue; n[i]++; const key = (d[j] >> 3) << 10 | (d[j + 1] >> 3) << 5 | d[j + 2] >> 3; const e = m[i].get(key); if (e) { e[0]++; e[1] += d[j]; e[2] += d[j + 1]; e[3] += d[j + 2]; e[4] += d[j + 3]; } else m[i].set(key, [1, d[j], d[j + 1], d[j + 2], d[j + 3]]); }
  for (let i = 1; i < N; i++) if (n[i] > G.R[i].n * 0.55) { let best = null; for (const e of m[i].values()) if (!best || e[0] > best[0]) best = e; G.R[i].col = [1, 2, 3, 4].map((c) => Math.round(best[c] / best[0])); }
  return G;
}
function ink(bar, W, H) { let n = 0, sx = 0, sy = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; for (let k = 0; k < W * H; k++) if (bar[k]) { const x = k % W, y = (k / W) | 0; n++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return n ? { cx: sx / n, cy: sy / n, w: x1 - x0 + 1, h: y1 - y0 + 1 } : null; }
// asigna a las zonas de B los colores de A
export function matchColors(A, barA, B, barB) {
  const { W, H } = A, a = ink(barA, W, H), b = ink(barB, W, H); if (!a || !b) return 0;
  const kx = b.w / a.w, ky = b.h / a.h, diag = Math.hypot(b.w, b.h), min = W * H * 0.00004;
  // cuánto se pisan las zonas al poner un dibujo sobre el otro
  const NA = A.R.length, over = new Map();
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const t = B.lab[y * W + x]; if (!t) continue; const sx = Math.round((x - b.cx) / kx + a.cx), sy = Math.round((y - b.cy) / ky + a.cy); if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue; const s = A.lab[sy * W + sx]; if (s) over.set(t * NA + s, (over.get(t * NA + s) || 0) + 4); }
  const pairs = [];
  for (const t of B.R) { if (!t || t.n < min) continue; for (const s of A.R) { if (!s || s.n < min || s.out !== t.out) continue;
    const sn = s.n * kx * ky, d = s.out ? 0 : Math.hypot((s.cx - a.cx) * kx + b.cx - t.cx, (s.cy - a.cy) * ky + b.cy - t.cy) / diag, ar = Math.abs(Math.log(t.n / sn));
    const o = Math.min(1, (over.get(t.id * NA + s.id) || 0) / Math.min(t.n, sn)); const form = Math.abs(Math.log(((t.x1 - t.x0 + 1) * (s.y1 - s.y0 + 1)) / ((t.y1 - t.y0 + 1) * (s.x1 - s.x0 + 1))));
    const c = d * 3 + ar * 0.3 + form * 0.12 - o * 0.7; if (c < 0.55) pairs.push([c, t, s]); } }
  pairs.sort((p, q) => p[0] - q[0]); const uT = new Set(), uS = new Set(); let n = 0;
  const put = (t, s) => { uT.add(t.id); uS.add(s.id); if (s.col) { t.col = s.col; n++; } };
  for (const [, t, s] of pairs) if (!uT.has(t.id) && !uS.has(s.id)) put(t, s);
  for (const [c, t, s] of pairs) if (!uT.has(t.id) && c < 0) put(t, s); // una zona que se partió en dos
  return n;
}
