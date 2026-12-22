import type { Cabin } from '@/domain/cabin';
import { DECK_DEPTH, DEPTH, endOpenings, frontOpenings, lengthOf, roomsOf } from '@/domain/geometry';

/** A plan drawn from the building's measurements. One unit is one metre. `span` keeps several plans at one scale. */
export function FloorPlan({ cabin, rooms, label, span }: { cabin: Pick<Cabin, 'modules' | 'windows'>; rooms: Record<string, string>; label: string; span: number }) {
  const length = lengthOf(cabin);
  const [hx, hz] = [length / 2, DEPTH / 2];
  const list = roomsOf(cabin);
  const bath = list.find((r) => r.name === 'bath')!;
  const sleep = list.find((r) => r.name === 'sleep')!;
  const door = frontOpenings(cabin).find((o) => o.kind === 'door')!;
  return (
    <svg viewBox={`${-hx - 0.15} ${-hz - 0.15} ${span} ${DEPTH + DECK_DEPTH + 0.3}`} role="img" aria-label={label} fill="none" stroke="currentColor">
      <rect x={-hx} y={hz} width={length} height={DECK_DEPTH} strokeWidth="0.025" opacity="0.45" />
      {Array.from({ length: 6 }, (_, i) => (
        <path key={i} d={`M${-hx} ${hz + ((i + 1) * DECK_DEPTH) / 7}H${hx}`} strokeWidth="0.015" opacity="0.3" />
      ))}
      <rect x={-hx} y={-hz} width={length} height={DEPTH} strokeWidth="0.16" fill="var(--plan-floor, #fff)" />
      {frontOpenings(cabin).map((o) => (
        <g key={o.start}>
          <path d={`M${o.start} ${hz}h${o.width}`} stroke="var(--plan-gap, #fff)" strokeWidth="0.18" />
          {o.kind === 'window' && <path d={`M${o.start} ${hz}h${o.width}`} strokeWidth="0.04" />}
        </g>
      ))}
      {endOpenings(cabin).map((o) => (
        <g key={o.start}>
          <path d={`M${hx} ${o.start}v${o.width}`} stroke="var(--plan-gap, #fff)" strokeWidth="0.18" />
          <path d={`M${hx} ${o.start}v${o.width}`} strokeWidth="0.04" />
        </g>
      ))}
      <path d={`M${door.start} ${hz}v${-door.width}a${door.width} ${door.width} 0 0 1 ${door.width} ${door.width}`} strokeWidth="0.025" />
      <path d={`M${bath.x + bath.width} ${bath.z}v${bath.depth}M${bath.x} ${bath.z + bath.depth}h${bath.width - 0.8}`} strokeWidth="0.07" />
      {cabin.modules > 2 && <path d={`M${sleep.x + sleep.width} ${sleep.z}v1.8m0 1v1.2`} strokeWidth="0.07" />}
      {/* Bed, kitchen and table */}
      <g strokeWidth="0.025" opacity="0.6">
        <rect x={sleep.x + sleep.width / 2 - 0.8} y={-hz + 0.25} width="1.6" height="2" rx="0.06" />
        <path d={`M${sleep.x + sleep.width / 2 - 0.8} ${-hz + 0.85}h1.6`} />
      </g>
      {list.map((room) => (
        <text key={room.name} x={room.x + room.width / 2} y={room.name === 'sleep' ? 1.15 : room.z + room.depth / 2 + 0.08} fontSize="0.25" textAnchor="middle" fill="currentColor" stroke="none" fontFamily="var(--font-text)">
          {rooms[room.name]}
        </text>
      ))}
    </svg>
  );
}
