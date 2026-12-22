import { EXTRAS, type Cabin, type Extra, type Interior, type Roof, type WindowStyle, type Wood } from './cabin';

/** All amounts are integer US cents. Never use floats for money. */
export const PRICE_LIST = {
  version: '2026-12',
  currency: 'usd',
  deposit: 500_00,
  base: { 2: 38_500_00, 3: 52_900_00, 4: 66_800_00 } satisfies Record<Cabin['modules'], number>,
  /** Per module. */
  wood: { larch: 0, thermo: 650_00, silver: 480_00, charred: 1_150_00 } satisfies Record<Wood, number>,
  windows: { casement: 0, ribbon: 900_00, glazed: 1_900_00 } satisfies Record<WindowStyle, number>,
  roof: { gable: 0, shed: 300_00, green: 1_400_00 } satisfies Record<Roof, number>,
  interior: { birch: 0, clay: 700_00, walnut: 1_600_00 } satisfies Record<Interior, number>,
  extras: {
    deck: { perModule: 620_00, flat: 0 },
    stove: { perModule: 0, flat: 3_400_00 },
    solar: { perModule: 1_450_00, flat: 0 },
  } satisfies Record<Extra, { perModule: number; flat: number }>,
} as const;

export type LineKey = 'base' | 'wood' | 'windows' | 'roof' | 'interior' | Extra;

export interface QuoteLine {
  key: LineKey;
  option: string;
  amount: number;
}

export interface Quote {
  version: string;
  currency: 'usd';
  lines: QuoteLine[];
  total: number;
  deposit: number;
  balance: number;
}

export function extraPrice(extra: Extra, modules: Cabin['modules']): number {
  const { perModule, flat } = PRICE_LIST.extras[extra];
  return perModule * modules + flat;
}

export function quoteFor(cabin: Cabin): Quote {
  const m = cabin.modules;
  const lines: QuoteLine[] = [
    { key: 'base', option: String(m), amount: PRICE_LIST.base[m] },
    { key: 'wood', option: cabin.wood, amount: PRICE_LIST.wood[cabin.wood] * m },
    { key: 'windows', option: cabin.windows, amount: PRICE_LIST.windows[cabin.windows] * m },
    { key: 'roof', option: cabin.roof, amount: PRICE_LIST.roof[cabin.roof] * m },
    { key: 'interior', option: cabin.interior, amount: PRICE_LIST.interior[cabin.interior] * m },
  ];
  for (const extra of EXTRAS) {
    if (cabin[extra]) lines.push({ key: extra, option: extra, amount: extraPrice(extra, m) });
  }
  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  return {
    version: PRICE_LIST.version,
    currency: PRICE_LIST.currency,
    lines,
    total,
    deposit: PRICE_LIST.deposit,
    balance: total - PRICE_LIST.deposit,
  };
}

/** What the total would change by if one choice were different. */
export function priceDifference(cabin: Cabin, change: Partial<Cabin>): number {
  return quoteFor({ ...cabin, ...change }).total - quoteFor(cabin).total;
}
