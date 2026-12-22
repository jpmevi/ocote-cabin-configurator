import type { Interior, Wood } from './cabin';

/** Flat colours for the option buttons. The scene uses its own values, tuned for its lighting. */
export const SWATCHES: { wood: Record<Wood, string>; interior: Record<Interior, string> } = {
  wood: { larch: '#bd8449', thermo: '#754a30', silver: '#a5a198', charred: '#2d2926' },
  interior: { birch: '#dcc196', clay: '#cf9b7c', walnut: '#70492f' },
};
