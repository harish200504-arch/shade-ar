// Catalogue of the four sunglasses styles. The 3D models themselves are built
// procedurally in src/ar/glassesFactory.js from the `id`.
const base = import.meta.env.BASE_URL;

export const GLASSES = [
  {
    id: 'classic',
    name: 'Classic',
    tagline: 'Black rectangular acetate',
    finish: 'Matte-gloss black · Smoke lens',
    thumb: `${base}images/classic.svg`,
  },
  {
    id: 'aviator',
    name: 'Aviator',
    tagline: 'Gold metal teardrop',
    finish: '24k gold tone · G-15 lens',
    thumb: `${base}images/aviator.svg`,
  },
  {
    id: 'round',
    name: 'Round',
    tagline: 'Vintage circular metal',
    finish: 'Gunmetal · Amber-brown lens',
    thumb: `${base}images/round.svg`,
  },
  {
    id: 'cateye',
    name: 'Cat-Eye',
    tagline: 'Upswept statement frame',
    finish: 'Black cherry · Gradient lens',
    thumb: `${base}images/cateye.svg`,
  },
];

export const DEFAULT_STYLE = 'classic';
