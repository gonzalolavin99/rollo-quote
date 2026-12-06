/**
 * Stable machine codes for infeasibility reasons and warnings (PLAN §6.8).
 * The UI and PDFs translate them; never rename a published code.
 */
export const REASON_CODES = [
  'LABEL_TOO_TALL',
  'LABEL_TOO_WIDE',
  'WEB_TOO_WIDE',
  'WEB_TOO_NARROW',
  'NO_STOCK_WIDTH',
  'GAP_AROUND_OUT_OF_RANGE',
  'TOO_MANY_COLORS',
  'SHAPE_MISMATCH',
  'SIZE_MISMATCH',
  'DIE_NOT_AVAILABLE',
  'MACHINE_INACTIVE',
  'MATERIAL_NOT_FOUND',
  'MACHINE_NOT_FOUND',
  'FINISH_NOT_FOUND',
  'INVALID_QUANTITY',
] as const;
export type ReasonCode = (typeof REASON_CODES)[number];

export const WARNING_CODES = [
  'OD_LIMIT_REDUCED_LABELS_PER_ROLL',
  'QTY_SMALLER_THAN_ONE_ROLL',
  'PARTIAL_LAST_ROLL',
  'MINIMUM_ORDER_APPLIED',
  'LABEL_ROTATED',
  'NEW_DIE_REQUIRED',
] as const;
export type WarningCode = (typeof WARNING_CODES)[number];
