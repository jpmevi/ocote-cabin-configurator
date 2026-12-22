'use client';

import { useParams } from 'next/navigation';
import styles from '@/components/notice.module.css';
import { dictionary, isLocale } from '@/i18n';

export default function NotFound() {
  const { locale: wanted } = useParams<{ locale: string }>();
  const locale = isLocale(wanted) ? wanted : 'en';
  const t = dictionary(locale).notFound;
  return (
    <main className={styles.alone}>
      <div className={styles.words}>
        <h1>{t.title}</h1>
        <p>{t.text}</p>
        <a className="button" href={`/${locale}/design`}>{t.action}</a>
      </div>
    </main>
  );
}
