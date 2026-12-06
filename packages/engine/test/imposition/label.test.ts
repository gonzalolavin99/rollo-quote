import { describe, expect, it } from 'vitest';
import { normalizeLabel } from '../../src/imposition/label.js';
import { CONTEXT } from '../fixtures/context.js';
import { BASE_LABEL, label } from '../fixtures/labels.js';

describe('normalizeLabel', () => {
  it('converts mm to µm and applies the default bleed', () => {
    const l = label();
    expect(l).toMatchObject({ widthUm: 100_000, heightUm: 50_000, cornerRadiusUm: 3_000 });
    expect(l.bleedUm).toBe(CONTEXT.settings.defaultBleedUm);
    expect(l.allowRotation).toBe(false);
  });

  it('uses the diameter for both dimensions of a circle and ignores corner radius', () => {
    const l = label({ shape: 'circle', widthMm: 40, heightMm: 999, cornerRadiusMm: 5 });
    expect(l).toMatchObject({ widthUm: 40_000, heightUm: 40_000, cornerRadiusUm: 0 });
  });

  it('rounded rect without radius → 0; explicit bleed is respected', () => {
    const { cornerRadiusMm: _omit, ...noRadius } = BASE_LABEL;
    expect(normalizeLabel({ ...noRadius, bleedMm: 2 }, 1, CONTEXT.settings)).toMatchObject({
      cornerRadiusUm: 0,
      bleedUm: 2_000,
    });
  });

  it('rejects non-positive sizes and invalid colour counts', () => {
    const s = CONTEXT.settings;
    expect(() => normalizeLabel({ ...BASE_LABEL, widthMm: 0 }, 1, s)).toThrow(RangeError);
    expect(() => normalizeLabel({ ...BASE_LABEL, heightMm: -1 }, 1, s)).toThrow(RangeError);
    expect(() => normalizeLabel({ ...BASE_LABEL, colors: 1.5 }, 1, s)).toThrow(RangeError);
    expect(() => normalizeLabel({ ...BASE_LABEL, colors: -1 }, 1, s)).toThrow(RangeError);
  });
});
