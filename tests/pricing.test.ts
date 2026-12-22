import { describe, expect, it } from 'vitest';
import { DEFAULT_CABIN } from '@/domain/cabin';
import { canMove, nextStatuses, ORDER_STATUSES } from '@/domain/orders';
import { priceDifference, quoteFor } from '@/domain/pricing';
import { en } from '@/i18n/en';
import { es } from '@/i18n/es';
import { fill, formatMoney } from '@/i18n';

describe('quotes', () => {
  it('adds up the default cabin', () => {
    const quote = quoteFor(DEFAULT_CABIN);
    expect(quote.total).toBe(63_860_00);
    expect(quote.lines.reduce((n, l) => n + l.amount, 0)).toBe(quote.total);
    expect(quote.deposit + quote.balance).toBe(quote.total);
  });

  it('charges per module where it should', () => {
    expect(priceDifference(DEFAULT_CABIN, { wood: 'charred' })).toBe(3 * 1_150_00);
    expect(priceDifference({ ...DEFAULT_CABIN, modules: 4 }, { wood: 'charred' })).toBe(4 * 1_150_00);
    expect(priceDifference(DEFAULT_CABIN, { stove: false })).toBe(-3_400_00);
  });

  it('shows money without decimals and names the currency in Spanish', () => {
    expect(formatMoney(63_860_00, 'en')).toBe('$63,860');
    expect(formatMoney(-500_00, 'es')).toBe('−US$500');
  });
});

describe('order steps', () => {
  it('never lets the panel mark a deposit as paid', () => {
    for (const from of ORDER_STATUSES) expect(canMove(from, 'deposit_paid')).toBe(false);
  });
  it('treats delivered and cancelled as final', () => {
    expect(nextStatuses('delivered')).toEqual([]);
    expect(nextStatuses('cancelled')).toEqual([]);
  });
});

describe('translations', () => {
  const texts = (value: unknown, path = ''): [string, string][] =>
    typeof value === 'string' ? [[path, value]] : Object.entries(value as object).flatMap(([k, v]) => texts(v, `${path}.${k}`));
  it('use the same placeholders in both languages', () => {
    const spanish = new Map(texts(es));
    const holes = (s = '') => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
    for (const [path, text] of texts(en)) expect(holes(spanish.get(path)), path).toEqual(holes(text));
  });
  it('fill leaves unknown placeholders visible', () => expect(fill('{a} {b}', { a: 1 })).toBe('1 {b}'));
});
