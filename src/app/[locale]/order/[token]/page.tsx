import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { retryPayment } from '@/app/actions';
import { CabinView } from '@/components/cabin-view';
import styles from '@/components/notice.module.css';
import { Refresh } from '@/components/refresh';
import { isPaid, orderNumber } from '@/domain/orders';
import { dictionary, fill, formatMoney, isLocale } from '@/i18n';
import { findOrderByToken } from '@/server/orders';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false }, referrer: 'no-referrer' };

export default async function OrderPage({ params }: PageProps<'/[locale]/order/[token]'>) {
  const { locale, token } = await params;
  if (!isLocale(locale)) notFound();
  const found = await findOrderByToken(token);
  if (!found) notFound();
  const { order, design } = found;
  const t = dictionary(locale);
  const paid = isPaid(order.status);
  const waiting = order.status === 'awaiting_deposit';
  const values = { number: orderNumber(order.number), deposit: formatMoney(order.deposit, locale) };
  const [title, text] = paid ? [t.order.paidTitle, t.order.paidText] : waiting ? [t.order.waitTitle, t.order.waitText] : [t.order.cancelledTitle, t.order.cancelledText];
  return (
    <main className={styles.page}>
      <div className={styles.scene}>
        <a className={styles.home} href={`/${locale}`}>Ocote</a>
        <CabinView cabin={design.cabin} time={paid ? 1 : 0.6} spin label={t.closing.alt} />
      </div>
      <div className={styles.words}>
        <h1>{title}</h1>
        <p>{fill(text, values)}</p>
        <dl className={styles.facts}>
          <div><dt>{t.order.status}</dt><dd>{t.status[order.status]}</dd></div>
          <div><dt>{t.order.total}</dt><dd>{formatMoney(order.total, locale)}</dd></div>
          <div><dt>{t.order.paid}</dt><dd>{values.deposit}</dd></div>
          <div><dt>{t.order.balance}</dt><dd>{formatMoney(order.total - order.deposit, locale)}</dd></div>
        </dl>
        <div className={styles.actions}>
          {waiting ? (
            <form action={retryPayment}>
              <input type="hidden" name="token" value={token} />
              <input type="hidden" name="locale" value={locale} />
              <button className="button">{t.order.retry}</button>
            </form>
          ) : (
            <a className="button" href={`/api/designs/${design.slug}/quote?locale=${locale}`}>{t.order.pdf}</a>
          )}
          <a href={`/${locale}/d/${design.slug}`}>{t.order.open}</a>
        </div>
        {waiting && <Refresh seconds={4} />}
      </div>
    </main>
  );
}
