import { describe, expect, it } from 'vitest';
import { aroundForRepeat, proposeNewDies } from '../../src/imposition/new-dies.js';
import type { CostSettings, Machine } from '../../src/types.js';
import { um, type Um } from '../../src/units.js';
import { CONTEXT } from '../fixtures/context.js';
import { label } from '../fixtures/labels.js';

const S = CONTEXT.settings;
const STOCK = CONTEXT.materials[0]!.stockWidthsUm; // 170 / 220 / 250 / 330 mm
const PRESS = CONTEXT.machines[0]!; // teeth 64..120 step 8, pitch 3.175 mm

interface Opts {
  stock?: readonly Um[];
  machines?: Machine[];
  settings?: Partial<CostSettings>;
  machineId?: string;
}

function propose(l = label(), o: Opts = {}) {
  return proposeNewDies(
    l,
    o.stock ?? STOCK,
    o.machines ?? [PRESS],
    { ...S, ...o.settings },
    o.machineId,
  );
}

const summary = (r: ReturnType<typeof propose>) =>
  r.candidates.map((c) => `${c.layout.teeth}t ${c.layout.across}×${c.layout.around}`);

describe('aroundForRepeat', () => {
  it('takes the most labels with gap ≥ min and rejects gaps > max', () => {
    expect(aroundForRepeat(um(279_400), um(50_000), S)).toBe(5); // gap 5.88 mm
    expect(aroundForRepeat(um(254_000), um(50_000), S)).toBe(0); // 4 around → gap 13.5 mm
    expect(aroundForRepeat(um(40_000), um(50_000), S)).toBe(0); // label taller than repeat
  });

  it('accepts a gap exactly at the bounds', () => {
    // repeat 262.5 mm, H 50 → 5 around with gap exactly 2.5 mm (min)
    expect(aroundForRepeat(um(262_500), um(50_000), S)).toBe(5);
    // repeat 280 mm, H 50 → 5 around with gap exactly 6 mm (max)
    expect(aroundForRepeat(um(280_000), um(50_000), S)).toBe(5);
    expect(aroundForRepeat(um(280_001), um(50_000), S)).toBe(0);
  });
});

describe('proposeNewDies (PLAN §6.3)', () => {
  it('100 × 50 on press A: hand-computed top 5 (see DOMAIN.md)', () => {
    const r = propose();
    expect(r.reasons).toEqual([]);
    // Valid gears: 88t (5 around), 104t (6 around), 120t (7 around); 1–3 across.
    expect(summary(r)).toEqual(['120t 2×7', '120t 3×7', '104t 2×6', '104t 3×6', '88t 2×5']);
    const best = r.candidates[0]!;
    expect(best.layout).toMatchObject({
      source: 'new_die',
      repeatUm: 381_000,
      webWidthUm: 211_000,
      stockWidthUm: 220_000,
      gapAcrossUm: 3_000,
      gapAroundUm: 4_429, // (381 − 350) / 7 = 4.428… mm
      score: 5_987_143, // ⌈220 × 381 × 1000 / 14⌉
      rotated: false,
    });
    expect(best.warnings).toEqual(['NEW_DIE_REQUIRED']);
    expect(best.layout.dieId).toBeUndefined();
  });

  it('respects topNewDieOptions', () => {
    expect(propose(label(), { settings: { topNewDieOptions: 2 } }).candidates).toHaveLength(2);
  });

  it('caps across at maxAcross for tiny labels', () => {
    const r = propose(label({ shape: 'circle', widthMm: 10 }), {
      settings: { topNewDieOptions: 1000 },
    });
    expect(Math.max(...r.candidates.map((c) => c.layout.across))).toBe(S.maxAcross);
    expect(r.candidates.every((c) => c.layout.labelHeightUm === 10_000)).toBe(true);
  });

  it('skips webs narrower than the machine minimum', () => {
    const r = propose(label(), { machines: [{ ...PRESS, minWebUm: um(150_000) }] });
    expect(r.candidates.every((c) => c.layout.across >= 2)).toBe(true);
    const none = propose(label(), { machines: [{ ...PRESS, minWebUm: um(329_000) }] });
    expect(none.candidates).toHaveLength(0);
    expect(none.reasons).toContain('WEB_TOO_NARROW');
  });

  it('rotates when allowed and nothing fits straight (50 × 100)', () => {
    const tall = label({ widthMm: 50, heightMm: 100 }, 1);
    const straight = propose(tall);
    expect(straight.candidates).toHaveLength(0);
    expect(straight.reasons).toEqual(['GAP_AROUND_OUT_OF_RANGE']);

    const r = propose(label({ widthMm: 50, heightMm: 100, allowRotation: true }, 1));
    expect(r.candidates).toHaveLength(5);
    for (const c of r.candidates) {
      expect(c.layout.rotated).toBe(true);
      expect(c.layout.windingPosition).toBe(4);
      expect(c.warnings).toEqual(['NEW_DIE_REQUIRED', 'LABEL_ROTATED']);
      expect(c.layout.labelWidthUm).toBe(100_000);
    }
  });

  it('does not try rotation for square labels', () => {
    const r = propose(label({ shape: 'rect', widthMm: 40, heightMm: 40, allowRotation: true }));
    expect(r.candidates.some((c) => c.layout.rotated)).toBe(false);
  });

  it('infeasible: too tall, too wide, no stock, too many colours, no machine', () => {
    expect(propose(label({ heightMm: 400 })).reasons).toEqual(['LABEL_TOO_TALL']);
    expect(propose(label({ widthMm: 330 })).reasons).toEqual(['LABEL_TOO_WIDE']);
    expect(propose(label({ widthMm: 245 }), { stock: [um(250_000)] }).reasons).toEqual([
      'NO_STOCK_WIDTH',
    ]);
    expect(propose(label({ colors: 7 })).reasons).toEqual(['TOO_MANY_COLORS']);
    expect(propose(label(), { machineId: 'nope' }).reasons).toEqual(['MACHINE_NOT_FOUND']);
    expect(propose(label(), { machines: [{ ...PRESS, active: false }] }).reasons).toEqual([
      'MACHINE_NOT_FOUND',
    ]);
    expect(propose(label(), { machines: [{ ...PRESS, availableTeeth: [] }] }).reasons).toEqual([
      'LABEL_TOO_TALL',
    ]);
  });

  it('every proposal satisfies the imposition invariants', () => {
    const r = propose(label({ shape: 'oval', widthMm: 37, heightMm: 23 }), {
      settings: { topNewDieOptions: 1000 },
    });
    expect(r.candidates.length).toBeGreaterThan(0);
    for (const { layout: l } of r.candidates) {
      const gapTotal = l.repeatUm - l.around * l.labelHeightUm;
      expect(gapTotal).toBeGreaterThanOrEqual(S.minGapAroundUm * l.around);
      expect(gapTotal).toBeLessThanOrEqual(S.maxGapAroundUm * l.around);
      expect(l.webWidthUm).toBeLessThanOrEqual(PRESS.maxWebUm);
      expect(l.webWidthUm).toBeLessThanOrEqual(l.stockWidthUm);
      expect(l.across).toBeLessThanOrEqual(S.maxAcross);
    }
    const scores = r.candidates.map((c) => c.layout.score);
    expect(scores).toEqual([...scores].sort((a, b) => a - b));
  });
});
