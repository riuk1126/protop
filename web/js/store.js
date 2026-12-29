// Guardado en el equipo (IndexedDB): proyectos de cada cuenta y sus dibujos
let db = null;

export function openStore() {
  return new Promise((res) => {
    try {
      const r = indexedDB.open('protop', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        const p = d.createObjectStore('projects', { keyPath: 'id' });
        p.createIndex('owner', 'owner');
        d.createObjectStore('blobs');
      };
      r.onsuccess = () => { db = r.result; res(true); };
      r.onerror = () => res(false);
    } catch (e) { res(false); }
  });
}
export const hasStore = () => !!db;

function run(store, mode, fn) {
  return new Promise((res, rej) => {
    if (!db) return res(null);
    let out;
    try {
      const t = db.transaction(store, mode);
      out = fn(t.objectStore(store));
      t.oncomplete = () => res(out && 'result' in out ? out.result : out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    } catch (e) { rej(e); }
  });
}
export const listProjects = (owner) => run('projects', 'readonly', (s) => s.index('owner').getAll(owner));
export const getProject = (id) => run('projects', 'readonly', (s) => s.get(id));
export const putProject = (p) => run('projects', 'readwrite', (s) => s.put(p));
export const delProject = (id) => run('projects', 'readwrite', (s) => s.delete(id));
export const getBlob = (k) => run('blobs', 'readonly', (s) => s.get(k));
export const putBlob = (k, v) => run('blobs', 'readwrite', (s) => s.put(v, k));
export const delBlob = (k) => run('blobs', 'readwrite', (s) => s.delete(k));
export async function delBlobsWithPrefix(prefix) {
  return run('blobs', 'readwrite', (s) => s.delete(IDBKeyRange.bound(prefix, prefix + '\uffff')));
}
export async function storageInfo() {
  try { const e = await navigator.storage?.estimate?.(); return e || null; } catch (e) { return null; }
}
export async function persist() { try { return await navigator.storage?.persist?.(); } catch (e) { return false; } }
