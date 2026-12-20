// Ajustes generales (se guardan en el equipo)
const D = { theme: 'dark', penOnly: false, curve: 1, mouseSpeed: false, twoFingerRotate: false, shapeHold: 450, twoTapUndo: true, lefty: false, autoUpdate: true };
export const S = Object.assign({}, D, (() => { try { return JSON.parse(localStorage.getItem('protop-settings') || '{}'); } catch (e) { return {}; } })());
Object.defineProperty(S, 'save', { value: () => { try { const o = {}; for (const k of Object.keys(D)) o[k] = S[k]; localStorage.setItem('protop-settings', JSON.stringify(o)); } catch (e) {} } });
export function applyTheme() { document.documentElement.dataset.theme = S.theme; }
