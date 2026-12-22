import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { paySimulated } from '@/app/actions';
import { CabinView } from '@/components/cabin-view';
import styles from '@/components/notice.module.css';
import { orderNumber } from '@/domain/orders';
import { dictionary, fill, formatMoney, isLocale } from '@/i18n';
import { findOrderByToken } from '@/server/orders';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false }, referrer: 'no-referrer' };

export default async function SimulatedPaymentPage({ params }: PageProps<'/[locale]/pay/[token]'>) {
  const { locale, token } = await params;
  if (!isLocale(locale)) notFound();
  const found = await findOrderByToken(token);
  if (!found || found.order.provider !== 'simulated') notFound();
  const { order, design } = found;
  if (order.status !== 'awaiting_deposit') redirect(`/${locale}/order/${token}`);
  const t = dictionary(locale).pay;
  const amount = formatMoney(order.deposit, locale);
  return (
    <main className={styles.page}>
      <div className={styles.scene}>
        <a className={styles.home} href={`/${locale}`}>Ocote</a>
        <CabinView cabin={design.cabin} time={0.6} spin label={dictionary(locale).designer.stage} />
      </div>
      <div className={styles.words}>
        <h1>{t.title}</h1>
        <p>{t.text}</p>
        <dl className={styles.facts}>
          <div><dt>{fill(t.amount, { number: orderNumber(order.number) })}</dt><dd>{amount}</dd></div>
        </dl>
        <div className={styles.actions}>
          <form action={paySimulated}>
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="locale" value={locale} />
            <button className="button">{fill(t.action, { price: amount })}</button>
          </form>
          <a href={`/${locale}/d/${design.slug}`}>{t.cancel}</a>
        </div>
      </div>
    </main>
  );
}
