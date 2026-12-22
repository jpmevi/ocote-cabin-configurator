import type { Dictionary, Locale } from '@/i18n';
import styles from './site-header.module.css';

export function SiteHeader({ t, locale, tone }: { t: Dictionary['nav']; locale: Locale; tone: 'day' | 'night' }) {
  const other = locale === 'en' ? 'es' : 'en';
  return (
    <header className={styles.header} data-tone={tone}>
      <a className={styles.name} href={`/${locale}`}>Ocote</a>
      <nav aria-label={t.menu}>
        <a className={styles.wide} href="#woods">{t.woods}</a>
        <a className={styles.wide} href="#plans">{t.plans}</a>
        <a className={styles.wide} href="#price">{t.price}</a>
        <a href={`/${other}`} hrefLang={other} lang={other}>{t.language}</a>
      </nav>
    </header>
  );
}
