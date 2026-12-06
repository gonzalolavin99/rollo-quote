/**
 * Existing-die matching (PLAN §6.2).
 *
 * A die is a candidate when its shape matches and its size is within
 * `settings.sizeToleranceUm` of the label (optionally rotated 90° when the
 * label allows it). Candidates are always returned, flagged infeasible with
 * reasons when the press or the stock cannot run them, so sales can see
 * "this die exists but…".
 */
import type { ReasonCode, WarningCode } from '../codes.js';
import type { CostSettings, Die, LayoutOption, Machine } from '../types.js';
import type { Um } from '../units.js';
import {
  gapAroundDisplayUm,
  layoutScore,
  repeatUm,
  smallestStockWidth,
  webWidthUm,
} from './geometry.js';
import type { NormalizedLabel } from './label.js';
import { rotateWindingClockwise } from './winding.js';

export interface LayoutCandidate {
  readonly layout: LayoutOption;
  readonly feasible: boolean;
  readonly reasons: readonly ReasonCode[];
  readonly warnings: readonly WarningCode[];
}

function within(a: Um, b: Um, tolerance: Um): boolean {
  return Math.abs(a - b) <= tolerance;
}

/** Returns 'straight', 'rotated' or null when the die does not fit the label. */
export function dieFit(
  label: NormalizedLabel,
  die: Die,
  tolerance: Um,
): 'straight' | 'rotated' | null {
  if (die.shape !== label.shape) return null;
  if (
    label.shape === 'rounded_rect' &&
    !within(die.cornerRadiusUm, label.cornerRadiusUm, tolerance)
  ) {
    return null;
  }
  if (
    within(die.widthUm, label.widthUm, tolerance) &&
    within(die.heightUm, label.heightUm, tolerance)
  ) {
    return 'straight';
  }
  if (
    label.allowRotation &&
    within(die.widthUm, label.heightUm, tolerance) &&
    within(die.heightUm, label.widthUm, tolerance)
  ) {
    return 'rotated';
  }
  return null;
}

export function matchExistingDies(
  label: NormalizedLabel,
  stockWidthsUm: readonly Um[],
  machines: readonly Machine[],
  dies: readonly Die[],
  settings: CostSettings,
  machineId?: string,
): LayoutCandidate[] {
  const candidates: LayoutCandidate[] = [];
  for (const die of dies) {
    if (die.status !== 'available') continue;
    if (machineId !== undefined && die.machineId !== machineId) continue;
    const fit = dieFit(label, die, settings.sizeToleranceUm);
    if (fit === null) continue;
    const machine = machines.find((m) => m.id === die.machineId);
    if (machine === undefined) continue; // die for a machine outside the context

    const reasons: ReasonCode[] = [];
    const warnings: WarningCode[] = [];
    if (!machine.active) reasons.push('MACHINE_INACTIVE');
    if (label.colors > machine.maxColors) reasons.push('TOO_MANY_COLORS');

    const web = webWidthUm(die.across, die.widthUm, die.gapAcrossUm, settings.edgeTrimUm);
    if (web > machine.maxWebUm) reasons.push('WEB_TOO_WIDE');
    if (web < machine.minWebUm) reasons.push('WEB_TOO_NARROW');
    const stock = smallestStockWidth(web, stockWidthsUm);
    if (stock === null) reasons.push('NO_STOCK_WIDTH');

    const rotated = fit === 'rotated';
    if (rotated) warnings.push('LABEL_ROTATED');
    const repeat = repeatUm(die.teeth, machine.gearPitchUm);
    const stockWidthUm = stock ?? web;

    candidates.push({
      layout: {
        source: 'existing_die',
        machineId: machine.id,
        dieId: die.id,
        rotated,
        windingPosition: rotated
          ? rotateWindingClockwise(label.windingPosition)
          : label.windingPosition,
        across: die.across,
        around: die.around,
        teeth: die.teeth,
        repeatUm: repeat,
        labelWidthUm: die.widthUm,
        labelHeightUm: die.heightUm,
        gapAcrossUm: die.gapAcrossUm,
        gapAroundUm: gapAroundDisplayUm(repeat, die.around, die.heightUm),
        webWidthUm: web,
        stockWidthUm,
        score: layoutScore(stockWidthUm, repeat, die.across, die.around),
      },
      feasible: reasons.length === 0,
      reasons,
      warnings,
    });
  }
  return candidates.sort(compareCandidates);
}

/** Feasible first, then lower score, fewer teeth (cheaper), fewer across (simpler finishing). */
export function compareCandidates(a: LayoutCandidate, b: LayoutCandidate): number {
  return (
    Number(b.feasible) - Number(a.feasible) ||
    a.layout.score - b.layout.score ||
    a.layout.teeth - b.layout.teeth ||
    a.layout.across - b.layout.across
  );
}
