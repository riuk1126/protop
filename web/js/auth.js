// Cuenta RAIKI: el mismo correo y contraseña de ArkiPro y Kivo (servidor de cuentas RAIKI).
// La clave de abajo es la "publishable key": es pública por diseño; la seguridad la ponen las reglas del servidor.
// Sin internet, Protop abre con la última sesión y también acepta la contraseña con la que ya entraste en este equipo.
const SB_URL = 'https://yaeqxcwvlsnzqcqldktu.supabase.co';
const SB_KEY = 'sb_publishable_vaojAI6KzIL0SYFPBtJcCA_p0Hgzziz';
const K_SES = 'protop-raiki-sesion', K_REC = 'protop-raiki-recientes', K_OFF = 'protop-raiki-offline', K_NAME = 'protop-nombres';
export const MIN_CLAVE = 8;

const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const get = (k, store = localStorage) => { try { return JSON.parse(store.getItem(k) || 'null'); } catch (e) { return null; } };
const set = (k, v, store = localStorage) => { try { v == null ? store.removeItem(k) : store.setItem(k, JSON.stringify(v)); } catch (e) {} };

export const normEmail = (e) => String(e || '').trim().toLowerCase();
export const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normEmail(e));

function errRed() { const e = new Error('Sin conexión a internet'); e.red = true; return e; }
async function call(path, { method = 'POST', body, token } = {}) {
  let r;
  try {
    r = await fetch(SB_URL + path, { method, headers: Object.assign({ apikey: SB_KEY, 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) { throw errRed(); }
  const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch (e) { d = t; }
  if (!r.ok) { const e = new Error((d && (d.msg || d.message || d.error_description || d.error)) || 'Error ' + r.status); e.status = r.status; e.code = d && (d.error_code || d.code); throw e; }
  return d;
}
export function explain(e) {
  if (e.red) return 'No hay conexión a internet. Revisa tu wifi o datos e intenta otra vez.';
  const m = (e.message || '').toLowerCase(), c = String(e.code || '');
  if (c === 'invalid_credentials' || m.includes('invalid login')) return 'Correo o contraseña incorrectos. Es la misma cuenta de ArkiPro: revisa mayúsculas y espacios.';
  if (c === 'same_password' || m.includes('different from the old')) return 'La nueva contraseña tiene que ser distinta a la actual.';
  if (c === 'weak_password' || m.includes('password should')) return `La contraseña es muy débil. Usa al menos ${MIN_CLAVE} caracteres, con letras y números.`;
  if (c === 'over_request_rate_limit' || e.status === 429) return 'Demasiados intentos seguidos. Espera un minuto y vuelve a intentar.';
  if (c === 'user_banned') return 'Esta cuenta está suspendida.';
  return e.message || 'Algo salió mal. Intenta otra vez.';
}

async function offlineHash(email, pass) {
  const salt = 'protop:' + email;
  if (crypto.subtle) {
    const k = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 120000, hash: 'SHA-256' }, k, 256));
  }
  return null;
}
function nameFor(email, user) {
  const local = get(K_NAME) || {};
  if (local[email]) return local[email];
  const md = user && (user.user_metadata || {});
  return (md && (md.nombre || md.name || md.full_name)) || email.split('@')[0];
}
function saveSession(d, remember) {
  const email = normEmail(d.user && d.user.email);
  const s = { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600), email, name: nameFor(email, d.user) };
  set(K_SES, s, remember === false ? sessionStorage : localStorage);
  if (remember === false) set(K_SES, null);
  const rec = (get(K_REC) || []).filter((r) => r.email !== email); rec.unshift({ email, name: s.name, last: Date.now() }); set(K_REC, rec.slice(0, 4));
  return s;
}
const readSession = () => get(K_SES, sessionStorage) || get(K_SES);

export const accounts = () => get(K_REC) || [];

// Entrar con la cuenta RAIKI
export async function login(email, pass, remember = true) {
  email = normEmail(email);
  try {
    const d = await call('/auth/v1/token?grant_type=password', { body: { email, password: pass } });
    const s = saveSession(d, remember);
    const h = await offlineHash(email, pass); if (h) { const o = get(K_OFF) || {}; o[email] = h; set(K_OFF, o); }
    return { email: s.email, name: s.name };
  } catch (e) {
    if (!e.red) throw e;
    // sin internet: vale si ya entraste antes en este equipo con esa contraseña
    const o = get(K_OFF) || {}; const h = await offlineHash(email, pass);
    if (h && o[email] === h) {
      const s = { access_token: null, refresh_token: (readSession() || {}).email === email ? readSession().refresh_token : null, expires_at: 0, email, name: nameFor(email), offline: true };
      set(K_SES, s, remember === false ? sessionStorage : localStorage);
      return { email, name: s.name };
    }
    throw e;
  }
}

// Token vigente (se renueva solo). null = hay que volver a entrar.
let renewing = null;
export async function token() {
  const s = readSession(); if (!s) return null;
  if (s.access_token && s.expires_at - 90 > Date.now() / 1000) return s.access_token;
  if (!s.refresh_token) return null;
  if (!renewing) renewing = (async () => {
    try { const d = await call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: s.refresh_token } }); return saveSession(d, !!get(K_SES)).access_token; }
    finally { setTimeout(() => (renewing = null), 0); }
  })();
  return renewing;
}

// Comprueba con el servidor que la cuenta sigue activa. 'ok' | 'offline' | 'closed'
export async function verify() {
  const s = readSession(); if (!s) return 'closed';
  try {
    const t = await token(); if (!t) return s.offline ? 'offline' : 'closed';
    await call('/auth/v1/user', { method: 'GET', token: t }); return 'ok';
  } catch (e) {
    if (e.red) return 'offline';
    if (e.status === 400 || e.status === 401 || e.status === 403) { logout(); return 'closed'; }
    return 'offline';
  }
}

// Avisa al panel RAIKI que esta cuenta usa Protop en este equipo (solo modelo y versión). Sin internet no pasa nada.
const K_DEV = 'protop-equipo';
function deviceInfo() {
  const ua = navigator.userAgent, m = ua.match(/Android [\d.]+;\s*([^;)]+)/), web = /Electron/.test(ua) ? '' : ' (navegador)';
  if (/Android/.test(ua)) return ['android', m && !/^(K|wv)$/.test(m[1].trim()) ? 'Android · ' + m[1].replace(/Build.*/, '').trim() : 'Android'];
  if (/iPad|iPhone/.test(ua)) return ['ios', 'iPad / iPhone'];
  const so = /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return so ? [so.toLowerCase(), so + web] : ['web', 'Navegador'];
}
export async function reportUse(version) {
  try {
    const t = await token(); if (!t) return;
    let d = get(K_DEV); if (!d) { d = 'protop-' + hex(crypto.getRandomValues(new Uint8Array(12))); set(K_DEV, d); }
    const [p, n] = deviceInfo();
    await call('/rest/v1/rpc/registrar_app', { body: { p_app: 'protop', p_device: d, p_plataforma: p, p_version: version, p_nombre: n }, token: t });
  } catch (e) {}
}

export async function changePassword(email, newPass) {
  if ((newPass || '').length < MIN_CLAVE) { const e = new Error('Password should be longer'); e.code = 'weak_password'; throw e; }
  const t = await token(); if (!t) throw new Error('Necesitas internet y volver a entrar para cambiar la contraseña');
  await call('/auth/v1/user', { method: 'PUT', body: { password: newPass }, token: t });
  const h = await offlineHash(normEmail(email), newPass); if (h) { const o = get(K_OFF) || {}; o[normEmail(email)] = h; set(K_OFF, o); }
}
export function rename(email, name) {
  const n = get(K_NAME) || {}; n[normEmail(email)] = name; set(K_NAME, n);
  const s = readSession(); if (s && s.email === normEmail(email)) { s.name = name; set(K_SES, s, get(K_SES, sessionStorage) ? sessionStorage : localStorage); }
}
export function current() { const s = readSession(); return s ? { email: s.email, name: s.name || s.email.split('@')[0] } : null; }
export async function logout() {
  const s = readSession();
  set(K_SES, null); set(K_SES, null, sessionStorage);
  if (s && s.access_token) { try { await call('/auth/v1/logout', { token: s.access_token }); } catch (e) {} }
}
