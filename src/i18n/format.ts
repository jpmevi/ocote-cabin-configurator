import type { Locale } from './index';

/** Replaces `{name}` placeholders. */
export const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));

const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** Spanish says US$ because $ alone can mean another currency. */
export function formatMoney(cents: number, locale: Locale) {
  const sign = cents < 0 ? '−' : '';
  return `${sign}${locale === 'es' ? 'US$' : '$'}${whole.format(Math.abs(cents) / 100)}`;
}

export const formatDate = (date: Date, locale: Locale) =>
  new Intl.DateTimeFormat(locale === 'es' ? 'es-GT' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
