// Ajustes generales (se guardan en el equipo)
const D = { theme: 'dark', penOnly: false, autoPalm: true, curve: 1, mouseSpeed: false, twoFingerRotate: true, shapeHold: 450, twoTapUndo: true, lefty: false, autoUpdate: true, layout: '', pro: false, v2: false, v3: false };
export const S = Object.assign({}, D, (() => { try { return JSON.parse(localStorage.getItem('protop-settings') || '{}'); } catch (e) { return {}; } })());
Object.defineProperty(S, 'save', { value: () => { try { const o = {}; for (const k of Object.keys(D)) o[k] = S[k]; localStorage.setItem('protop-settings', JSON.stringify(o)); } catch (e) {} } });
// 1.1: girar con dos dedos y palma automática quedan activados para todos
if (!S.v2) { S.twoFingerRotate = true; S.autoPalm = true; S.v2 = true; S.save(); }
// 2.0: una sola pantalla para tablet y computadora; todos empiezan con lo esencial y el botón Pro muestra lo demás
if (!S.v3) { S.pro = false; S.layout = ''; S.v3 = true; S.save(); }
export function applyTheme() { document.documentElement.dataset.theme = S.theme; }
export function applyLayout() { const c = document.body.classList; c.toggle('pro', !!S.pro); c.toggle('lefty', !!S.lefty); }
