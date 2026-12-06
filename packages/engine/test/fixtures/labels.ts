import type { LabelSpec } from '../../src/index.js';
import { normalizeLabel, type NormalizedLabel } from '../../src/imposition/label.js';
import type { WindingPosition } from '../../src/types.js';
import { CONTEXT } from './context.js';

export const BASE_LABEL: LabelSpec = {
  shape: 'rounded_rect',
  widthMm: 100,
  heightMm: 50,
  cornerRadiusMm: 3,
  materialId: 'mat-pp-white',
  colors: 4,
  finishIds: [],
};

export function label(
  over: Partial<LabelSpec> = {},
  winding: WindingPosition = 1,
): NormalizedLabel {
  return normalizeLabel({ ...BASE_LABEL, ...over }, winding, CONTEXT.settings);
}
