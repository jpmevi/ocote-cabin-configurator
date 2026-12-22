import { describe, expect, it } from 'vitest';
import { DEFAULT_CABIN, INTERIORS, MODULES, ROOFS, WINDOWS, WOODS, decodeCabin, encodeCabin, type Cabin } from '@/domain/cabin';
import { BOARD, DEPTH, areaOf, boardSpans, endOpenings, frontOpenings, lengthOf, roomsOf, wallHeight } from '@/domain/geometry';

function* everyCabin(): Generator<Cabin> {
  for (const modules of MODULES) for (const wood of WOODS) for (const windows of WINDOWS) for (const roof of ROOFS) for (const interior of INTERIORS)
    for (const bits of [0, 1, 2, 3, 4, 5, 6, 7]) yield { modules, wood, windows, roof, interior, deck: !!(bits & 1), stove: !!(bits & 2), solar: !!(bits & 4) };
}

describe('cabin codes', () => {
  it('survive a round trip for every possible cabin, without repeats', () => {
    const codes = new Set<string>();
    for (const cabin of everyCabin()) {
      const code = encodeCabin(cabin);
      expect(decodeCabin(code)).toEqual(cabin);
      codes.add(code);
    }
    expect(codes.size).toBe(3 * 4 * 3 * 3 * 3 * 8);
  });

  it.each([null, '', 'x', '9-larch-glazed-gable-birch-ds', '3-oak-glazed-gable-birch-ds', '3-larch-glazed-gable-birch-', '3-larch-glazed-gable-birch-sd', '3-larch-glazed-gable-birch-ds-1', 'a'.repeat(500)])('reject %j', (code) => {
    expect(decodeCabin(code)).toBeNull();
  });
});

describe('geometry', () => {
  it('keeps every opening inside its wall and never overlaps two of them', () => {
    for (const modules of MODULES) {
      for (const windows of WINDOWS) {
        const half = lengthOf({ modules }) / 2;
        const front = frontOpenings({ modules, windows }).sort((a, b) => a.start - b.start);
        expect(front.filter((o) => o.kind === 'door')).toHaveLength(1);
        front.forEach((o, i) => {
          expect(o.start).toBeGreaterThan(-half);
          expect(o.start + o.width).toBeLessThan(half);
          for (const roof of ROOFS) expect(o.sill + o.height).toBeLessThan(wallHeight(roof, DEPTH / 2));
          if (i) expect(o.start).toBeGreaterThanOrEqual(front[i - 1].start + front[i - 1].width);
          expect(Number.isInteger(o.start / BOARD)).toBe(true);
        });
        for (const o of endOpenings({ windows })) for (const roof of ROOFS) {
          const lowest = Math.min(wallHeight(roof, o.start), wallHeight(roof, o.start + o.width));
          expect(o.sill + o.height).toBeLessThan(lowest);
        }
      }
    }
  });

  it('cuts a board above and below a window, and leaves a clear one whole', () => {
    const window = { kind: 'window' as const, start: 0, width: 1, sill: 1, height: 1, panes: 1 };
    expect(boardSpans(0.5, 2.5, [window])).toEqual([{ from: -0.2, to: 1 }, { from: 2, to: 2.5 }]);
    expect(boardSpans(1.5, 2.5, [window])).toEqual([{ from: -0.2, to: 2.5 }]);
  });

  it('divides the whole floor into rooms', () => {
    for (const modules of MODULES) {
      const rooms = roomsOf({ modules }).reduce((sum, r) => sum + r.width * r.depth, 0);
      expect(rooms).toBeCloseTo(areaOf({ modules }), 6);
    }
  });

  it('describes the default cabin as 30 square metres', () => expect(areaOf(DEFAULT_CABIN)).toBe(30));
});
