/** Every choice a visitor can make. The arrays drive the UI, the validation and the prices. */
export const MODULES = [2, 3, 4] as const;
export const WOODS = ['larch', 'thermo', 'silver', 'charred'] as const;
export const WINDOWS = ['casement', 'ribbon', 'glazed'] as const;
export const ROOFS = ['gable', 'shed', 'green'] as const;
export const INTERIORS = ['birch', 'clay', 'walnut'] as const;
export const EXTRAS = ['deck', 'stove', 'solar'] as const;

export interface Cabin {
  modules: (typeof MODULES)[number];
  wood: (typeof WOODS)[number];
  windows: (typeof WINDOWS)[number];
  roof: (typeof ROOFS)[number];
  interior: (typeof INTERIORS)[number];
  deck: boolean;
  stove: boolean;
  solar: boolean;
}
export type Wood = Cabin['wood'];
export type WindowStyle = Cabin['windows'];
export type Roof = Cabin['roof'];
export type Interior = Cabin['interior'];
export type Extra = (typeof EXTRAS)[number];

export const DEFAULT_CABIN: Cabin = {
  modules: 3,
  wood: 'larch',
  windows: 'glazed',
  roof: 'gable',
  interior: 'birch',
  deck: true,
  stove: true,
  solar: false,
};

const EXTRA_CODES: Record<Extra, string> = { deck: 'd', stove: 's', solar: 'p' };

/** A readable, stable code for URLs: `3-larch-glazed-gable-birch-ds`. */
export function encodeCabin(cabin: Cabin): string {
  const extras = EXTRAS.filter((extra) => cabin[extra])
    .map((extra) => EXTRA_CODES[extra])
    .join('');
  return [cabin.modules, cabin.wood, cabin.windows, cabin.roof, cabin.interior, extras || '0'].join('-');
}

/** Returns null for anything that is not exactly a valid code. */
export function decodeCabin(code: string | null | undefined): Cabin | null {
  if (!code || code.length > 64) return null;
  const parts = code.split('-');
  if (parts.length !== 6) return null;
  const [modules, wood, windows, roof, interior, extras] = parts;
  if (!/^(0|d?s?p?)$/.test(extras) || extras === '') return null;
  const cabin = {
    modules: MODULES.find((value) => String(value) === modules),
    wood: WOODS.find((value) => value === wood),
    windows: WINDOWS.find((value) => value === windows),
    roof: ROOFS.find((value) => value === roof),
    interior: INTERIORS.find((value) => value === interior),
    deck: extras.includes('d'),
    stove: extras.includes('s'),
    solar: extras.includes('p'),
  };
  return Object.values(cabin).includes(undefined) ? null : (cabin as Cabin);
}
