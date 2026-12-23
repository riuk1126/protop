// Carpetas del inicio. La lista (nombre y color) se guarda en el equipo y se sincroniza con la cuenta;
// cada proyecto recuerda en qué carpeta está (campo «folder»). Borrar una carpeta nunca borra animaciones.
import { uid } from './ui.js';

const key = (o) => 'protop-carpetas:' + o;
export const COLORS = ['#6FDDA5', '#7d7cff', '#ff5a74', '#ff9f43', '#f5cf45', '#45c97f', '#3fb8e8'];
const read = (o) => { try { const l = JSON.parse(localStorage.getItem(key(o)) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
const write = (o, l) => localStorage.setItem(key(o), JSON.stringify(l));
const valid = (f) => f && typeof f.id === 'string' && f.upd > 0 && (f.del || typeof f.name === 'string');

export const folders = (o) => read(o).filter((f) => !f.del).sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' }));
export const folder = (o, id) => (id && read(o).find((f) => f.id === id && !f.del)) || null;
function put(o, f) { const l = read(o).filter((x) => x.id !== f.id); l.push({ ...f, upd: Math.max(Date.now(), (f.upd || 0) + 1) }); write(o, l); window.dispatchEvent(new CustomEvent('protop:folders')); return f.id; }
export const saveFolder = (o, { id, name, color }) => put(o, { ...(folder(o, id) || { id: id || uid() }), name: name.trim().slice(0, 60) || 'Carpeta', color: COLORS.includes(color) ? color : COLORS[0] });
export const deleteFolder = (o, id) => { const f = folder(o, id); if (f) put(o, { id, upd: f.upd, del: 1 }); };
// junta las de este equipo con las de la nube: de cada carpeta gana el cambio más reciente
export function mergeFolders(o, remote) {
  const m = new Map(read(o).map((f) => [f.id, f])), R = (Array.isArray(remote) ? remote : []).filter(valid), was = new Map(R.map((f) => [f.id, f.upd])); let changed = false;
  for (const r of R) { const l = m.get(r.id); if (!l || r.upd > l.upd) { m.set(r.id, { id: r.id, name: r.name, color: COLORS.includes(r.color) ? r.color : COLORS[0], upd: r.upd, ...(r.del ? { del: 1 } : {}) }); changed = true; } }
  const list = [...m.values()]; if (changed) write(o, list);
  return { list, changed, upload: list.some((f) => was.get(f.id) !== f.upd) };
}
