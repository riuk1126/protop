// Logo de Protop: cuadro y pelota en verde sobre verde petróleo, en partes para poder animarlo.
const BG = 'M330.74 2158.63l1497.15 0c181.91,0 330.74,-148.83 330.74,-330.74l0 -1497.15c0,-181.91 -148.83,-330.74 -330.74,-330.74l-1497.15 0c-181.91,0 -330.74,148.83 -330.74,330.74l0 1497.15c0,181.91 148.83,330.74 330.74,330.74z';
export const SQ = 'M780.98 571.15l580.83 0c117.9,0 214.36,96.46 214.36,214.36l0 165.34c-51.94,60.73 -124.38,96.97 -200.26,105.43 -62.05,-62.58 -100.53,-148.56 -100.53,-243.11l-76.06 0c0,190.15 -155.58,345.73 -345.73,345.73l0 76.06c167.41,0 308.01,120.6 339.24,279.22 -7,15.5 -15.37,30.6 -25.18,45.13l-14.45 21.39 -372.22 0c-117.9,0 -214.36,-96.46 -214.36,-214.36l0 -580.83c0,-117.9 96.46,-214.36 214.36,-214.36z';
export const BALL = 'M1199.32 1580.7l63.03 42.57c157.58,106.42 373.59,64.57 480.01,-93.02l42.57 -63.03c106.42,-157.58 64.57,-373.59 -93.02,-480.01l-63.03 -42.57c-157.58,-106.42 -373.59,-64.57 -480.01,93.02l-42.57 63.03c-106.42,157.58 -64.57,373.59 93.02,480.01z';
export const COLORS = { deep: '#054948', neon: '#20FE83' };

// tile = con el fondo verde petróleo; sin tile = solo el símbolo, recortado
export function logoSVG({ tile = true, cls = '', mono = '' } = {}) {
  const f = mono || COLORS.neon;
  return `<svg class="plogo ${cls}" viewBox="${tile ? '0 0 2158.63 2158.63' : '546 467 1320 1320'}" aria-label="Protop" role="img">
    ${tile ? `<path class="pl-bg" fill="${COLORS.deep}" d="${BG}"/>` : ''}<g class="pl-sq"><path fill="${f}" d="${SQ}"/></g><g class="pl-ball"><path fill="${f}" d="${BALL}"/></g></svg>`;
}
