import { describe, expect, it } from 'vitest';
import { matchExistingDies } from '../../src/imposition/existing-dies.js';
import type { Die, Machine } from '../../src/types.js';
import { um, type Um } from '../../src/units.js';
import { CONTEXT } from '../fixtures/context.js';
import { label } from '../fixtures/labels.js';

const S = CONTEXT.settings;
const STOCK = CONTEXT.materials[0]!.stockWidthsUm;
const PRESS = CONTEXT.machines[0]!;
const DIE = CONTEXT.dies[0]!;

interface Opts {
  stock?: readonly Um[];
  machines?: Machine[];
  dies?: Die[];
  machineId?: string;
}

function match(l = label(), opts: Opts = {}) {
  return matchExistingDies(
    l,
    opts.stock ?? STOCK,
    opts.machines ?? [PRESS],
    opts.dies ?? [DIE],
    S,
    opts.machineId,
  );
}

describe('matchExistingDies (PLAN §6.2)', () => {
  it('matches the 100×50 die and computes web, stock, repeat and score', () => {
    const [c] = match();
    expect(c).toBeDefined();
    expect(c!.feasible).toBe(true);
    expect(c!.layout).toMatchObject({
      source: 'existing_die',
      dieId: 'die-100x50',
      rotated: false,
      windingPosition: 1,
      across: 2,
      around: 5,
      teeth: 88,
      repeatUm: 279_400, // 88 × 3.175 mm
      webWidthUm: 211_000, // 2 × 100 + 1 × 3 + 2 × 4
      stockWidthUm: 220_000,
      gapAroundUm: 5_880, // (279.4 − 5 × 50) / 5
      score: 6_146_800, // 220 mm × 279.4 mm × 1000 / 10 labels, in mm²
    });
  });

  it('accepts sizes within tolerance and rejects sizes outside it', () => {
    expect(match(label({ widthMm: 100.5, heightMm: 49.5 }))).toHaveLength(1);
    expect(match(label({ widthMm: 100.6 }))).toHaveLength(0);
    expect(match(label({ heightMm: 49.4 }))).toHaveLength(0);
  });

  it('requires the same shape and a matching corner radius', () => {
    expect(match(label({ shape: 'rect' }))).toHaveLength(0);
    expect(match(label({ cornerRadiusMm: 4 }))).toHaveLength(0);
  });

  it('matches rotated only when the label allows it, and remaps the winding position', () => {
    expect(match(label({ widthMm: 50, heightMm: 100 }))).toHaveLength(0);
    const [c] = match(label({ widthMm: 50, heightMm: 100, allowRotation: true }, 1));
    expect(c!.layout.rotated).toBe(true);
    expect(c!.layout.windingPosition).toBe(4);
    expect(c!.warnings).toContain('LABEL_ROTATED');
  });

  it('skips dies that are not available or belong to another machine', () => {
    expect(match(label(), { dies: [{ ...DIE, status: 'worn' }] })).toHaveLength(0);
    expect(match(label(), { machineId: 'press-b' })).toHaveLength(0);
    expect(match(label(), { machines: [] })).toHaveLength(0);
  });

  it('reports why a matching die cannot run', () => {
    const [tooMany] = match(label({ colors: 7 }));
    expect(tooMany!.feasible).toBe(false);
    expect(tooMany!.reasons).toEqual(['TOO_MANY_COLORS']);

    const [noStock] = match(label(), { stock: [um(200_000)] });
    expect(noStock!.reasons).toEqual(['NO_STOCK_WIDTH']);
    expect(noStock!.layout.stockWidthUm).toBe(211_000); // falls back to web width

    const narrow = { ...PRESS, maxWebUm: um(200_000) };
    expect(match(label(), { machines: [narrow] })[0]!.reasons).toContain('WEB_TOO_WIDE');
    const wide = { ...PRESS, minWebUm: um(250_000) };
    expect(match(label(), { machines: [wide] })[0]!.reasons).toContain('WEB_TOO_NARROW');
    const off = { ...PRESS, active: false };
    expect(match(label(), { machines: [off] })[0]!.reasons).toContain('MACHINE_INACTIVE');
  });

  it('sorts feasible first, then by score, then fewer across on ties', () => {
    const three: Die = { ...DIE, id: 'die-b', code: 'B', across: 3 }; // web 314 mm
    const blocked: Die = { ...DIE, id: 'die-c', code: 'C', across: 4 }; // web 417 mm > 330
    const dies = [blocked, three, DIE];
    // Stock 220/330: both score 6 146 800 → tie broken by fewer across.
    expect(match(label(), { dies }).map((c) => c.layout.dieId)).toEqual([
      'die-100x50',
      'die-b',
      'die-c',
    ]);
    // A 314 mm stock makes 3-across cheaper per label.
    const stock = [um(220_000), um(314_000)];
    expect(match(label(), { dies, stock }).map((c) => c.layout.dieId)).toEqual([
      'die-b',
      'die-100x50',
      'die-c',
    ]);
  });
});
