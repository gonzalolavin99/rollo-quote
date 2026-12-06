/**
 * New-die proposals (PLAN §6.3).
 *
 * For every compatible machine and every available gear (teeth), compute the
 * most labels around that fit with at least the minimum gap, then every
 * `across` that fits the press and a stock width. Return the best N by score.
 */
import type { ReasonCode, WarningCode } from '../codes.js';
import type { CostSettings, LayoutOption, Machine } from '../types.js';
import type { Um } from '../units.js';
import { compareCandidates, type LayoutCandidate } from './existing-dies.js';
import {
  gapAroundDisplayUm,
  largestStockWidth,
  layoutScore,
  repeatUm,
  smallestStockWidth,
  webWidthUm,
} from './geometry.js';
import type { NormalizedLabel } from './label.js';
import { rotateWindingClockwise } from './winding.js';

export interface NewDieProposals {
  /** Feasible proposals, best first, at most `settings.topNewDieOptions`. */
  readonly candidates: readonly LayoutCandidate[];
  /** Why nothing (or nothing more) could be proposed; empty when candidates exist. */
  readonly reasons: readonly ReasonCode[];
}

interface Orientation {
  readonly rotated: boolean;
  readonly widthUm: Um;
  readonly heightUm: Um;
}

/**
 * Labels around for a repeat: the largest `around` with gap ≥ min, accepted
 * only if the resulting exact gap (repeat − around × H) / around ≤ max.
 * Returns 0 when no valid around exists.
 */
export function aroundForRepeat(repeat: Um, heightUm: Um, settings: CostSettings): number {
  const around = Math.floor(repeat / (heightUm + settings.minGapAroundUm));
  if (around === 0) return 0;
  const gapTotal = repeat - around * heightUm; // exact: gap × around
  return gapTotal <= settings.maxGapAroundUm * around ? around : 0;
}

export function proposeNewDies(
  label: NormalizedLabel,
  stockWidthsUm: readonly Um[],
  machines: readonly Machine[],
  settings: CostSettings,
  machineId?: string,
): NewDieProposals {
  const orientations: Orientation[] = [
    { rotated: false, widthUm: label.widthUm, heightUm: label.heightUm },
  ];
  if (label.allowRotation && label.widthUm !== label.heightUm) {
    orientations.push({ rotated: true, widthUm: label.heightUm, heightUm: label.widthUm });
  }

  const reasons = new Set<ReasonCode>();
  const found: LayoutCandidate[] = [];
  const maxStock = largestStockWidth(stockWidthsUm);
  const eligible = machines.filter(
    (m) => m.active && (machineId === undefined || m.id === machineId),
  );
  if (eligible.length === 0) reasons.add('MACHINE_NOT_FOUND');

  for (const machine of eligible) {
    if (label.colors > machine.maxColors) {
      reasons.add('TOO_MANY_COLORS');
      continue;
    }
    const maxWeb = Math.min(machine.maxWebUm, maxStock);

    for (const o of orientations) {
      if (webWidthUm(1, o.widthUm, settings.minGapAcrossUm, settings.edgeTrimUm) > maxWeb) {
        reasons.add(maxStock < machine.maxWebUm ? 'NO_STOCK_WIDTH' : 'LABEL_TOO_WIDE');
        continue;
      }
      const maxTeeth = Math.max(0, ...machine.availableTeeth);
      if (o.heightUm + settings.minGapAroundUm > repeatUm(maxTeeth, machine.gearPitchUm)) {
        reasons.add('LABEL_TOO_TALL');
        continue;
      }

      for (const teeth of machine.availableTeeth) {
        const repeat = repeatUm(teeth, machine.gearPitchUm);
        const around = aroundForRepeat(repeat, o.heightUm, settings);
        if (around === 0) {
          reasons.add('GAP_AROUND_OUT_OF_RANGE');
          continue;
        }
        for (let across = 1; across <= settings.maxAcross; across++) {
          const web = webWidthUm(across, o.widthUm, settings.minGapAcrossUm, settings.edgeTrimUm);
          if (web > maxWeb) break;
          if (web < machine.minWebUm) {
            reasons.add('WEB_TOO_NARROW');
            continue;
          }
          const stock = smallestStockWidth(web, stockWidthsUm);
          /* v8 ignore next -- web ≤ largest stock guarantees a stock width */
          if (stock === null) continue;
          found.push(
            candidate(label, machine, o, teeth, repeat, around, across, web, stock, settings),
          );
        }
      }
    }
  }

  const candidates = found.sort(compareCandidates).slice(0, settings.topNewDieOptions);
  return { candidates, reasons: candidates.length > 0 ? [] : [...reasons] };
}

function candidate(
  label: NormalizedLabel,
  machine: Machine,
  o: Orientation,
  teeth: number,
  repeat: Um,
  around: number,
  across: number,
  web: Um,
  stock: Um,
  settings: CostSettings,
): LayoutCandidate {
  const warnings: WarningCode[] = ['NEW_DIE_REQUIRED'];
  if (o.rotated) warnings.push('LABEL_ROTATED');
  const layout: LayoutOption = {
    source: 'new_die',
    machineId: machine.id,
    rotated: o.rotated,
    windingPosition: o.rotated
      ? rotateWindingClockwise(label.windingPosition)
      : label.windingPosition,
    across,
    around,
    teeth,
    repeatUm: repeat,
    labelWidthUm: o.widthUm,
    labelHeightUm: o.heightUm,
    gapAcrossUm: settings.minGapAcrossUm,
    gapAroundUm: gapAroundDisplayUm(repeat, around, o.heightUm),
    webWidthUm: web,
    stockWidthUm: stock,
    score: layoutScore(stock, repeat, across, around),
  };
  return { layout, feasible: true, reasons: [], warnings };
}
