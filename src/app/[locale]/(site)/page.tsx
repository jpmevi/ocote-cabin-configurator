import Image from 'next/image';
import { notFound } from 'next/navigation';
import { FloorPlan } from '@/components/floor-plan';
import { Opening } from '@/components/opening';
import { StillPicker } from '@/components/still-picker';
import { DEFAULT_CABIN, INTERIORS, MODULES, WOODS, encodeCabin } from '@/domain/cabin';
import { describeLine } from '@/domain/describe';
import { MODULE_LENGTH, areaOf, lengthOf } from '@/domain/geometry';
import { PRICE_LIST, quoteFor } from '@/domain/pricing';
import { dictionary, fill, formatMoney, isLocale } from '@/i18n';
import { SWATCHES } from '@/domain/swatches';
import styles from './page.module.css';

export async function generateMetadata({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  return { alternates: { canonical: `/${locale}`, languages: { en: '/en', es: '/es' } } };
}

export default async function HomePage({ params }: PageProps<'/[locale]'>) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = dictionary(locale);
  const money = (cents: number) => formatMoney(cents, locale);
  const quote = quoteFor(DEFAULT_CABIN);
  const designer = `/${locale}/design`;
  const notePerModule = (amount: number) => (amount ? fill(t.woods.perModule, { price: `+${money(amount)}` }) : t.woods.included);

  return (
    <>
      <a className="button skip" href="#main">{t.hero.action}</a>
      <main id="main">
        <Opening t={{ hero: t.hero, nav: t.nav }} locale={locale} />

        <section id="woods" className={styles.woods}>
          <StillPicker
            layout="below"
            legend={t.options.wood.label}
            options={WOODS.map((wood) => ({
              value: wood,
              name: t.options.wood.values[wood],
              note: notePerModule(PRICE_LIST.wood[wood]),
              color: SWATCHES.wood[wood],
              image: `/stills/wood-${wood}.webp`,
              alt: fill(t.woods.alt, { wood: t.options.wood.values[wood].toLowerCase() }),
            }))}
          >
            <div className={styles.lead}>
              <h2>{t.woods.title}</h2>
              <p>{t.woods.text}</p>
            </div>
          </StillPicker>
        </section>

        <section id="plans" className={styles.plans}>
          <div className={styles.lead}>
            <h2>{t.plans.title}</h2>
            <p>{t.plans.text}</p>
          </div>
          <ul>
            {MODULES.map((modules) => {
              const cabin = { ...DEFAULT_CABIN, modules };
              return (
                <li key={modules}>
                  <div className={styles.planFacts}>
                    <h3>{fill(t.plans.area, { n: areaOf(cabin) })}</h3>
                    <p>{fill(t.plans.length, { n: lengthOf(cabin) })}</p>
                    <p>{fill(t.plans.from, { price: money(PRICE_LIST.base[modules]) })}</p>
                    <a href={`${designer}?c=${encodeCabin(cabin)}`}>{fill(t.plans.open, { n: modules })}</a>
                  </div>
                  <FloorPlan cabin={cabin} rooms={t.pdf.rooms} label={fill(t.plans.alt, { n: modules })} span={4 * MODULE_LENGTH + 0.3} />
                </li>
              );
            })}
          </ul>
        </section>

        <section className={styles.inside}>
          <StillPicker
            layout="beside"
            legend={t.options.interior.label}
            options={INTERIORS.map((interior) => ({
              value: interior,
              name: t.options.interior.values[interior],
              note: notePerModule(PRICE_LIST.interior[interior]),
              color: SWATCHES.interior[interior],
              image: `/stills/inside-${interior}.webp`,
              alt: fill(t.inside.alt, { interior: t.options.interior.values[interior].toLowerCase() }),
            }))}
          >
            <div className={styles.lead}>
              <h2>{t.inside.title}</h2>
              <p>{t.inside.text}</p>
            </div>
          </StillPicker>
        </section>

        <section id="price" className={styles.price}>
          <div className={styles.lead}>
            <h2>{t.price.title}</h2>
            <p>{t.price.text}</p>
            <a className="button" href={`${designer}?c=${encodeCabin(DEFAULT_CABIN)}`}>{t.price.open}</a>
          </div>
          <table>
            <tbody>
              {quote.lines.map((line) => {
                const { group, option } = describeLine(line, t);
                return (
                  <tr key={line.key}>
                    <th scope="row"><span>{group}</span>{option}</th>
                    <td>{line.amount ? money(line.amount) : t.designer.included}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr><th scope="row">{t.price.total}</th><td>{money(quote.total)}</td></tr>
            </tfoot>
          </table>
        </section>

        <section className={styles.steps}>
          <h2>{t.steps.title}</h2>
          <ol>
            {t.steps.items.map((step) => (
              <li key={step.title}>
                <h3>{step.title}</h3>
                <p>{fill(step.text, { deposit: money(PRICE_LIST.deposit) })}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.scope}>
          <h2>{t.scope.title}</h2>
          <div>
            <h3>{t.scope.in}</h3>
            <ul>{t.scope.inItems.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
          <div className={styles.out}>
            <h3>{t.scope.out}</h3>
            <ul>{t.scope.outItems.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        </section>

        <section className={styles.faq}>
          <h2>{t.faq.title}</h2>
          <div>
            {t.faq.items.map((item) => (
              <details key={item.q} name="faq">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className={styles.closing}>
          <Image src="/stills/night.webp" alt={t.closing.alt} fill sizes="100vw" />
          <div>
            <h2>{t.closing.title}</h2>
            <a className="button" data-tone="lamp" href={designer}>{t.closing.action}</a>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <p>{t.footer.note}</p>
        <nav>
          <a href={`/${locale}/panel`}>{t.footer.panel}</a>
          <a href="https://github.com/jpmevi/ocote-cabin-configurator">{t.footer.source}</a>
        </nav>
      </footer>
    </>
  );
}
