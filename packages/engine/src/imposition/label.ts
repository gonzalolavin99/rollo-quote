/**
 * Normalised label: the input spec converted once to internal units (ADR-0002).
 */
import type { CostSettings, LabelSpec, Shape, WindingPosition } from '../types.js';
import { mmToUm, type Um } from '../units.js';

export interface NormalizedLabel {
  readonly shape: Shape;
  readonly widthUm: Um;
  readonly heightUm: Um;
  readonly cornerRadiusUm: Um;
  readonly bleedUm: Um;
  readonly allowRotation: boolean;
  readonly colors: number;
  readonly windingPosition: WindingPosition;
}

/**
 * Converts a label spec to µm. Circles use `widthMm` as the diameter for both
 * dimensions. Throws `RangeError` on non-positive sizes — input validation
 * proper happens in `packages/contracts`; this is a last-line guard.
 */
export function normalizeLabel(
  spec: LabelSpec,
  windingPosition: WindingPosition,
  settings: CostSettings,
): NormalizedLabel {
  const widthUm = mmToUm(spec.widthMm);
  const heightUm = spec.shape === 'circle' ? widthUm : mmToUm(spec.heightMm);
  if (widthUm <= 0 || heightUm <= 0) {
    throw new RangeError('Label width and height must be > 0');
  }
  if (!Number.isInteger(spec.colors) || spec.colors < 0) {
    throw new RangeError('colors must be an integer ≥ 0');
  }
  return {
    shape: spec.shape,
    widthUm,
    heightUm,
    cornerRadiusUm: spec.shape === 'rounded_rect' ? mmToUm(spec.cornerRadiusMm ?? 0) : mmToUm(0),
    bleedUm: spec.bleedMm === undefined ? settings.defaultBleedUm : mmToUm(spec.bleedMm),
    allowRotation: spec.allowRotation ?? false,
    colors: spec.colors,
    windingPosition,
  };
}
