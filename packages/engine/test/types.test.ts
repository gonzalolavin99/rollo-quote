import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  REASON_CODES,
  WARNING_CODES,
  type CostSettings,
  type EngineContext,
  type ReasonCode,
} from '../src/index.js';
import { CONTEXT } from './fixtures/context.js';

describe('engine types and defaults', () => {
  it('codes are unique', () => {
    expect(new Set(REASON_CODES).size).toBe(REASON_CODES.length);
    expect(new Set(WARNING_CODES).size).toBe(WARNING_CODES.length);
    expectTypeOf<'WEB_TOO_WIDE'>().toExtend<ReasonCode>();
  });

  it('default settings are frozen', () => {
    expect(Object.isFrozen(DEFAULT_SETTINGS)).toBe(true);
    expect(Object.isFrozen(DEFAULT_SETTINGS.marginByTier)).toBe(true);
    expectTypeOf(DEFAULT_SETTINGS).toEqualTypeOf<CostSettings>();
  });

  it('margin tiers are ascending, start at 1 and are valid for both pricing modes', () => {
    const rows = DEFAULT_SETTINGS.marginByTier;
    expect(rows[0]?.minQty).toBe(1);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i]!.minQty).toBeGreaterThan(rows[i - 1]!.minQty);
    }
    for (const row of rows) {
      expect(row.bp).toBeGreaterThanOrEqual(0);
      expect(row.bp).toBeLessThan(10_000); // margin mode requires bp < 100 %
    }
  });

  it('gap bounds are consistent', () => {
    expect(DEFAULT_SETTINGS.minGapAroundUm).toBeLessThan(DEFAULT_SETTINGS.maxGapAroundUm);
  });

  it('fixture die is internally consistent: around × pitch = repeat (± 1 µm per label)', () => {
    const die = CONTEXT.dies[0]!;
    const machine = CONTEXT.machines.find((m) => m.id === die.machineId)!;
    const repeat = die.teeth * machine.gearPitchUm;
    expect(Math.abs(die.around * (die.heightUm + die.gapAroundUm) - repeat)).toBeLessThanOrEqual(
      die.around,
    );
    expectTypeOf(CONTEXT).toEqualTypeOf<EngineContext>();
  });
});
