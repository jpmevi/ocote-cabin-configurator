import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { openDemo, signOut } from '@/app/actions';
import { MoveOrder } from '@/components/move-order';
import { SignIn } from '@/components/sign-in';
import { areaOf } from '@/domain/geometry';
import { ORDER_STATUSES, nextStatuses, orderNumber, type OrderStatus } from '@/domain/orders';
import { SWATCHES } from '@/domain/swatches';
import { dictionary, fill, formatDate, formatMoney, isLocale } from '@/i18n';
import { env } from '@/server/env';
import { PAGE_SIZE, listOrders } from '@/server/orders';
import { currentRole } from '@/server/session';
import notice from '@/components/notice.module.css';
import styles from './panel.module.css';

export const metadata: Metadata = { robots: { index: false } };

const hideEmail = (email: string) => email.replace(/^(.).*(@.*)$/, '$1•••$2');

export default async function PanelPage({ params, searchParams }: PageProps<'/[locale]/panel'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const all = dictionary(locale);
  const t = all.panel;
  const role = await currentRole();
  const here = `/${locale}/panel`;

  if (!role) {
    return (
      <main className={notice.page}>
        <div className={notice.scene}>
          <Image src="/stills/night.webp" alt={all.closing.alt} fill sizes="(max-width: 799px) 100vw, 60vw" style={{ objectFit: 'cover' }} preload />
          <a className={notice.home} href={`/${locale}`}>Ocote</a>
        </div>
        <div className={styles.door}>
        <h1>{t.signIn}</h1>
        <SignIn t={t} locale={locale} />
        {env().DEMO_PANEL && (
          <form action={openDemo} className={styles.demo}>
            <input type="hidden" name="locale" value={locale} />
            <p>{t.demoText}</p>
            <button className="button" data-tone="quiet">{t.demo}</button>
          </form>
        )}
        </div>
      </main>
    );
  }

  const query = await searchParams;
  const status = ORDER_STATUSES.find((s) => s === query.status);
  const page = Math.max(1, Math.min(500, Number.parseInt(String(query.page ?? '1'), 10) || 1));
  const viewer = role === 'viewer';
  const list = await listOrders({ status, page, samplesOnly: viewer });
  const pages = Math.max(1, Math.ceil(list.matching / PAGE_SIZE));
  const total = Object.values(list.counts).reduce((a, b) => a + b, 0);
  const address = (s?: OrderStatus, p = 1) => {
    const search = new URLSearchParams({ ...(s && { status: s }), ...(p > 1 && { page: String(p) }) }).toString();
    return search ? `${here}?${search}` : here;
  };

  return (
    <main className={styles.panel}>
      <header>
        <a className={styles.name} href={`/${locale}`}>Ocote</a>
        <h1>{t.title}</h1>
        <form action={signOut}>
          <input type="hidden" name="locale" value={locale} />
          <button className={styles.text}>{t.signOut}</button>
        </form>
      </header>
      {viewer && <p className={styles.viewer}>{t.viewer}</p>}

      <dl className={styles.figures}>
        <div><dt>{t.openValue}</dt><dd>{formatMoney(list.openValue, locale)}</dd></div>
        <div><dt>{t.openDeposits}</dt><dd>{formatMoney(list.openDeposits, locale)}</dd></div>
        <div><dt>{t.waiting}</dt><dd>{list.counts.awaiting_deposit}</dd></div>
      </dl>

      <nav className={styles.filters} aria-label={all.order.status}>
        <Link href={address()} aria-current={!status ? 'page' : undefined}>{t.all} <span>{total}</span></Link>
        {ORDER_STATUSES.map((s) => (
          <Link key={s} href={address(s)} aria-current={s === status ? 'page' : undefined}>{all.status[s]} <span>{list.counts[s]}</span></Link>
        ))}
      </nav>

      {list.rows.length === 0 ? (
        <div className={styles.empty}><h2>{t.empty}</h2><p>{t.emptyHint}</p></div>
      ) : (
        <div className={styles.list}>
          <div className={styles.columns} aria-hidden="true">
            <span>{t.order}</span><span>{t.customer}</span><span>{t.cabin}</span><span>{all.order.status}</span><span>{t.total}</span>
          </div>
          {list.rows.map(({ order, design, events }) => (
            <details key={order.id} name="order">
              <summary>
                <span className={styles.number}>{orderNumber(order.number)}<small>{formatDate(order.createdAt, locale)}</small></span>
                <span className={styles.customer}>{order.customerName}</span>
                <span className={styles.cabin}>
                  <i style={{ background: SWATCHES.wood[design.cabin.wood] }} />
                  {areaOf(design.cabin)} m², {all.options.wood.values[design.cabin.wood].toLowerCase()}
                </span>
                <span className={styles.status} data-status={order.status}>{all.status[order.status]}</span>
                <span className={styles.amount}>{formatMoney(order.total, locale)}</span>
              </summary>
              <div className={styles.detail}>
                <div>
                  <h3>{t.customer}</h3>
                  <p>{viewer ? hideEmail(order.customerEmail) : order.customerEmail}</p>
                  <p className={styles.links}>
                    <a href={`/${locale}/d/${design.slug}`}>{t.design}</a>
                    <a href={`/api/designs/${design.slug}/quote?locale=${locale}`}>{t.quote}</a>
                  </p>
                </div>
                <div>
                  <h3>{t.history}</h3>
                  <ol>
                    {events.map((event) => (
                      <li key={event.id}><span>{all.status[event.to]}</span> {formatDate(event.createdAt, locale)}, {t.actor[event.actor].toLowerCase()}</li>
                    ))}
                  </ol>
                </div>
                <MoveOrder id={order.id} from={order.status} options={nextStatuses(order.status).map((to) => ({ to, label: t.moveTo[to] }))} locale={locale} disabled={viewer} conflictText={t.conflict} />
              </div>
            </details>
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className={styles.pages}>
          {page > 1 ? <Link href={address(status, page - 1)}>{t.previous}</Link> : <span />}
          <span>{fill(t.page, { n: page, total: pages })}</span>
          {page < pages ? <Link href={address(status, page + 1)}>{t.next}</Link> : <span />}
        </nav>
      )}
    </main>
  );
}
