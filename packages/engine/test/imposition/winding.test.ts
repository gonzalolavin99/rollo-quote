import { describe, expect, it } from 'vitest';
import { rotateWindingClockwise } from '../../src/imposition/winding.js';
import type { WindingPosition } from '../../src/types.js';

const ALL: WindingPosition[] = [1, 2, 3, 4, 5, 6, 7, 8];

describe('rotateWindingClockwise', () => {
  it('top → left → bottom → right → top', () => {
    const cycle: WindingPosition[] = [1, 4, 2, 3];
    expect(cycle.map(rotateWindingClockwise)).toEqual([4, 2, 3, 1]);
  });

  it('keeps outside (1–4) and inside (5–8) winding apart', () => {
    for (const p of ALL) {
      expect(rotateWindingClockwise(p) <= 4).toBe(p <= 4);
    }
  });

  it('is a permutation and four turns are the identity', () => {
    expect(new Set(ALL.map(rotateWindingClockwise)).size).toBe(8);
    for (const p of ALL) {
      let q = p;
      for (let i = 0; i < 4; i++) q = rotateWindingClockwise(q);
      expect(q).toBe(p);
    }
  });
});
