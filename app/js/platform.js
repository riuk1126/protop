// Puente con el equipo: computadora (Electron), tablet (Android) o navegador
import { VERSION } from './version.js';

export const desktop = window.protopNative || null;
const Cap = window.Capacitor;
export const android = !!(Cap && Cap.getPlatform && Cap.getPlatform() === 'android');
const Native = android ? Cap.Plugins.ProtopNative : null;
export const where = desktop ? 'desktop' : android ? 'android' : 'web';
export const REMOTE = 'https://riuk1126.github.io/protop/';

export async function shellVersion() {
  try {
    if (desktop) return await desktop.version();
    if (Native) return (await Native.info()).version || VERSION;
  } catch (e) {}
  return VERSION;
}

function b64(buf) {
  let s = ''; const a = new Uint8Array(buf);
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
  return btoa(s);
}

// Guarda un archivo generado. Devuelve un texto con dónde quedó, o null si se canceló.
export async function saveFile(name, blob) {
  if (desktop) {
    const buf = await blob.arrayBuffer();
    return await desktop.saveFile(name, buf);
  }
  if (Native) {
    const buf = await blob.arrayBuffer(); const CH = 3 * 1024 * 1024;
    const { id } = await Native.saveStart({ name });
    for (let i = 0; i < buf.byteLength; i += CH) await Native.saveChunk({ id, data: b64(buf.slice(i, i + CH)) });
    const r = await Native.saveEnd({ id, name, mime: mimeOf(name) });
    return r.where || 'Descargas/Protop';
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'Descargas';
}
function mimeOf(n) {
  const e = n.split('.').pop().toLowerCase();
  return { mp4: 'video/mp4', webm: 'video/webm', gif: 'image/gif', png: 'image/png', zip: 'application/zip', protop: 'application/zip' }[e] || 'application/octet-stream';
}

/* ---------- actualizaciones: un solo paquete para la PC y la tablet ---------- */
const cmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; };

export async function checkUpdate() {
  const r = await fetch(REMOTE + 'version.json?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('sin respuesta');
  const v = await r.json();
  const shell = await shellVersion();
  if (cmp(v.version, VERSION) <= 0) return { state: 'latest', remote: v };
  const needShell = v.minShell && cmp(v.minShell, shell) > 0;
  return { state: needShell ? 'installer' : 'bundle', remote: v };
}

// Descarga y aplica la versión nueva. onProgress(0..100)
export async function applyUpdate(info, onProgress = () => {}) {
  const v = info.remote;
  if (info.state === 'installer') {
    if (Native) {
      const h = await Native.addListener('updProgress', (e) => onProgress(e.p));
      const r = await Native.installUpdate({ url: v.apk || 'https://github.com/riuk1126/protop/releases/latest/download/Protop.apk' });
      h.remove?.(); return r.status;
    }
    if (desktop) { desktop.openExternal('https://github.com/riuk1126/protop/releases/latest'); return 'external'; }
    location.reload(); return 'reload';
  }
  const url = REMOTE + v.bundle;
  if (desktop) {
    const off = desktop.onBundleProgress?.((p) => onProgress(p));
    await desktop.downloadBundle(url, v.version);
    off?.();
    desktop.restart(); return 'restart';
  }
  if (Native) {
    const h = await Native.addListener('updProgress', (e) => onProgress(e.p));
    const r = await Native.downloadBundle({ url, version: v.version });
    h.remove?.();
    // cambia a la versión nueva; se deja fija solo cuando arranca bien (appReady)
    await Cap.Plugins.WebView.setServerBasePath({ path: r.path });
    return 'restart';
  }
  location.reload(); return 'reload';
}

// La versión nueva arrancó bien: ya no hay que volver a la anterior
export function appReady() {
  try { desktop?.appReady?.(); } catch (e) {}
  try { if (Native) Cap.Plugins.WebView.persistServerBasePath().catch(() => {}); } catch (e) {}
}

export function openExternal(url) {
  if (desktop) return desktop.openExternal(url);
  window.open(url, '_blank');
}
