// Ajustes generales (se guardan en el equipo)
const D = { theme: 'dark', penOnly: false, autoPalm: true, curve: 1, mouseSpeed: false, twoFingerRotate: true, shapeHold: 450, twoTapUndo: true, lefty: false, autoUpdate: true, layout: '', pro: false, v2: false };
export const S = Object.assign({}, D, (() => { try { return JSON.parse(localStorage.getItem('protop-settings') || '{}'); } catch (e) { return {}; } })());
Object.defineProperty(S, 'save', { value: () => { try { const o = {}; for (const k of Object.keys(D)) o[k] = S[k]; localStorage.setItem('protop-settings', JSON.stringify(o)); } catch (e) {} } });
// 1.1: girar con dos dedos y palma automática quedan activados para todos
if (!S.v2) { S.twoFingerRotate = true; S.autoPalm = true; S.v2 = true; S.save(); }
// Modo tablet (lienzo grande) en Android y pantallas táctiles chicas; Modo estudio en la computadora
if (!S.layout) S.layout = (window.Capacitor || (matchMedia('(pointer: coarse)').matches && !window.protopNative)) ? 'tablet' : 'studio';
export function applyTheme() { document.documentElement.dataset.theme = S.theme; }
// en una tablet la parte de abajo siempre es compacta, en cualquier modo
export const isTablet = !!window.Capacitor || (matchMedia('(pointer: coarse)').matches && !window.protopNative);
export function applyLayout() { document.body.classList.toggle('compact', isTablet || S.layout === 'tablet'); document.body.classList.toggle('simple', S.layout === 'tablet'); document.body.classList.toggle('pro', S.layout === 'tablet' && !!S.pro); document.body.classList.toggle('lefty', !!S.lefty); }
