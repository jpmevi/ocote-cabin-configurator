import type { Roof, WindowStyle } from '@/domain/cabin';
import { DEPTH, frontOpenings, wallHeight } from '@/domain/geometry';

/** Small drawings of what each choice changes, taken from the real measurements. */
export function WindowIcon({ windows }: { windows: WindowStyle }) {
  return (
    <svg viewBox="-3.95 -2.75 7.9 2.8" aria-hidden="true">
      <rect x="-3.75" y="-2.6" width="7.5" height="2.6" fill="currentColor" opacity="0.16" />
      {frontOpenings({ modules: 3, windows }).map((o) => (
        <rect key={o.start} x={o.start} y={-o.sill - o.height} width={o.width} height={o.height} fill="currentColor" opacity={o.kind === 'door' ? 0.45 : 1} />
      ))}
    </svg>
  );
}

export function RoofIcon({ roof }: { roof: Roof }) {
  const half = DEPTH / 2;
  const points = roof === 'gable' ? [-half, 0, half] : [-half, half];
  const top = points.map((z) => `${z} ${-wallHeight(roof, z)}`);
  const over = roof === 'gable' ? `M-2.35 -2.2L0 -4.2L2.35 -2.2` : roof === 'shed' ? 'M-2.35 -2.3L2.35 -3.42' : 'M-2.3 -2.85H2.3';
  return (
    <svg viewBox="-3.9 -4.5 7.8 4.6" aria-hidden="true">
      <path d={`M${-half} 0L${top.join('L')}L${half} 0Z`} fill="currentColor" opacity="0.16" />
      <path d={over} fill="none" stroke="currentColor" strokeWidth="0.3" strokeLinecap="round" strokeLinejoin="round" />
      {roof === 'green' && [-1.8, -0.9, 0, 0.9, 1.8].map((x) => <path key={x} d={`M${x} -3v-.45`} stroke="currentColor" strokeWidth="0.22" strokeLinecap="round" />)}
    </svg>
  );
}

export function SizeIcon({ modules }: { modules: number }) {
  return (
    <svg viewBox="-0.2 -0.2 10.4 4.4" aria-hidden="true">
      {Array.from({ length: modules }, (_, i) => (
        <rect key={i} x={i * 2.5 + (4 - modules) * 1.25 + 0.08} y="0" width="2.34" height="4" fill="currentColor" />
      ))}
    </svg>
  );
}

const STROKE = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
export const Icon = {
  left: <svg viewBox="0 0 24 24" aria-hidden="true" {...STROKE}><path d="M8 5 4 9l4 4" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></svg>,
  right: <svg viewBox="0 0 24 24" aria-hidden="true" {...STROKE}><path d="m16 5 4 4-4 4" /><path d="M20 9H10a6 6 0 0 0 0 12h3" /></svg>,
  plus: <svg viewBox="0 0 24 24" aria-hidden="true" {...STROKE}><path d="M12 5v14M5 12h14" /></svg>,
  minus: <svg viewBox="0 0 24 24" aria-hidden="true" {...STROKE}><path d="M5 12h14" /></svg>,
  sun: <svg viewBox="0 0 24 24" aria-hidden="true" {...STROKE}><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></svg>,
  moon: <svg viewBox="0 0 24 24" aria-hidden="true" {...STROKE}><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" /></svg>,
};
