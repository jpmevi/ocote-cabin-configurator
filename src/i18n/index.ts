import { en, type Dictionary } from './en';
import { es } from './es';

export const LOCALES = ['en', 'es'] as const;
export type Locale = (typeof LOCALES)[number];
export type { Dictionary };

export const isLocale = (value: string): value is Locale => (LOCALES as readonly string[]).includes(value);
export const dictionary = (locale: Locale): Dictionary => (locale === 'es' ? es : en);
export { fill, formatDate, formatMoney } from './format';
