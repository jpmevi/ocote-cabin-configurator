'use client';

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { Cabin } from '@/domain/cabin';
import { isSoftware } from '@/scene/graphics';
import type { Stage, StageOptions, View } from '@/scene/stage';
import styles from './cabin-view.module.css';

export interface CabinViewHandle {
  stage(): Stage | null;
}

interface Props {
  cabin: Cabin;
  time: number;
  view?: View;
  inset?: StageOptions['inset'];
  /** Used below 800px instead of `inset`. */
  phoneInset?: StageOptions['inset'];
  interactive?: boolean;
  zoom?: boolean;
  spin?: boolean;
  label: string;
  /**
   * For pages where the still already shows the same picture. `touch` waits for the first sign of the visitor,
   * and without a graphics card it keeps the still. `slow` only waits when there is no graphics card.
   */
  wait?: 'touch' | 'slow';
  onStage?: () => void;
  onFailure?: () => void;
  poster?: { wide: string; tall: string };
  ref?: Ref<CabinViewHandle>;
}

const NARROW = '(max-width: 799px)';
const SIGNS = ['pointermove', 'pointerdown', 'touchstart', 'wheel', 'scroll', 'keydown'] as const;

function hasGraphicsCard() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return false;
  const software = isSoftware(gl);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !software;
}

/** Loads the 3D scene after the page is readable. A still stands in until the first frame, or for good without WebGL. */
export function CabinView({ cabin, time, view = 'outside', inset, phoneInset, interactive = false, zoom = false, spin = false, wait, label, onStage, onFailure, poster, ref }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const latest = useRef({ cabin, time, view, inset, phoneInset, onStage, onFailure });
  const begin = useRef(() => {});
  const [state, setState] = useState<'waiting' | 'ready' | 'failed'>('waiting');

  useEffect(() => {
    latest.current = { cabin, time, view, inset, phoneInset, onStage, onFailure };
  });

  useImperativeHandle(ref, () => ({ stage: () => stage.current }), []);

  useEffect(() => {
    let gone = false;
    const fail = () => {
      if (gone) return;
      setState('failed');
      latest.current.onFailure?.();
    };
    const narrow = window.matchMedia(NARROW);
    const insetNow = () => (narrow.matches ? latest.current.phoneInset : latest.current.inset) ?? {};
    const onNarrow = () => stage.current?.setInset(insetNow());
    const load = () => import('@/scene/stage');
    const start = () => load()
      .then(({ Stage }) => {
        if (gone || !canvas.current) return;
        stage.current = new Stage(canvas.current, {
          cabin: latest.current.cabin,
          time: latest.current.time,
          inset: insetNow(),
          interactive,
          zoom,
          spin,
          reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          onFirstFrame: () => setState('ready'),
          onContextLost: fail,
        });
        if (process.env.NODE_ENV !== 'production') Object.assign(window, { ocoteStage: stage.current });
        stage.current.setCabin(latest.current.cabin);
        stage.current.setView(latest.current.view);
        narrow.addEventListener('change', onNarrow);
        latest.current.onStage?.();
      })
      .catch(fail);

    let later = 0;
    begin.current = () => {
      begin.current = () => {};
      window.clearTimeout(later);
      SIGNS.forEach((sign) => window.removeEventListener(sign, onSign));
      void start();
    };
    const onSign = () => begin.current();
    const listen = () => SIGNS.forEach((sign) => window.addEventListener(sign, onSign, { passive: true }));
    if (!wait || window.scrollY > 0) begin.current();
    else {
      later = window.setTimeout(() => {
        const quick = hasGraphicsCard();
        if (wait === 'slow') return quick ? begin.current() : listen();
        if (!quick) return fail();
        // The code arrives while the visitor reads, so the scene is quick to appear when it is needed.
        listen();
        void load().catch(() => {});
      }, wait === 'slow' ? 0 : 600);
    }
    return () => {
      gone = true;
      window.clearTimeout(later);
      SIGNS.forEach((sign) => window.removeEventListener(sign, onSign));
      begin.current = () => {};
      narrow.removeEventListener('change', onNarrow);
      stage.current?.dispose();
      stage.current = null;
    };
  }, [interactive, zoom, spin, wait]);

  // Any change from the page means the still no longer matches.
  const first = useRef({ cabin, time, view });
  useEffect(() => {
    if (first.current.cabin !== cabin || first.current.time !== time || first.current.view !== view) begin.current();
  }, [cabin, time, view]);
  useEffect(() => stage.current?.setCabin(cabin), [cabin]);
  useEffect(() => stage.current?.setTime(time), [time]);
  useEffect(() => stage.current?.setView(view), [view]);

  return (
    <div className={styles.view} data-state={state}>
      {poster && (
        <picture>
          <source media={NARROW} srcSet={poster.tall} />
          <img className={styles.poster} src={poster.wide} alt={label} fetchPriority="high" />
        </picture>
      )}
      <canvas ref={canvas} className={styles.canvas} data-interactive={interactive || undefined} data-zoom={zoom || undefined} role="img" aria-label={label} aria-hidden={poster ? true : undefined} />
    </div>
  );
}
