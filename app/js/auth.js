// Cuentas locales: cada equipo guarda sus propias cuentas (no se conecta a internet)
const KEY = 'protop-accounts', SES = 'protop-session';
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } }
function save(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {} }

async function hash(pass, salt) {
  if (crypto.subtle) {
    const k = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 120000, hash: 'SHA-256' }, k, 256));
  }
  let h = 2166136261; const s = salt + ':' + pass; // equipo sin cifrado nativo
  for (let r = 0; r < 5000; r++) for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i) + r; h = Math.imul(h, 16777619) >>> 0; }
  return 'f' + h.toString(16);
}

export const normEmail = (e) => String(e || '').trim().toLowerCase();
export const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normEmail(e));
export const accountExists = (email) => !!load()[normEmail(email)];
export const accounts = () => Object.entries(load()).map(([email, a]) => ({ email, name: a.name, last: a.last || 0 })).sort((a, b) => b.last - a.last);

export async function createAccount(email, name, pass) {
  email = normEmail(email); const all = load();
  if (all[email]) throw new Error('Ese correo ya tiene cuenta en este equipo');
  const salt = crypto.getRandomValues ? hex(crypto.getRandomValues(new Uint8Array(16))) : String(Math.random());
  all[email] = { name: name || email.split('@')[0], salt, hash: await hash(pass, salt), created: Date.now(), last: Date.now() };
  save(all); return startSession(email, true);
}
export async function login(email, pass, remember) {
  email = normEmail(email); const all = load(); const a = all[email];
  if (!a) throw new Error('No hay una cuenta con ese correo en este equipo');
  if ((await hash(pass, a.salt)) !== a.hash) throw new Error('La contraseña no coincide');
  a.last = Date.now(); save(all); return startSession(email, remember);
}
export async function changePassword(email, oldPass, newPass) {
  email = normEmail(email); const all = load(); const a = all[email];
  if (!a || (await hash(oldPass, a.salt)) !== a.hash) throw new Error('La contraseña actual no coincide');
  a.hash = await hash(newPass, a.salt); save(all);
}
// Sin servidor no hay correo de recuperación: se pone una contraseña nueva y los proyectos se mantienen
export async function resetPassword(email, newPass) {
  email = normEmail(email); const all = load(); const a = all[email];
  if (!a) throw new Error('No hay una cuenta con ese correo en este equipo');
  a.hash = await hash(newPass, a.salt); save(all);
}
export function rename(email, name) { const all = load(); if (all[normEmail(email)]) { all[normEmail(email)].name = name; save(all); } }

function startSession(email, remember) {
  const s = { email, at: Date.now() };
  try { (remember ? localStorage : sessionStorage).setItem(SES, JSON.stringify(s)); } catch (e) {}
  return current();
}
export function current() {
  let s = null;
  try { s = JSON.parse(sessionStorage.getItem(SES) || localStorage.getItem(SES) || 'null'); } catch (e) {}
  if (!s) return null; const a = load()[s.email]; if (!a) return null;
  return { email: s.email, name: a.name };
}
export function logout() { try { localStorage.removeItem(SES); sessionStorage.removeItem(SES); } catch (e) {} }
