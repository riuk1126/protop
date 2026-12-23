// Inicio con Fenso ya filmado (media/fenso-h.mp4 y fenso-v.mp4): el equipo solo reproduce, así va fluido en cualquier tableta.
// Si el video no arranca, se dibuja en vivo con splash.js, que es de donde se filmó.
import { mountSplash } from './splash.js';
const KEY = 'protop-intro-fenso2', ALWAYS = 'protop-intro-completa', END = 12.55, CUT = 7.75, NAME = 9.1;
const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { v ? localStorage.setItem(k, '1') : localStorage.removeItem(k); } catch (e) {} };
export const introShort = () => !!get(KEY) && !get(ALWAYS);
export const introDone = () => put(KEY, true);
export const introAlways = (v) => (v === undefined ? !!get(ALWAYS) : put(ALWAYS, v));

export function mountIntro(host, version, { short = introShort(), began = 0, onstart } = {}) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return mountSplash(host, version, { short });
  let live = null, from = short ? CUT : 0, leaving = false, started = false, gone = false; const born = performance.now();
  let clock = began ? Date.now() - began : 0; // milisegundos que ya lleva la escena en la otra ventana
  const v = document.createElement('video'), hint = document.createElement('div'), ver = document.createElement('div'); v.className = 'sp-c sp-v'; hint.className = 'sp-hint'; hint.textContent = 'Toca para saltar'; ver.className = 'sp-ver'; ver.textContent = version || '';
  v.muted = v.defaultMuted = true; v.playsInline = true; v.preload = 'auto'; v.disablePictureInPicture = true; v.setAttribute('aria-label', 'Protop'); host.replaceChildren(v, hint, ver); host.style.background = short ? '#FFE9D0' : '#FBFAF6';
  const target = () => Math.min(END, from + (clock + (performance.now() - born)) / 1000);
  const fall = () => { if (live || leaving || gone) return; live = mountSplash(host, version, { short, began: Date.now() - (clock + performance.now() - born) }); };
  const guard = setTimeout(() => { if (!started) fall(); }, 2500);
  v.addEventListener('playing', () => { if (started || live) return; started = true; clearTimeout(guard); const at = v.currentTime; clock = (at - from) * 1000 - (performance.now() - born); onstart?.(Date.now() - (at - from) * 1000); });
  v.addEventListener('error', fall);
  // se baja entero antes de empezar para que nunca espere a la mitad
  fetch(new URL(innerWidth / innerHeight > 1.15 ? '../media/fenso-h.mp4' : '../media/fenso-v.mp4', import.meta.url)).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => { if (live || gone) return; v.src = URL.createObjectURL(b.type ? b : new Blob([b], { type: 'video/mp4' })); v.currentTime = began ? target() : from; return v.play(); }).catch(fall);
  const tick = setInterval(() => { const t = v.currentTime; hint.classList.toggle('on', !short && started && t > 1.6 && t < 8 && !leaving); ver.classList.toggle('on', t > NAME); }, 120);
  const wake = () => { if (!document.hidden && started && !leaving && !v.ended) { if (Math.abs(v.currentTime - target()) > 0.15) v.currentTime = target(); v.play().catch(() => {}); } }; document.addEventListener('visibilitychange', wake);
  const end = () => { gone = true; clearInterval(tick); clearTimeout(guard); document.removeEventListener('visibilitychange', wake); URL.revokeObjectURL(v.src); };
  return {
    total: END - from, isShort: () => short,
    over: () => (live ? live.over() : v.ended || v.currentTime >= END - 0.06 || performance.now() - born > (END - from) * 1000 + 5000),
    sync(o) { if (live) return live.sync(o); short = !!o.short; from = short ? CUT : 0; clock = Date.now() - o.began - (performance.now() - born); if (started && Math.abs(v.currentTime - target()) > 0.12) v.currentTime = target(); if (o.skip) this.skip(); },
    skip() { if (live) return live.skip(); v.currentTime = END - 0.03; v.pause(); clock = (END - from) * 1000 - (performance.now() - born); },
    out() {
      if (live) { end(); return live.out(); } if (leaving) return; leaving = true; host.style.pointerEvents = 'none'; hint.classList.remove('on'); const t0 = performance.now(), R = Math.hypot(innerWidth, innerHeight) * 0.55;
      const step = (now) => { const k = Math.min(1, (now - t0) / 620), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, r = R * e; host.style.webkitMaskImage = host.style.maskImage = `radial-gradient(circle at center,transparent ${r}px,#000 ${r + 1.5}px)`; if (k < 1) requestAnimationFrame(step); else { end(); host.remove(); } }; requestAnimationFrame(step);
    },
  };
}
