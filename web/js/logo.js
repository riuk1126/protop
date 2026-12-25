// Logo de Protop: cuadro y estrella en blanco sobre violeta, en partes para poder animarlo.
export const TILE = 'M318.24 2769.3l2132.82 0c175.03,0 318.24,-143.21 318.24,-318.24l0 -2132.82c0,-175.03 -143.21,-318.24 -318.24,-318.24l-2132.82 0c-175.03,0 -318.24,143.21 -318.24,318.24l0 2132.82c0,175.03 143.21,318.24 318.24,318.24z';
export const SQ = 'M1001.92 732.73l745.15 0c151.25,0 275,123.75 275,275l0 212.11c-66.63,77.91 -159.56,124.4 -256.91,135.25 -79.61,-80.28 -128.97,-190.59 -128.97,-311.88l-97.58 0c0,243.95 -199.59,443.54 -443.54,443.54l0 97.58c214.78,0 395.14,154.72 435.21,358.21 -8.98,19.88 -19.72,39.25 -32.31,57.89l-18.53 27.44 -477.52 0c-151.25,0 -275,-123.75 -275,-275l0 -745.15c0,-151.25 123.75,-275 275,-275z';
export const STAR = 'M2089.69 1211.87l80.87 54.61c-136.53,202.16 -82.83,479.28 119.33,615.81l-54.61 80.87c-202.16,-136.53 -479.28,-82.83 -615.81,119.33l-80.87 -54.61c136.53,-202.16 82.83,-479.27 -119.33,-615.81l54.61 -80.87c202.16,136.53 479.28,82.83 615.81,-119.33z';
export const COLORS = { violet: '#7545F9', white: '#FEFEFE' };

// tile = con el fondo violeta; sin tile = solo el símbolo, recortado
export function logoSVG({ tile = true, cls = '', mono = '' } = {}) {
  const f = mono || COLORS.white;
  return `<svg class="plogo ${cls}" viewBox="${tile ? '0 0 2769.3 2769.3' : '700 600 1616 1616'}" aria-label="Protop" role="img">
    ${tile ? `<path class="pl-bg" fill="${COLORS.violet}" d="${TILE}"/>` : ''}<path class="pl-sq" fill="${f}" d="${SQ}"/><path class="pl-star" fill="${f}" d="${STAR}"/></svg>`;
}
