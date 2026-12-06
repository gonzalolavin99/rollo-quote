import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  UnitError,
  applyBpCeil,
  applyBpRoundHalfUp,
  areaMm2,
  bp,
  bpToPercent,
  ceilDiv,
  clp,
  costOfArea,
  floorDiv,
  mToUm,
  mmToUm,
  mulDivCeil,
  mulDivFloor,
  mulDivRoundHalfUp,
  percentToBp,
  roundHalfUpDiv,
  roundUpToMultiple,
  sumClp,
  um,
  umToM,
  umToMm,
  unitPriceMilliClp,
} from '../src/units.js';

const MAX = Number.MAX_SAFE_INTEGER;

describe('integer division', () => {
  it('ceilDiv rounds up only when there is a remainder', () => {
    expect(ceilDiv(0, 7)).toBe(0);
    expect(ceilDiv(14, 7)).toBe(2);
    expect(ceilDiv(15, 7)).toBe(3);
    expect(ceilDiv(1, 1_000_000)).toBe(1);
  });

  it('floorDiv and roundHalfUpDiv', () => {
    expect(floorDiv(15, 7)).toBe(2);
    expect(roundHalfUpDiv(5, 2)).toBe(3); // 2.5 → 3
    expect(roundHalfUpDiv(7, 4)).toBe(2); // 1.75 → 2
    expect(roundHalfUpDiv(5, 4)).toBe(1); // 1.25 → 1
  });

  it('is exact near MAX_SAFE_INTEGER, where float division is not', () => {
    // (2^53 − 1) / 1 must not round through floating point.
    expect(ceilDiv(MAX, 1)).toBe(MAX);
    expect(floorDiv(MAX, 2)).toBe(4_503_599_627_370_495);
    expect(ceilDiv(MAX, 2)).toBe(4_503_599_627_370_496);
  });

  it('rejects negatives, zero divisors and non-integers', () => {
    expect(() => ceilDiv(-1, 2)).toThrow(UnitError);
    expect(() => ceilDiv(1, 0)).toThrow(UnitError);
    expect(() => ceilDiv(1.5, 2)).toThrow(UnitError);
    expect(() => floorDiv(1, Number.NaN)).toThrow(UnitError);
    expect(() => roundHalfUpDiv(MAX + 1, 1)).toThrow(UnitError);
  });

  it('property: ceilDiv is the smallest q with q × b ≥ a', () => {
    fc.assert(
      fc.property(fc.nat({ max: 1e12 }), fc.integer({ min: 1, max: 1e6 }), (a, b) => {
        const q = ceilDiv(a, b);
        return q * b >= a && (q - 1) * b < a;
      }),
      { numRuns: 1_000 },
    );
  });

  it('property: floorDiv ≤ roundHalfUpDiv ≤ ceilDiv, differing by at most 1', () => {
    fc.assert(
      fc.property(fc.nat({ max: 1e12 }), fc.integer({ min: 1, max: 1e6 }), (a, b) => {
        const f = floorDiv(a, b);
        const r = roundHalfUpDiv(a, b);
        const c = ceilDiv(a, b);
        return f <= r && r <= c && c - f <= 1;
      }),
      { numRuns: 1_000 },
    );
  });
});

describe('mulDiv', () => {
  it('computes products beyond 2^53 exactly', () => {
    // 330 mm web × 10 km run in µm² = 3.3e15 µm² → 3.3e9 mm²
    const width = 330_000;
    const length = 10_000_000_000;
    expect(mulDivCeil(width, length, 1_000_000)).toBe(3_300_000_000);
    // product 9e18 is far above 2^53 but the quotient is safe
    expect(mulDivFloor(3_000_000_000, 3_000_000_000, 1_000_000_000)).toBe(9_000_000_000);
    expect(mulDivCeil(3, 1, 2)).toBe(2);
    expect(mulDivRoundHalfUp(3, 1, 2)).toBe(2);
    expect(mulDivRoundHalfUp(1, 1, 3)).toBe(0);
  });

  it('throws when the result overflows', () => {
    expect(() => mulDivCeil(MAX, 2, 1)).toThrow(/overflows/);
  });

  it('rejects invalid operands', () => {
    expect(() => mulDivCeil(-1, 1, 1)).toThrow(UnitError);
    expect(() => mulDivFloor(1, -1, 1)).toThrow(UnitError);
    expect(() => mulDivRoundHalfUp(1, 1, 0)).toThrow(UnitError);
  });

  it('property: mulDivCeil(a, b, c) equals ceilDiv(a × b, c) when a × b is safe', () => {
    fc.assert(
      fc.property(
        fc.nat({ max: 1e6 }),
        fc.nat({ max: 1e6 }),
        fc.integer({ min: 1, max: 1e6 }),
        (a, b, c) => mulDivCeil(a, b, c) === ceilDiv(a * b, c),
      ),
      { numRuns: 1_000 },
    );
  });

  it('roundUpToMultiple', () => {
    expect(roundUpToMultiple(0, 100)).toBe(0);
    expect(roundUpToMultiple(100, 100)).toBe(100);
    expect(roundUpToMultiple(101, 100)).toBe(200);
  });
});

describe('length conversions', () => {
  it('mm → µm rounds to the nearest µm and survives float artefacts', () => {
    expect(mmToUm(50)).toBe(50_000);
    expect(mmToUm(50.1)).toBe(50_100); // 50.1 × 1000 = 50099.999…
    expect(mmToUm(3.175)).toBe(3_175);
    expect(mmToUm(0.0004)).toBe(0);
    expect(Object.is(mmToUm(-0.0001), 0)).toBe(true); // no -0
  });

  it('m → µm', () => {
    expect(mToUm(1)).toBe(1_000_000);
    expect(mToUm(0.25)).toBe(250_000);
    expect(Object.is(mToUm(-0), 0)).toBe(true);
  });

  it('display conversions', () => {
    expect(umToMm(um(3_175))).toBe(3.175);
    expect(umToM(um(1_500_000))).toBe(1.5);
  });

  it('rejects non-finite and overflowing values', () => {
    expect(() => mmToUm(Number.POSITIVE_INFINITY)).toThrow(UnitError);
    expect(() => mmToUm(Number.NaN)).toThrow(UnitError);
    expect(() => mmToUm(1e16)).toThrow(UnitError);
    expect(() => mToUm(Number.NaN)).toThrow(UnitError);
    expect(() => mToUm(1e13)).toThrow(UnitError);
    expect(() => um(1.5)).toThrow(UnitError);
  });

  it('property: mm → µm → mm round-trips for values with ≤ 3 decimals', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10_000_000 }), (micro) => {
        const mm = micro / 1000;
        return mmToUm(mm) === micro && umToMm(mmToUm(mm)) === mm;
      }),
      { numRuns: 1_000 },
    );
  });
});

describe('money and ratios', () => {
  it('clp accepts non-negative integers only', () => {
    expect(clp(0)).toBe(0);
    expect(clp(1_990)).toBe(1_990);
    expect(() => clp(-1)).toThrow(UnitError);
    expect(() => clp(10.5)).toThrow(UnitError);
  });

  it('percent ↔ bp', () => {
    expect(percentToBp(19)).toBe(1_900);
    expect(percentToBp(2.5)).toBe(250);
    expect(percentToBp(0.015)).toBe(2); // rounds to nearest bp
    expect(Object.is(percentToBp(-0.001), 0)).toBe(true);
    expect(bpToPercent(bp(1_900))).toBe(19);
    expect(() => percentToBp(Number.NaN)).toThrow(UnitError);
  });

  it('areaMm2 rounds up', () => {
    expect(areaMm2(um(1_000), um(1_000))).toBe(1);
    expect(areaMm2(um(1_000), um(1_001))).toBe(2);
    expect(areaMm2(um(0), um(5_000_000))).toBe(0);
  });

  it('costOfArea: 1.5 m² at 1 000 CLP/m² = 1 500 CLP; partial pesos round up', () => {
    expect(costOfArea(areaMm2(um(1_000_000), um(1_500_000)), clp(1_000))).toBe(1_500);
    expect(costOfArea(areaMm2(um(1_000), um(1_000)), clp(1_000))).toBe(1); // 0.001 CLP → 1
  });

  it('applyBp: ceil for costs, half-up for IVA', () => {
    expect(applyBpCeil(clp(1_001), bp(1_900))).toBe(191); // 190.19 → 191
    expect(applyBpRoundHalfUp(clp(1_001), bp(1_900))).toBe(190); // 190.19 → 190
    expect(applyBpRoundHalfUp(clp(50), bp(1_900))).toBe(10); // 9.5 → 10
    expect(() => applyBpCeil(clp(1), bp(-1))).toThrow(UnitError);
    expect(() => applyBpRoundHalfUp(clp(1), bp(-1))).toThrow(UnitError);
  });

  it('unitPriceMilliClp rounds up and rejects qty ≤ 0', () => {
    expect(unitPriceMilliClp(clp(100_000), 3_000)).toBe(33_334); // 33.333… CLP
    expect(unitPriceMilliClp(clp(0), 1)).toBe(0);
    expect(() => unitPriceMilliClp(clp(1), 0)).toThrow(UnitError);
  });

  it('sumClp checks overflow', () => {
    expect(sumClp([clp(1), clp(2), clp(3)])).toBe(6);
    expect(sumClp([])).toBe(0);
    expect(() => sumClp([clp(MAX), clp(1)])).toThrow(UnitError);
  });
});
