/**
 * FESTIVE VISION – minimal brand palette and the brass diya artwork.
 * One warm accent (gold) on near-black and ivory; nothing else.
 */

export const C = {
  black: '#0E0C0A',
  ink: '#1A1714',
  ivory: '#F5EFE4',
  gold: '#C9A45C',
  goldLight: '#E6C887',
  brass: '#A97E3A',
  flame: '#F2B54A',
  white: '#FFFFFF',
};

export function flame(cx, cy, s = 1) {
  return `<g class="flame" style="transform-origin:${cx}px ${cy}px">
    <path d="M${cx} ${cy - 62 * s} C${cx + 19 * s} ${cy - 34 * s} ${cx + 22 * s} ${cy - 12 * s} ${cx} ${cy} C${cx - 22 * s} ${cy - 12 * s} ${cx - 19 * s} ${cy - 34 * s} ${cx} ${cy - 62 * s}Z" fill="${C.flame}"/>
    <path d="M${cx} ${cy - 34 * s} C${cx + 8 * s} ${cy - 20 * s} ${cx + 8 * s} ${cy - 10 * s} ${cx} ${cy - 5 * s} C${cx - 8 * s} ${cy - 10 * s} ${cx - 8 * s} ${cy - 20 * s} ${cx} ${cy - 34 * s}Z" fill="${C.ivory}"/>
  </g>`;
}

// Clean brass diya, 180 x 165 viewBox
const DIYA_ART = () => `
  ${flame(100, 104)}
  <path d="M80 152 H120 L114 170 H86 Z" fill="${C.brass}"/>
  <path d="M24 110 C34 166 164 168 180 106 C150 120 56 122 24 110 Z" fill="${C.gold}"/>
  <path d="M42 134 C74 146 130 146 162 132" fill="none" stroke="${C.brass}" stroke-width="3"/>
  <ellipse cx="102" cy="110" rx="78" ry="12" fill="${C.goldLight}"/>
  <ellipse cx="102" cy="110" rx="56" ry="6" fill="${C.brass}"/>`;

const wrap = (inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 20 180 165" aria-hidden="true">${inner}</svg>`;

/** Inline SVG for the live diya buttons (flame shown/hidden with CSS). */
export const ledgeDiyaSVG = () => wrap(DIYA_ART());

/** Data URL for drawing a diya into the poster canvas. */
export function ledgeDiyaURL(lit) {
  const svg = wrap(DIYA_ART());
  const s = lit ? svg : svg.replace(/<g class="flame"[\s\S]*?<\/g>/, '');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`;
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
