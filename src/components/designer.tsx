'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_CABIN, EXTRAS, INTERIORS, MODULES, ROOFS, WINDOWS, WOODS, decodeCabin, encodeCabin, type Cabin } from '@/domain/cabin';
import { areaOf } from '@/domain/geometry';
import { priceDifference, quoteFor, type Quote } from '@/domain/pricing';
import { SWATCHES } from '@/domain/swatches';
import { fill, formatMoney } from '@/i18n/format';
import type { Dictionary, Locale } from '@/i18n';
import type { View } from '@/scene/stage';
import { post } from './api';
import { CabinView, type CabinViewHandle } from './cabin-view';
import styles from './designer.module.css';
import { Icon, RoofIcon, SizeIcon, WindowIcon } from './option-icons';
import { ReserveDialog } from './reserve-dialog';
import { ShareDialog } from './share-dialog';

export type DesignerWords = Pick<Dictionary, 'designer' | 'options' | 'share' | 'reserve' | 'errors'>;
export interface SavedDesign {
  slug: string;
  cabin: Cabin;
  quote: Quote;
}

const GROUPS = ['modules', 'wood', 'windows', 'roof', 'interior', 'extras'] as const;
type Group = (typeof GROUPS)[number];

export function Designer({ t, locale, saved }: { t: DesignerWords; locale: Locale; saved?: SavedDesign }) {
  const [cabin, setCabin] = useState<Cabin>(saved?.cabin ?? DEFAULT_CABIN);
  const [time, setTime] = useState(0);
  const [view, setView] = useState<View>('outside');
  const [tab, setTab] = useState<Group>('modules');
  const [dialog, setDialog] = useState<'share' | 'reserve' | null>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState<'share' | 'pdf' | null>(null);
  const [message, setMessage] = useState('');
  const [flat, setFlat] = useState(false);
  const scene = useRef<CabinViewHandle>(null);
  const awake = useRef(false);

  const code = encodeCabin(cabin);
  const isSaved = saved ? encodeCabin(saved.cabin) === code : false;
  const quote = useMemo(() => (saved && isSaved ? saved.quote : quoteFor(cabin)), [cabin, isSaved, saved]);
  const priceKept = saved && isSaved && saved.quote.total !== quoteFor(cabin).total;
  const money = (cents: number) => formatMoney(cents, locale);

  // The page itself is static, so the cabin in the address is read once it opens.
  useEffect(() => {
    if (!saved) {
      const wanted = decodeCabin(new URLSearchParams(window.location.search).get('c'));
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (wanted) setCabin(wanted);
    }
  }, [saved]);

  /** Moves the view to where the change can be seen. */
  const show = (change: Partial<Cabin>, next: Cabin) => {
    if ('interior' in change) return setView('inside');
    setView('outside');
    const stage = scene.current?.stage();
    if ('windows' in change) stage?.lookFrom(0.4, 1.48);
    if ('roof' in change) stage?.lookFrom(0.6, 1.3);
    if (change.deck !== undefined) stage?.lookFrom(0.3, 1.4);
    if (change.stove) stage?.lookFrom(0.85, 1.46);
    if (change.solar) stage?.lookFrom(next.roof === 'shed' ? 2.7 : 0.4, 1.16);
  };

  const choose = (change: Partial<Cabin>) => {
    const next = { ...cabin, ...change };
    setCabin(next);
    setMessage('');
    show(change, next);
    if (!awake.current) {
      // Someone who changes the cabin will probably save it. This wakes the server and the database ahead of time.
      awake.current = true;
      void fetch('/api/health').catch(() => {});
    }
    const same = saved && encodeCabin(saved.cabin) === encodeCabin(next);
    window.history.replaceState(null, '', same ? `/${locale}/d/${saved.slug}` : `/${locale}/design?c=${encodeCabin(next)}`);
  };

  const save = async (kind: 'share' | 'pdf') => {
    if (saved && isSaved) return saved.slug;
    setBusy(kind);
    setMessage('');
    const result = await post<{ slug: string }>('/api/designs', { cabin });
    setBusy(null);
    if ('error' in result) {
      setMessage(t.errors[result.error]);
      return null;
    }
    return result.data.slug;
  };
  const share = async () => {
    const slug = await save('share');
    if (!slug) return;
    setLink(`${window.location.origin}/${locale}/d/${slug}`);
    setDialog('share');
  };
  const pdf = async () => {
    const slug = await save('pdf');
    // The answer is a file to download, so the page stays where it is.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (slug) window.location.assign(`/api/designs/${slug}/quote?locale=${locale}`);
  };

  const openTab = (group: Group) => {
    setTab(group);
    if (group === 'interior') setView('inside');
    else if (view === 'inside') setView('outside');
  };

  const difference = (change: Partial<Cabin>) => {
    const amount = priceDifference(cabin, change);
    return amount === 0 ? '' : `${amount > 0 ? '+' : ''}${money(amount)}`;
  };
  const choices = <K extends Exclude<Group, 'extras'>>(group: K, values: readonly Cabin[K][], picture: (value: Cabin[K]) => React.ReactNode) => (
    <fieldset className={styles.group} data-open={tab === group} data-group={group}>
      <legend>{t.options[group].label}</legend>
      <div className={styles.choices}>
        {values.map((value) => {
          const active = cabin[group] === value;
          return (
            <label key={String(value)} className={styles.choice}>
              <input type="radio" name={group} checked={active} onChange={() => choose({ [group]: value } as Partial<Cabin>)} />
              {picture(value)}
              <span className={styles.name}>{(t.options[group].values as Record<string, string>)[String(value)]}</span>
              <span className={styles.cost}>{active ? t.designer.selected : difference({ [group]: value } as Partial<Cabin>) || t.designer.included}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );

  const moment = time < 0.3 ? t.designer.day : time < 0.72 ? t.designer.sunset : t.designer.night;

  return (
    <main className={styles.designer} data-night={time > 0.62}>
      <h1 className="visually-hidden">{t.designer.title}</h1>
      <section className={styles.stage} aria-label={t.designer.stage}>
        <CabinView
          ref={scene}
          cabin={cabin}
          time={time}
          view={view}
          interactive
          zoom
          spin
          wait={saved ? undefined : 'slow'}
          label={t.designer.stage}
          onFailure={() => setFlat(true)}
          poster={{ wide: '/stills/design.webp', tall: '/stills/design-phone.webp' }}
          inset={{ bottom: 0.08 }}
          phoneInset={{ bottom: 0.1, top: 0.06 }}
        />
        <a className={styles.home} href={`/${locale}`} aria-label={t.designer.back}>Ocote</a>
        {flat && <p className={styles.flat}>{t.designer.fallback}</p>}
        <div className={styles.controls} hidden={flat}>
          <button type="button" className={styles.look} aria-pressed={view === 'inside'} onClick={() => setView(view === 'inside' ? 'outside' : 'inside')}>
            {view === 'inside' ? t.designer.outside : t.designer.inside}
          </button>
          <div className={styles.time}>
            {Icon.sun}
            <input type="range" min={0} max={1} step={0.01} value={time} onChange={(event) => setTime(Number(event.target.value))} aria-label={t.designer.time} aria-valuetext={moment} />
            {Icon.moon}
          </div>
          <div className={styles.camera}>
            <button type="button" aria-label={t.designer.left} onClick={() => scene.current?.stage()?.turn(-0.6)}>{Icon.left}</button>
            <button type="button" aria-label={t.designer.right} onClick={() => scene.current?.stage()?.turn(0.6)}>{Icon.right}</button>
            <button type="button" aria-label={t.designer.closer} onClick={() => scene.current?.stage()?.zoom(0.85)}>{Icon.plus}</button>
            <button type="button" aria-label={t.designer.further} onClick={() => scene.current?.stage()?.zoom(1.18)}>{Icon.minus}</button>
          </div>
        </div>
      </section>

      <section className={styles.panel} aria-label={t.designer.title}>
        <nav className={styles.tabs} aria-label={t.designer.title}>
          {GROUPS.map((group) => (
            <button key={group} type="button" aria-current={tab === group || undefined} onClick={() => openTab(group)}>{t.options[group].label}</button>
          ))}
        </nav>
        <div className={styles.options}>
          <p className={styles.title}>
            {t.designer.title}
            <span>{fill(t.designer.summary, { area: areaOf(cabin), wood: t.options.wood.values[cabin.wood].toLowerCase() })}</span>
          </p>
          {choices('modules', MODULES, (value) => <span className={styles.drawing}><SizeIcon modules={value} /></span>)}
          {choices('wood', WOODS, (value) => <span className={styles.swatch} data-grain style={{ backgroundColor: SWATCHES.wood[value] }} />)}
          {choices('windows', WINDOWS, (value) => <span className={styles.drawing}><WindowIcon windows={value} /></span>)}
          {choices('roof', ROOFS, (value) => <span className={styles.drawing}><RoofIcon roof={value} /></span>)}
          {choices('interior', INTERIORS, (value) => <span className={styles.swatch} data-grain={value !== 'clay' || undefined} style={{ backgroundColor: SWATCHES.interior[value] }} />)}
          <fieldset className={styles.group} data-open={tab === 'extras'} data-group="extras">
            <legend>{t.options.extras.label}</legend>
            <div className={styles.extras}>
              {EXTRAS.map((extra) => (
                <label key={extra}>
                  <input type="checkbox" checked={cabin[extra]} onChange={() => choose({ [extra]: !cabin[extra] })} />
                  <span>{t.options.extras.values[extra]}</span>
                  <span className={styles.cost}>{money(Math.abs(priceDifference(cabin, { [extra]: !cabin[extra] })))}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>

        <div className={styles.summary}>
          {priceKept && <p className={styles.kept}>{fill(t.designer.kept, { price: money(quote.total) })}</p>}
          <p className={styles.total}><span>{t.designer.total}</span><output>{money(quote.total)}</output></p>
          <button type="button" className="button" onClick={() => setDialog('reserve')}>{fill(t.designer.deposit, { price: money(quote.deposit) })}</button>
          <div className={styles.more}>
            <button type="button" onClick={share} disabled={busy !== null}>{t.designer.share}</button>
            <button type="button" onClick={pdf} disabled={busy !== null}>{t.designer.pdf}</button>
          </div>
          <p className={styles.message} role="status">{message}</p>
        </div>
      </section>

      <ShareDialog t={t.share} open={dialog === 'share'} link={link} onClose={() => setDialog(null)} />
      <ReserveDialog
        t={t}
        locale={locale}
        open={dialog === 'reserve'}
        design={saved && isSaved ? { slug: saved.slug } : { cabin }}
        quote={quote}
        onClose={() => setDialog(null)}
      />
    </main>
  );
}
