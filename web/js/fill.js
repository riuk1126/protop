// Bote de pintura rápido: trabaja solo en la zona que se pinta, no en toda la hoja.
// bar: 1 donde hay línea. Todo es Uint8Array de W*H.

// engorda r píxeles (en cuadrado). Va por tramos: una hoja con líneas es casi toda vacía
export function dilate(m, W, H, r) {
  if (r <= 0) return m; const out = new Uint8Array(W * H), N = W * H; let k = m.indexOf(1);
  while (k >= 0) {
    const y = (k / W) | 0, end = (y + 1) * W; let e = k + 1; while (e < end && m[e]) e++;
    const x0 = Math.max(0, k - y * W - r), x1 = Math.min(W, e - y * W + r), a = Math.max(0, y - r), b = Math.min(H - 1, y + r);
    for (let q = a; q <= b; q++) out.fill(1, q * W + x0, q * W + x1);
    if (e >= N) break; k = m[e] ? e : m.indexOf(1, e);
  }
  return out;
}
// líneas de una imagen: todo lo que tenga más de «lim» de opacidad
export function barFrom(img, lim) { const p = new Uint32Array(img.data.buffer), n = p.length, bar = new Uint8Array(n); for (let k = 0; k < n; k++) if (p[k] >>> 24 > lim) bar[k] = 1; return bar; }

// ¿la zona que sale de k se escapa hasta el borde de la hoja? Se detiene apenas lo toca. Devuelve su tamaño, o 0 si se escapa
export function contained(barG, W, H, k0) {
  const F = barG.slice(), st = [k0]; let area = 0;
  while (st.length) {
    const k = st.pop(); if (F[k]) continue; const y = (k / W) | 0, r0 = y * W, r1 = r0 + W; let a = k, b = k + 1; while (a > r0 && !F[a - 1]) a--; while (b < r1 && !F[b]) b++;
    if (a === r0 || b === r1 || y === 0 || y === H - 1) return 0; F.fill(1, a, b); area += b - a;
    for (const d of [-W, W]) { let open = false; for (let i = a + d; i < b + d; i++) { if (F[i]) open = false; else if (!open) { st.push(i); open = true; } } }
  }
  return area;
}
// copia chica de las líneas (1 de cada f píxeles), para buscar huecos rápido en hojas grandes
export function shrink(bar, W, H, f) { const w = Math.ceil(W / f), h = Math.ceil(H / f), o = new Uint8Array(w * h); for (let k = bar.indexOf(1); k >= 0; k = bar.indexOf(1, k + 1)) { const y = (k / W) | 0; o[((y / f) | 0) * w + (((k - y * W) / f) | 0)] = 1; } return { b: o, w, h }; }
// punto libre más cercano a (sx, sy) sin cruzar una línea: con huecos cerrados, tocar cerca de la línea también vale
export function nearFree(bar, barG, W, H, sx, sy, r) {
  if (!barG[sy * W + sx]) return sy * W + sx; const c = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = sx + dx, y = sy + dy; if (x >= 0 && y >= 0 && x < W && y < H && !barG[y * W + x]) c.push([dx * dx + dy * dy, dx, dy]); }
  c.sort((p, q) => p[0] - q[0]);
  for (const [, dx, dy] of c.slice(0, 400)) { const n = Math.max(Math.abs(dx), Math.abs(dy)); let ok = true; for (let i = 1; i < n && ok; i++) if (bar[(sy + Math.round(dy * i / n)) * W + sx + Math.round(dx * i / n)]) ok = false; if (ok) return (sy + dy) * W + sx + dx; }
  return -1;
}

// Zona a pintar desde (sx, sy). gap: huecos que se cierran solos. Devuelve { mask, x, y, w, h }: mask vale 2 en lo pintado
export function fillZone(bar, barG, W, H, sx, sy, gap) {
  if (barG[sy * W + sx]) barG = bar;
  // F: 0 libre · 1 línea · 2 pintado. F4 mira de a cuatro para saltar rápido los tramos parejos
  const N4 = Math.ceil(W * H / 4), buf = new ArrayBuffer(N4 * 4), F = new Uint8Array(buf), F4 = new Int32Array(buf); F.set(barG);
  const skip = (i, e, v, v4) => { while (i < e && (i & 3)) { if (F[i] !== v) return i; i++; } while (i + 4 <= e && F4[i >> 2] === v4) i += 4; while (i < e && F[i] === v) i++; return i; };
  let st = new Int32Array(4096), n = 0, X0 = W, X1 = -1, Y0 = H, Y1 = -1; let edge = new Int32Array(8192), en = 0;
  const push = (k) => { if (n === st.length) { const s = new Int32Array(n * 2); s.set(st); st = s; } st[n++] = k; }, mark = (k) => { if (en === edge.length) { const s = new Int32Array(en * 2); s.set(edge); edge = s; } edge[en++] = k; };
  push(sy * W + sx);
  while (n) {
    const k = st[--n]; if (F[k]) continue; const y = (k / W) | 0, r0 = y * W, r1 = r0 + W; let a = k;
    while (a > r0 && !F[a - 1]) a--; const b = skip(k, r1, 0, 0);
    F.fill(2, a, b); mark(a); if (b - 1 > a) mark(b - 1);
    if (a - r0 < X0) X0 = a - r0; if (b - 1 - r0 > X1) X1 = b - 1 - r0; if (y < Y0) Y0 = y; if (y > Y1) Y1 = y;
    for (const d of [-W, W]) { if (d < 0 ? y === 0 : y === H - 1) continue; let i = a + d; const e = b + d; while (i < e) { const v = F[i]; if (v === 0) { push(i); i = skip(i, e, 0, 0); } else if (v === 2) i = skip(i, e, 2, 0x02020202); else { mark(i - d); i++; } } }
  }
  // crece desde el borde: primero hasta tocar la línea (si se cerraron huecos) y luego 2 píxeles por debajo de ella, para que no queden bordes blancos
  const step = (list, len, onBar, to) => {
    {
      let nx = new Int32Array(Math.max(1024, len * 2)), m = 0;
      for (let i = 0; i < len; i++) {
        const k = list[i], y = (k / W) | 0, x = k - y * W;
        for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= H) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if ((!dx && !dy) || xx < 0 || xx >= W) continue; const q = yy * W + xx; if (F[q] !== 1 || !!bar[q] !== onBar) continue;
          if (dx && dy && !onBar && bar[y * W + xx] && bar[yy * W + x]) continue; // no se cuela en diagonal entre dos puntos de la línea
          F[q] = to; if (m === nx.length) { const t = new Int32Array(m * 2); t.set(nx); nx = t; } nx[m++] = q; } }
      }
      if (!onBar && to === 2) for (let i = 0; i < m; i++) mark(nx[i]);
      return [nx, m];
    }
  };
  let ext = 2;
  if (gap > 0 && barG !== bar) { // por el hueco crecen los dos lados a la vez y se encuentran a la mitad: la pintura no se asoma afuera
    ext += gap + 1; const bx0 = Math.max(0, X0 - ext * 2), bx1 = Math.min(W - 1, X1 + ext * 2), by0 = Math.max(0, Y0 - ext * 2), by1 = Math.min(H - 1, Y1 + ext * 2), out = [];
    for (let y = by0; y <= by1; y++) for (let k = y * W + bx0, e = y * W + bx1; k <= e; k++) { k = skip(k, e + 1, 2, 0x02020202); if (k > e) break; if (F[k] === 0 && ((k > y * W && F[k - 1] === 1) || (k < y * W + W - 1 && F[k + 1] === 1) || (y > 0 && F[k - W] === 1) || (y < H - 1 && F[k + W] === 1))) out.push(k); }
    let A = [edge.slice(0, en), en], O = [Int32Array.from(out), out.length]; for (let i = 0; i <= gap; i++) { A = step(A[0], A[1], false, 2); O = step(O[0], O[1], false, 3); }
  }
  { let A = [edge.slice(0, en), en]; for (let i = 0; i < 2; i++) A = step(A[0], A[1], true, 2); }
  const x = Math.max(0, X0 - ext), y = Math.max(0, Y0 - ext); return { mask: F, x, y, w: Math.min(W - 1, X1 + ext) - x + 1, h: Math.min(H - 1, Y1 + ext) - y + 1 };
}
// la zona como imagen de un solo color
export function zoneImage(Z, W, [r, g, b]) { const im = new ImageData(Z.w, Z.h), d = new Uint32Array(im.data.buffer), c = (255 << 24 | b << 16 | g << 8 | r) >>> 0; for (let j = 0; j < Z.h; j++) { const o = (Z.y + j) * W + Z.x, t = j * Z.w; let i = 0; while (i < Z.w) { while (i < Z.w && Z.mask[o + i] !== 2) i++; const a = i; while (i < Z.w && Z.mask[o + i] === 2) i++; if (i > a) d.fill(c, t + a, t + i); } } return im; }
