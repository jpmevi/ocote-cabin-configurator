'use client';

import { useEffect, useRef, useState } from 'react';
import { DEFAULT_CABIN } from '@/domain/cabin';
import type { Dictionary, Locale } from '@/i18n';
import { CabinView, type CabinViewHandle } from './cabin-view';
import { SiteHeader } from './site-header';
import styles from './opening.module.css';

/** The first screen. Scrolling through it takes the cabin from midday to night. */
export function Opening({ t, locale }: { t: Pick<Dictionary, 'hero' | 'nav'>; locale: Locale }) {
  const track = useRef<HTMLElement>(null);
  const view = useRef<CabinViewHandle>(null);
  const [beat, setBeat] = useState<'day' | 'between' | 'night'>('day');

  const [still, setStill] = useState(false);
  const [staged, setStaged] = useState(false);

  useEffect(() => {
    if (still || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const element = track.current;
      if (!element) return;
      const travel = element.offsetHeight - window.innerHeight;
      const progress = travel > 0 ? Math.min(1, Math.max(0, window.scrollY / travel)) : 0;
      // The last tenth holds still at night before the page moves on.
      const time = Math.min(1, progress / 0.82);
      view.current?.stage()?.setTime(time);
      view.current?.stage()?.setAngle(0.5 - time * 1.02, 1.475 + time * 0.02);
      setBeat(time < 0.24 ? 'day' : time < 0.66 ? 'between' : 'night');
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(read);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    // The scene may arrive when the page is already part of the way down.
    if (staged) onScroll();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [still, staged]);

  return (
    <section ref={track} className={styles.track} data-beat={beat} data-still={still || undefined}>
      <div className={styles.screen}>
        <CabinView
          ref={view}
          cabin={DEFAULT_CABIN}
          time={0}
          inset={{ right: 0.3, bottom: 0.26, top: 0.04 }}
          phoneInset={{ bottom: 0.38, top: 0.05 }}
          wait="touch"
          onStage={() => setStaged(true)}
          label={t.hero.alt}
          onFailure={() => {
            setStill(true);
            setBeat('day');
          }}
          poster={{ wide: '/stills/hero.webp', tall: '/stills/hero-phone.webp' }}
        />
        <SiteHeader t={t.nav} locale={locale} tone={beat === 'night' ? 'night' : 'day'} />
        <div className={styles.words} data-shown={beat === 'day'}>
          <h1>{t.hero.title}</h1>
          <p>{t.hero.text}</p>
          <a className="button" href={`/${locale}/design`}>{t.hero.action}</a>
        </div>
        <div className={`${styles.words} ${styles.night}`} data-shown={beat === 'night'}>
          <h2>{t.hero.night}</h2>
          <p>{t.hero.nightText}</p>
        </div>
      </div>
    </section>
  );
}
