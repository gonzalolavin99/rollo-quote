/** Shared imposition geometry (PLAN §2, §6.2, §6.3). All lengths in µm. */
import { mulDivCeil, roundHalfUpDiv, type Um } from '../units.js';

/** a × W + (a − 1) × ga + 2 × m */
export function webWidthUm(across: number, labelWidthUm: Um, gapAcrossUm: Um, edgeTrimUm: Um): Um {
  return (across * labelWidthUm + (across - 1) * gapAcrossUm + 2 * edgeTrimUm) as Um;
}

/** Smallest stock width ≥ web width, or null. */
export function smallestStockWidth(webUm: Um, stockWidthsUm: readonly Um[]): Um | null {
  let best: Um | null = null;
  for (const width of stockWidthsUm) {
    if (width >= webUm && (best === null || width < best)) best = width;
  }
  return best;
}

export function largestStockWidth(stockWidthsUm: readonly Um[]): Um {
  return stockWidthsUm.reduce<Um>((max, w) => (w > max ? w : max), 0 as Um);
}

export function repeatUm(teeth: number, gearPitchUm: Um): Um {
  return (teeth * gearPitchUm) as Um;
}

/**
 * Gap around for display: (repeat − around × H) / around, rounded half up.
 * Calculations must use repeat and around, never this value (PLAN §6.3).
 */
export function gapAroundDisplayUm(repeat: Um, around: number, labelHeightUm: Um): Um {
  return roundHalfUpDiv(repeat - around * labelHeightUm, around) as Um;
}

/**
 * Score = material mm² per 1 000 labels, charged to the stock width
 * (includes edge trim and the stock offcut). Lower is better.
 */
export function layoutScore(stockWidth: Um, repeat: Um, across: number, around: number): number {
  return mulDivCeil(stockWidth * repeat, 1_000, across * around * 1_000_000);
}
