import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { computeMaterial, runQuantity } from '../../src/costing/material.js';
import { matchExistingDies } from '../../src/imposition/existing-dies.js';
import type { CostSettings } from '../../src/types.js';
import { bp } from '../../src/units.js';
import { CONTEXT } from '../fixtures/context.js';
import { label } from '../fixtures/labels.js';

const S = CONTEXT.settings;
const MATERIAL = CONTEXT.materials[0]!; // 620 CLP/m²
const FINISH = CONTEXT.finishes[0]!; // 5 m setup waste
const LAYOUT = matchExistingDies(
  label(),
  MATERIAL.stockWidthsUm,
  CONTEXT.machines,
  CONTEXT.dies,
  S,
)[0]!.layout; // 2 × 5, repeat 279.4 mm, web 211 mm, stock 220 mm

const compute = (
  qty: number,
  colors = 4,
  settings: Partial<CostSettings> = {},
  finishes = [] as typeof CONTEXT.finishes,
) => computeMaterial(LAYOUT, qty, colors, finishes, MATERIAL, { ...S, ...settings });

describe('runQuantity', () => {
  it('adds overs and rounds up', () => {
    expect(runQuantity(10_000, S)).toBe(10_200); // +2 %
    expect(runQuantity(1, S)).toBe(2); // 1.02 → 2
    expect(runQuantity(1_000, { ...S, oversBp: bp(0) })).toBe(1_000);
  });

  it('rejects invalid quantities', () => {
    expect(() => runQuantity(0, S)).toThrow(RangeError);
    expect(() => runQuantity(1.5, S)).toThrow(RangeError);
  });
});

describe('computeMaterial (PLAN §6.4) — worked example in DOMAIN.md', () => {
  it('10 000 labels, 4 colours, no finishes', () => {
    const r = compute(10_000);
    expect(r.runQty).toBe(10_200);
    expect(r.revolutions).toBe(1_020);
    expect(r.meters).toEqual({
      goodRunUm: 284_988_000, // 1 020 × 279.4 mm
      setupUm: 70_000_000, // 30 m + 4 × 10 m
      runWasteUm: 8_549_640, // 3 %
      totalUm: 363_537_640,
    });
    expect(r.chargedWidthUm).toBe(220_000);
    expect(r.materialMm2).toBe(79_978_281); // ⌈220 × 363 537.64⌉
    expect(r.costLine.amountClp).toBe(49_587); // ⌈79.978281 m² × 620⌉
    expect(r.costLine.key).toBe('material');
    expect(r.costLine.inputs).toMatchObject({
      material: 'PPW60',
      totalM: 363.53764,
      chargedWidthMm: 220,
    });
  });

  it('finishes add setup waste; blank labels add no colour waste', () => {
    expect(compute(10_000, 4, {}, [FINISH]).meters.setupUm).toBe(75_000_000);
    expect(compute(10_000, 0).meters.setupUm).toBe(30_000_000);
  });

  it('can charge by web width instead of stock width', () => {
    const r = compute(10_000, 4, { chargeMaterialBy: 'web_width' });
    expect(r.chargedWidthUm).toBe(211_000);
    expect(r.costLine.amountClp).toBeLessThan(compute(10_000).costLine.amountClp);
  });

  it('a single label still pays a full revolution and the setup', () => {
    const r = compute(1);
    expect(r.revolutions).toBe(1);
    expect(r.meters.goodRunUm).toBe(279_400);
  });

  it('properties: totals add up, meters ≥ good run, cost non-decreasing in qty', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 2_000_000 }),
        fc.integer({ min: 0, max: 50_000 }),
        (q, extra) => {
          const a = compute(q);
          const b = compute(q + extra);
          const m = a.meters;
          return (
            m.totalUm === m.goodRunUm + m.setupUm + m.runWasteUm &&
            m.totalUm >= m.goodRunUm &&
            a.revolutions * LAYOUT.across * LAYOUT.around >= q &&
            b.costLine.amountClp >= a.costLine.amountClp
          );
        },
      ),
      { numRuns: 500 },
    );
  });
});
