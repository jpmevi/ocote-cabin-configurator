import type { Cabin, Roof } from './cabin';

/**
 * One source of truth for the building's measurements, in metres.
 * The 3D scene, the floor plans on the site and the PDF drawings all read from here.
 *
 * Axes: x runs along the cabin, z points to the front, y is up.
 */
export const MODULE_LENGTH = 2.5;
export const DEPTH = 4;
export const WALL = 0.16;
export const FLOOR_LEVEL = 0.42;
export const BOARD = 0.125;
export const DECK_DEPTH = 2.25;

export interface Opening {
  kind: 'window' | 'door';
  /** Left edge and width along the wall, sill and height above the finished floor. */
  start: number;
  width: number;
  sill: number;
  height: number;
  /** Number of panes the glass is divided into. */
  panes: number;
}

export const lengthOf = (cabin: Pick<Cabin, 'modules'>) => cabin.modules * MODULE_LENGTH;
export const areaOf = (cabin: Pick<Cabin, 'modules'>) => lengthOf(cabin) * DEPTH;

const RIDGE_RISE = 1.62;

/** Height of the wall above the finished floor, for a point `z` across the depth. */
export function wallHeight(roof: Roof, z: number): number {
  const across = Math.min(Math.max(z, -DEPTH / 2), DEPTH / 2);
  if (roof === 'gable') return 2.5 + RIDGE_RISE * (1 - Math.abs(across) / (DEPTH / 2));
  if (roof === 'shed') return 2.35 + ((across + DEPTH / 2) / DEPTH) * 0.95;
  return 2.75;
}

export const totalHeight = (roof: Roof) =>
  FLOOR_LEVEL + (roof === 'gable' ? wallHeight(roof, 0) : wallHeight(roof, DEPTH / 2)) + 0.18;

const snap = (value: number) => Math.round(value / BOARD) * BOARD;
const box = (kind: Opening['kind'], centre: number, width: number, sill: number, height: number, panes = 1): Opening => {
  const w = snap(width);
  return { kind, start: snap(centre - w / 2), width: w, sill, height, panes };
};

/** Module that holds the front door. */
export const doorModule = (cabin: Pick<Cabin, 'modules'>) => (cabin.modules === 2 ? 0 : 1);

/** Openings on the long front wall. `start` is measured on x, with the cabin centred at 0. */
export function frontOpenings(cabin: Pick<Cabin, 'modules' | 'windows'>): Opening[] {
  const length = lengthOf(cabin);
  const door = doorModule(cabin);
  const result: Opening[] = [];
  for (let i = 0; i < cabin.modules; i++) {
    const centre = -length / 2 + MODULE_LENGTH * (i + 0.5);
    const isDoor = i === door;
    if (isDoor) result.push(box('door', centre - 0.625, 1, 0, 2.12));
    if (cabin.windows === 'casement') {
      result.push(isDoor ? box('window', centre + 0.5, 0.75, 0.86, 1.26) : box('window', centre, 1.25, 0.86, 1.26, 2));
    } else if (cabin.windows === 'ribbon') {
      result.push(isDoor ? box('window', centre + 0.5, 1, 1.18, 0.94) : box('window', centre, 2, 1.18, 0.94, 2));
    } else {
      result.push(isDoor ? box('window', centre + 0.5, 1, 0.06, 2.06) : box('window', centre, 2, 0.06, 2.06, 2));
    }
  }
  return result;
}

/** Openings on the end wall by the living area (positive x). `start` is measured on z. */
export function endOpenings(cabin: Pick<Cabin, 'windows'>): Opening[] {
  if (cabin.windows === 'casement') return [box('window', 0, 1.25, 0.86, 1.26, 2)];
  if (cabin.windows === 'ribbon') return [box('window', 0, 2.5, 1.18, 0.94, 3)];
  return [box('window', 0, 2.75, 0.06, 2.06, 3)];
}

export interface Span {
  from: number;
  to: number;
}

/** Splits one vertical board around the openings it crosses. */
export function boardSpans(centre: number, top: number, openings: Opening[], bottom = -0.2): Span[] {
  let spans: Span[] = [{ from: bottom, to: top }];
  for (const o of openings) {
    if (centre <= o.start || centre >= o.start + o.width) continue;
    spans = spans.flatMap((s) => {
      const low = { from: s.from, to: Math.min(s.to, o.sill) };
      const high = { from: Math.max(s.from, o.sill + o.height), to: s.to };
      return [low, high].filter((part) => part.to - part.from > 0.02);
    });
  }
  return spans;
}

export interface Room {
  name: 'sleep' | 'bath' | 'kitchen' | 'living';
  x: number;
  z: number;
  width: number;
  depth: number;
}

/** Rooms for the floor plan. Coordinates are the inner corner nearest to -x, -z. */
export function roomsOf(cabin: Pick<Cabin, 'modules'>): Room[] {
  const half = lengthOf(cabin) / 2;
  const back = -DEPTH / 2;
  if (cabin.modules === 2) {
    return [
      { name: 'bath', x: -half, z: back, width: 1.7, depth: 1.75 },
      { name: 'kitchen', x: -half + 1.7, z: back, width: 1.4, depth: 1.75 },
      { name: 'sleep', x: half - 1.9, z: back, width: 1.9, depth: DEPTH },
      { name: 'living', x: -half, z: back + 1.75, width: 2 * half - 1.9, depth: DEPTH - 1.75 },
    ];
  }
  return [
    { name: 'sleep', x: -half, z: back, width: MODULE_LENGTH, depth: DEPTH },
    { name: 'bath', x: -half + MODULE_LENGTH, z: back, width: 1.9, depth: 1.75 },
    { name: 'kitchen', x: -half + MODULE_LENGTH + 1.9, z: back, width: 2 * half - MODULE_LENGTH - 1.9, depth: 1.75 },
    { name: 'living', x: -half + MODULE_LENGTH, z: back + 1.75, width: 2 * half - MODULE_LENGTH, depth: DEPTH - 1.75 },
  ];
}
