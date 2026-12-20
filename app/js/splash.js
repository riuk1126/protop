import { logoSVG } from './logo.js';

const STEPS = ['Preparando el papel…', 'Afilando los lápices…', 'Cargando pinceles…', 'Encendiendo la mesa de luz…', 'Listo para animar'];

// Arma la pantalla de carga (la misma en computadora y tablet)
export function mountSplash(host, version) {
  const name = 'Protop'.split('').map((c, i) => `<span class="${c === 'o' ? 'o' : ''}" style="animation-delay:${1.15 + i * 0.07}s">${c}</span>`).join('');
  host.innerHTML = `<div class="sp-card">
      <div class="sp-logo">${logoSVG()}</div>
      <div class="sp-txt">
        <div class="sp-name">${name}</div>
        <div class="sp-sub">Estudio de animación cuadro a cuadro</div>
        <div class="sp-bar"><i></i></div>
        <div class="sp-meta"><b class="sp-step">${STEPS[0]}</b><span>v${version}</span></div>
      </div>
    </div>`;
  const step = host.querySelector('.sp-step');
  let i = 0;
  const t = setInterval(() => { i = Math.min(i + 1, STEPS.length - 1); step.textContent = STEPS[i]; if (i === STEPS.length - 1) clearInterval(t); }, 620);
  return { setStep: (s) => { clearInterval(t); step.textContent = s; } };
}
