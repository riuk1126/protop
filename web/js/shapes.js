// Reconoce formas al mantener el lápiz quieto al final del trazo (línea, círculo, elipse, rectángulo, triángulo, polígono, arco)
const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function rdp(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const a = pts[0], b = pts[pts.length - 1]; let idx = -1, max = 0;
  const L = D(a, b) || 1e-6;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const d = Math.abs((b.y - a.y) * p.x - (b.x - a.x) * p.y + b.x * a.y - b.y * a.x) / L;
    if (d > max) { max = d; idx = i; }
  }
  if (max > eps) { const l = rdp(pts.slice(0, idx + 1), eps), r = rdp(pts.slice(idx), eps); return l.slice(0, -1).concat(r); }
  return [a, b];
}
function lineDev(pts, a, b) {
  const L = D(a, b) || 1e-6; let max = 0;
  for (const p of pts) max = Math.max(max, Math.abs((b.y - a.y) * p.x - (b.x - a.x) * p.y + b.x * a.y - b.y * a.x) / L);
  return max;
}
function ellipseFit(pts) {
  let cx = 0, cy = 0; for (const p of pts) { cx += p.x; cy += p.y; } cx /= pts.length; cy /= pts.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const p of pts) { const dx = p.x - cx, dy = p.y - cy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  sxx /= pts.length; syy /= pts.length; sxy /= pts.length;
  const tr = sxx + syy, det = sxx * syy - sxy * sxy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
  const l1 = tr / 2 + disc, l2 = tr / 2 - disc;
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const a = Math.sqrt(2 * l1), b = Math.sqrt(2 * Math.max(l2, 1e-6));
  const co = Math.cos(-ang), si = Math.sin(-ang);
  let err = 0;
  for (const p of pts) { const dx = p.x - cx, dy = p.y - cy; const u = dx * co - dy * si, v = dx * si + dy * co; err += Math.abs(Math.hypot(u / a, v / b) - 1); }
  return { cx, cy, a, b, ang, err: err / pts.length };
}
function circleFit(pts) { // Kasa
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sxxx = 0, syyy = 0, sxyy = 0, sxxy = 0; const n = pts.length;
  for (const { x, y } of pts) { sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; sxxx += x * x * x; syyy += y * y * y; sxyy += x * y * y; sxxy += x * x * y; }
  const A = n * sxx - sx * sx, B = n * sxy - sx * sy, C = n * syy - sy * sy;
  const Dd = 0.5 * (n * sxyy - sx * syy + n * sxxx - sx * sxx), E = 0.5 * (n * sxxy - sy * sxx + n * syyy - sy * syy);
  const den = A * C - B * B; if (Math.abs(den) < 1e-9) return null;
  const cx = (Dd * C - B * E) / den, cy = (A * E - B * Dd) / den;
  let r = 0; for (const p of pts) r += Math.hypot(p.x - cx, p.y - cy); r /= n;
  let err = 0; for (const p of pts) err += Math.abs(Math.hypot(p.x - cx, p.y - cy) - r); err /= n;
  return { cx, cy, r, err };
}
const angleAt = (a, b, c) => { const v1 = { x: a.x - b.x, y: a.y - b.y }, v2 = { x: c.x - b.x, y: c.y - b.y }; return Math.acos(Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / ((Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y)) || 1)))) * 180 / Math.PI; };

export function recognize(raw, minPx = 6) {
  const pts = raw.map((p) => ({ x: p.x, y: p.y }));
  if (pts.length < 4) return null;
  let len = 0; for (let i = 1; i < pts.length; i++) len += D(pts[i - 1], pts[i]);
  if (len < minPx * 3) return null;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys), diag = Math.hypot(bw, bh) || 1;
  const first = pts[0], last = pts[pts.length - 1], chord = D(first, last);

  // línea recta
  if (chord > len * 0.82 && lineDev(pts, first, last) < Math.max(minPx, chord * 0.07)) return { type: 'line', label: 'Línea', a: first, b: last };

  // ¿se cerró? por distancia entre puntas o porque dio casi una vuelta completa alrededor del centro
  let cx0 = 0, cy0 = 0; pts.forEach((q) => { cx0 += q.x; cy0 += q.y; }); cx0 /= pts.length; cy0 /= pts.length;
  let turn = 0; for (let i = 1; i < pts.length; i++) { let d = Math.atan2(pts[i].y - cy0, pts[i].x - cx0) - Math.atan2(pts[i - 1].y - cy0, pts[i - 1].x - cx0); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; turn += d; }
  const closed = chord < Math.max(bw, bh) * 0.38 || Math.abs(turn) > 4.75;
  if (closed) {
    // si dio más de una vuelta, se usa solo la primera
    let use = pts;
    if (Math.abs(turn) > 6.6) { let acc = 0; for (let i = 1; i < pts.length; i++) { let d = Math.atan2(pts[i].y - cy0, pts[i].x - cx0) - Math.atan2(pts[i - 1].y - cy0, pts[i - 1].x - cx0); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; acc += d; if (Math.abs(acc) >= 6.2832) { use = pts.slice(0, i + 1); break; } } }
    const e = ellipseFit(use);
    let far = 0, fd = 0; use.forEach((q, i) => { const d = D(q, use[0]); if (d > fd) { fd = d; far = i; } });
    let poly = rdp(use.slice(0, far + 1), diag * 0.08).concat(rdp(use.slice(far), diag * 0.08).slice(1));
    if (poly.length > 2 && D(poly[0], poly[poly.length - 1]) < diag * 0.2) poly.pop();
    poly = poly.filter((q, i) => i === 0 || D(q, poly[i - 1]) > diag * 0.12);
    if (poly.length > 3 && D(poly[0], poly[poly.length - 1]) < diag * 0.12) poly.pop();
    for (let changed = true; changed && poly.length > 3;) { changed = false; for (let i = 0; i < poly.length; i++) { const a = angleAt(poly[(i + poly.length - 1) % poly.length], poly[i], poly[(i + 1) % poly.length]); if (a > 150) { poly.splice(i, 1); changed = true; break; } } }
    const n = poly.length;
    const angs = n >= 3 ? poly.map((p, i) => angleAt(poly[(i + n - 1) % n], p, poly[(i + 1) % n])) : [];
    // esquinas de verdad: ángulos cerrados en todos los vértices y el trazo no se parece a una elipse
    const sharp = n >= 3 && n <= 6 && angs.every((a) => a < 128) && e.err > 0.075;
    if (!sharp && Math.abs(turn) < 5.9) { const c = circleFit(use); if (c && c.err < c.r * 0.09) return { type: 'circle', label: 'Círculo', cx: c.cx, cy: c.cy, a: c.r, b: c.r, ang: 0 }; }
    if (!sharp && e.err < 0.2) {
      if (e.b / e.a > 0.78) { const r = (e.a + e.b) / 2; return { type: 'circle', label: 'Círculo', cx: e.cx, cy: e.cy, a: r, b: r, ang: 0 }; }
      return { type: 'ellipse', label: 'Elipse', cx: e.cx, cy: e.cy, a: e.a, b: e.b, ang: e.ang };
    }
    if (n === 3) return { type: 'poly', label: 'Triángulo', pts: poly };
    if (n === 4) {
      if (angs.every((a) => Math.abs(a - 90) < 25)) {
        const ang = Math.atan2(poly[1].y - poly[0].y, poly[1].x - poly[0].x);
        const deg = ((ang * 180 / Math.PI) % 90 + 90) % 90;
        if (deg < 12 || deg > 78) { const x0 = Math.min(...xs), y0 = Math.min(...ys); return { type: 'poly', label: Math.abs(bw - bh) < Math.max(bw, bh) * 0.1 ? 'Cuadrado' : 'Rectángulo', pts: [{ x: x0, y: y0 }, { x: x0 + bw, y: y0 }, { x: x0 + bw, y: y0 + bh }, { x: x0, y: y0 + bh }] }; }
        const w = (D(poly[0], poly[1]) + D(poly[2], poly[3])) / 2, h = (D(poly[1], poly[2]) + D(poly[3], poly[0])) / 2;
        const cx = poly.reduce((t, p) => t + p.x, 0) / 4, cy = poly.reduce((t, p) => t + p.y, 0) / 4, co = Math.cos(ang), si = Math.sin(ang);
        return { type: 'poly', label: 'Rectángulo', pts: [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([u, v]) => ({ x: cx + u * co - v * si, y: cy + u * si + v * co })) };
      }
      return { type: 'poly', label: 'Cuadrilátero', pts: poly };
    }
    if (n >= 5 && n <= 8) return { type: 'poly', label: 'Polígono', pts: poly };
    return { type: 'ellipse', label: 'Elipse', cx: e.cx, cy: e.cy, a: e.a, b: e.b, ang: e.ang };
  }
  // arco
  const c = circleFit(pts);
  if (c && c.err < c.r * 0.07 && c.r < diag * 3) {
    const a0 = Math.atan2(first.y - c.cy, first.x - c.cx), mid = pts[pts.length >> 1];
    let a1 = Math.atan2(last.y - c.cy, last.x - c.cx); const am = Math.atan2(mid.y - c.cy, mid.x - c.cx);
    const norm = (a) => ((a % 6.2832) + 6.2832) % 6.2832;
    let ccw = norm(am - a0) < norm(a1 - a0);
    let sweep = ccw ? norm(a1 - a0) : -norm(a0 - a1);
    if (Math.abs(sweep) > 0.6) return { type: 'arc', label: 'Arco', cx: c.cx, cy: c.cy, r: c.r, a0, sweep };
  }
  const poly = rdp(pts, diag * 0.06);
  if (poly.length <= 5) return { type: 'polyline', label: 'Trazo recto', pts: poly };
  return null;
}

// Convierte la forma en puntos para dibujarla con el pincel. k = escala, around = centro
export function shapePoints(s, k = 1, p = 0.6) {
  const out = [];
  const cen = center(s);
  const sc = (q) => ({ x: cen.x + (q.x - cen.x) * k, y: cen.y + (q.y - cen.y) * k, p });
  if (s.type === 'line') return [sc(s.a), sc(s.b)].map((q) => ({ ...q })).flatMap((q, i, arr) => i === 0 ? [q] : densify(arr[0], q, p));
  if (s.type === 'circle' || s.type === 'ellipse') {
    const n = Math.max(48, Math.round((s.a + s.b) * k / 3)), co = Math.cos(s.ang), si = Math.sin(s.ang);
    for (let i = 0; i <= n; i++) { const t = i / n * 6.2832, u = Math.cos(t) * s.a * k, v = Math.sin(t) * s.b * k; out.push({ x: s.cx + u * co - v * si, y: s.cy + u * si + v * co, p }); }
    return out;
  }
  if (s.type === 'arc') {
    const n = Math.max(24, Math.round(Math.abs(s.sweep) * s.r * k / 3));
    for (let i = 0; i <= n; i++) { const t = s.a0 + s.sweep * i / n; out.push({ x: s.cx + Math.cos(t) * s.r * k, y: s.cy + Math.sin(t) * s.r * k, p }); }
    return out;
  }
  const ps = s.pts.map(sc);
  if (s.type === 'poly') ps.push(ps[0]);
  for (let i = 0; i < ps.length; i++) { if (i === 0) out.push(ps[0]); else out.push(...densify(ps[i - 1], ps[i], p)); }
  return out;
}
function densify(a, b, p) { const n = Math.max(1, Math.ceil(D(a, b) / 4)); const r = []; for (let i = 1; i <= n; i++) r.push({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n, p }); return r; }
export function center(s) {
  if (s.type === 'line') return { x: s.a.x, y: s.a.y };
  if (s.cx !== undefined) return { x: s.cx, y: s.cy };
  const n = s.pts.length; return { x: s.pts.reduce((t, q) => t + q.x, 0) / n, y: s.pts.reduce((t, q) => t + q.y, 0) / n };
}
