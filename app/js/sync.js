// Nube de Protop: los proyectos de tu cuenta RAIKI se sincronizan entre la computadora y la tablet.
// Todo se guarda primero en el equipo (funciona sin internet) y se sube o baja cuando hay conexión.
// En el servidor: tabla protop_proyectos (una fila por proyecto) y carpeta privada protop/<correo>/<proyecto>/c/<dibujo>.png
import * as auth from './auth.js';
import * as store from './store.js';
import { mergeBrushes } from './brushlib.js';
import { mergeFolders } from './folders.js';

const SB_URL = 'https://yaeqxcwvlsnzqcqldktu.supabase.co';
const SB_KEY = 'sb_publishable_vaojAI6KzIL0SYFPBtJcCA_p0Hgzziz';
const BUCKET = 'protop', TABLE = 'protop_proyectos';
const K_TOMB = 'protop-borrados';

let running = false, again = false;
let state = { status: 'idle', detail: '' };
const listeners = new Set();
export const onState = (fn) => { listeners.add(fn); fn(state); return () => listeners.delete(fn); };
function setState(status, detail = '') { state = { status, detail, at: Date.now() }; listeners.forEach((f) => { try { f(state); } catch (e) {} }); }
export const getState = () => state;

// el editor avisa qué proyecto está abierto (ese no se reemplaza mientras lo usas)
let openId = null, openP = null;
export function setOpen(P) { openP = P || null; openId = P ? P.id : null; }

const tombs = () => { try { return JSON.parse(localStorage.getItem(K_TOMB) || '[]'); } catch (e) { return []; } };
const saveTombs = (t) => { try { localStorage.setItem(K_TOMB, JSON.stringify(t)); } catch (e) {} };
export function markDeleted(owner, id) { const t = tombs(); if (!t.some((x) => x.id === id)) t.push({ owner, id }); saveTombs(t); kick(); }

function device() {
  if (window.protopNative) return 'Computadora';
  const m = navigator.userAgent.match(/Android [\d.]+;\s*([^;)]+)/);
  return m ? 'Tablet · ' + m[1].replace(/Build.*/, '').trim() : 'Navegador';
}
const enc = (s) => s.split('/').map(encodeURIComponent).join('/');

async function req(path, { method = 'GET', body, headers = {}, type } = {}) {
  const t = await auth.token(); if (!t) { const e = new Error('sin sesión'); e.noSession = true; throw e; }
  let r;
  try {
    r = await fetch(SB_URL + path, { method, body: body === undefined ? undefined : (type === 'json' || !type ? JSON.stringify(body) : body),
      headers: Object.assign({ apikey: SB_KEY, Authorization: 'Bearer ' + t }, type === 'raw' ? {} : { 'Content-Type': 'application/json' }, headers) });
  } catch (e) { const x = new Error('sin internet'); x.offline = true; throw x; }
  if (!r.ok) { let m = ''; try { m = (await r.json()).message || ''; } catch (e) {} const x = new Error(m || 'Error ' + r.status); x.status = r.status; throw x; }
  return r;
}
const rows = async (q, opt) => (await req('/rest/v1/' + TABLE + q, opt)).json();
const upload = async (p, blob, type) => req('/storage/v1/object/' + BUCKET + '/' + enc(p), { method: 'POST', body: await blob.arrayBuffer(), type: 'raw', headers: { 'Content-Type': type, 'x-upsert': 'true' } });
const download = async (p) => (await req('/storage/v1/object/authenticated/' + BUCKET + '/' + enc(p), { type: 'raw' })).blob();
async function listFolder(prefix) {
  const r = await req('/storage/v1/object/list/' + BUCKET, { method: 'POST', body: { prefix, limit: 1000, offset: 0 } });
  return (await r.json()).map((o) => prefix + o.name);
}
const removeFiles = (paths) => paths.length ? req('/storage/v1/object/' + BUCKET, { method: 'DELETE', body: { prefixes: paths } }) : null;
const celPath = (owner, pid, cid) => `${owner}/${pid}/c/${cid}.png`;

// ---------- sincronizar todo ----------
let timer = 0;
export function kick(delay = 2500) { clearTimeout(timer); timer = setTimeout(() => syncAll(), delay); }

export async function syncAll() {
  const u = auth.current(); if (!u) return;
  if (!navigator.onLine) { setState('offline'); return; }
  if (running) { again = true; return; }
  running = true; let changed = false;
  setState('syncing', 'Revisando la nube…');
  try {
    const owner = u.email;
    // 1) borrados hechos en este equipo
    for (const t of tombs().filter((x) => x.owner === owner)) {
      await req(`/rest/v1/${TABLE}?dueno=eq.${encodeURIComponent(owner)}&proyecto_id=eq.${encodeURIComponent(t.id)}`, { method: 'PATCH', body: { borrado: true, meta: {}, mini: null, actualizado: new Date().toISOString() } });
      try { await removeFiles(await listFolder(`${owner}/${t.id}/c/`)); } catch (e) {}
      saveTombs(tombs().filter((x) => x.id !== t.id));
    }
    // 2) comparar con lo de la nube
    const remote = await rows(`?select=proyecto_id,nombre,rev,borrado,actualizado&dueno=eq.${encodeURIComponent(owner)}`);
    const locals = (await store.listProjects(owner)) || [];
    const byId = new Map(locals.map((p) => [p.id, p]));
    const deletedHere = new Set(tombs().map((t) => t.id));
    for (const r of remote) {
      if (deletedHere.has(r.proyecto_id)) continue;
      const L = byId.get(r.proyecto_id);
      if (r.borrado) { if (L && L.id !== openId && !L.syncDirty) { await removeLocal(L.id); changed = true; } else if (L) L.rev = 0; continue; }
      if (!L) { setState('syncing', `Bajando «${r.nombre}»…`); await pull(owner, r.proyecto_id); changed = true; continue; }
      if (r.rev > (L.rev || 0)) {
        if (L.id === openId) continue; // se actualiza al cerrar el proyecto
        if (L.syncDirty) { // cambios en los dos equipos: se guardan los dos
          const { duplicate } = await import('./project.js');
          await duplicate(L.id, owner, ' (versión de ' + (window.protopNative ? 'la computadora' : window.Capacitor ? 'la tablet' : 'este equipo') + ')');
        }
        setState('syncing', `Actualizando «${r.nombre}»…`); await pull(owner, r.proyecto_id); changed = true;
      }
    }
    // 3) subir lo que cambió en este equipo
    const fresh = (await store.listProjects(owner)) || [];
    const remoteIds = new Map(remote.map((r) => [r.proyecto_id, r]));
    for (const L of fresh) {
      const R = remoteIds.get(L.id);
      if (!L.syncDirty && R && !R.borrado) continue;
      if (R && R.borrado && !L.syncDirty) continue;
      setState('syncing', `Subiendo «${L.name}»…`);
      await push(owner, L.id, R); changed = true;
    }
    await syncBrushes(owner);
    if (await syncFolders(owner)) changed = true;
    setState('ok', 'Todo sincronizado');
  } catch (e) {
    if (e.offline) setState('offline'); else if (e.noSession) setState('nosession'); else { console.error(e); setState('error', e.message); }
  } finally {
    running = false;
    if (changed) window.dispatchEvent(new CustomEvent('protop:synced'));
    if (again) { again = false; kick(1000); }
  }
}

// pinceles propios: un solo archivo por cuenta; de cada pincel gana el cambio más reciente
async function syncBrushes(owner) {
  const file = owner + '/_pinceles/pinceles.json'; let remote = [];
  try { remote = JSON.parse(await (await download(file)).text()); } catch (e) { if (![400, 404].includes(e.status)) throw e; }
  const r = mergeBrushes(remote);
  if (r.upload && r.list.length) await upload(file, new Blob([JSON.stringify(r.list)]), 'application/json');
}

// carpetas del inicio: un archivo por cuenta
async function syncFolders(owner) {
  const file = owner + '/_carpetas/carpetas.json'; let remote = [];
  try { remote = JSON.parse(await (await download(file)).text()); } catch (e) { if (![400, 404].includes(e.status)) throw e; }
  const r = mergeFolders(owner, remote);
  if (r.upload && r.list.length) await upload(file, new Blob([JSON.stringify(r.list)]), 'application/json');
  return r.changed;
}

async function removeLocal(id) {
  await store.delBlobsWithPrefix(id + ':'); await store.delProject(id);
}

// baja un proyecto de la nube (solo los dibujos que cambiaron)
async function pull(owner, id) {
  const [row] = await rows(`?select=*&dueno=eq.${encodeURIComponent(owner)}&proyecto_id=eq.${encodeURIComponent(id)}`);
  if (!row || row.borrado) return;
  const m = row.meta || {}; const local = await store.getProject(id);
  const localV = new Map(); (local?.layers || []).forEach((L) => L.cels.forEach((c) => localV.set(c.id, c.v)));
  const keep = new Set();
  for (const L of m.layers || []) for (const c of L.cels) {
    keep.add(c.id);
    if (localV.get(c.id) !== c.v || !(await store.getBlob(id + ':' + c.id))) {
      try { await store.putBlob(id + ':' + c.id, await download(celPath(owner, id, c.id))); } catch (e) { if (e.offline) throw e; }
    }
    c.uv = c.v;
  }
  for (const cid of localV.keys()) if (!keep.has(cid)) await store.delBlob(id + ':' + cid);
  await store.putProject({ ...m, id, owner, name: row.nombre || m.name, rev: row.rev, syncDirty: false, thumb: row.mini || local?.thumb || '', updated: Date.parse(row.actualizado) || Date.now() });
}

// sube un proyecto (los dibujos nuevos o cambiados y la ficha)
async function push(owner, id, R) {
  const rec = await store.getProject(id); if (!rec) return;
  const stamp = rec.updated; let bytes = 0; const uploaded = new Map();
  for (const L of rec.layers) for (const c of L.cels) {
    if (c.uv === c.v && R && !R.borrado) continue;
    const blob = await store.getBlob(id + ':' + c.id); if (!blob) continue;
    await upload(celPath(owner, id, c.id), blob, 'image/png'); bytes += blob.size; uploaded.set(c.id, c.v);
  }
  const { thumb, owner: _o, syncDirty, rev, ...meta } = rec;
  meta.layers = rec.layers.map((L) => ({ ...L, cels: L.cels.map((c) => ({ id: c.id, hold: c.hold, label: c.label, same: c.same || undefined, v: c.v })) }));
  const body = { nombre: rec.name, meta, mini: (thumb || '').length < 200000 ? thumb : null, dispositivo: device(), actualizado: new Date(Math.max(Date.now(), rec.updated || 0)).toISOString(), borrado: false };
  let newRev;
  if (R) {
    const base = R.borrado ? R.rev : (rec.rev || 0);
    const out = await rows(`?dueno=eq.${encodeURIComponent(owner)}&proyecto_id=eq.${encodeURIComponent(id)}&rev=eq.${base}`, { method: 'PATCH', body: { ...body, rev: base + 1 }, headers: { Prefer: 'return=representation' } });
    if (!out.length) { again = true; return; } // alguien lo cambió en otro equipo: se resuelve en la próxima vuelta
    newRev = base + 1;
  } else {
    try { await req('/rest/v1/' + TABLE, { method: 'POST', body: { ...body, dueno: owner, proyecto_id: id, rev: 1, bytes }, headers: { Prefer: 'return=minimal' } }); newRev = 1; }
    catch (e) { if (e.status === 409) { again = true; return; } throw e; }
  }
  // borra en la nube los dibujos que ya no existen
  try { const ids = new Set(rec.layers.flatMap((L) => L.cels.map((c) => c.id))); const files = await listFolder(`${owner}/${id}/c/`); await removeFiles(files.filter((f) => !ids.has(f.split('/').pop().replace('.png', '')))); } catch (e) {}
  // guarda en el equipo que ya está al día (sin pisar cambios hechos mientras subía)
  const now = await store.getProject(id); if (!now) return;
  now.rev = newRev;
  now.layers.forEach((L) => L.cels.forEach((c) => { if (uploaded.get(c.id) === c.v || (!uploaded.has(c.id) && c.uv === c.v)) c.uv = c.v; }));
  if (now.updated === stamp) now.syncDirty = false;
  await store.putProject(now);
  if (openP && openP.id === id) { openP.rev = newRev; openP.layers.forEach((L) => L.cels.forEach((c) => { if (uploaded.get(c.id) === c.v) c.uv = c.v; })); if (now.updated === stamp) openP.syncDirty = false; }
}

// eventos: guardar, borrar, volver internet
addEventListener('protop:saved', () => kick(4000));
addEventListener('protop:brushes', () => kick(3000));
addEventListener('protop:folders', () => kick(1500));
addEventListener('protop:deleted', (e) => markDeleted(e.detail.owner, e.detail.id));
addEventListener('online', () => kick(1500));
addEventListener('offline', () => setState('offline'));
setInterval(() => { if (document.visibilityState === 'visible') syncAll(); }, 90 * 1000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') kick(1500); });
