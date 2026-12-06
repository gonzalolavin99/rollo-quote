/**
 * Units and rounding (PLAN §4.3, ADR-0002).
 *
 * - Lengths: integer micrometres (`Um`).
 * - Areas: integer square millimetres (`Mm2`).
 * - Money: integer Chilean pesos (`Clp`); unit prices in integer milli-CLP (`MilliClp`).
 * - Ratios: basis points (`Bp`, 1 % = 100 bp).
 *
 * This is the ONLY module allowed to round. Every helper rejects non-safe
 * integers so unit mistakes fail loudly instead of drifting silently.
 */

declare const unit: unique symbol;
type Branded<B extends string> = number & { readonly [unit]: B };

export type Um = Branded<'Um'>;
export type Mm2 = Branded<'Mm2'>;
export type Clp = Branded<'Clp'>;
export type MilliClp = Branded<'MilliClp'>;
export type Bp = Branded<'Bp'>;

export const UM_PER_MM = 1_000;
export const UM_PER_M = 1_000_000;
export const BP_PER_UNIT = 10_000;
export const MILLI_PER_CLP = 1_000;

export class UnitError extends RangeError {
  override name = 'UnitError';
}

function assertSafeInt(value: number, what: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new UnitError(`${what} must be a safe integer, got ${String(value)}`);
  }
}

function assertNonNegativeInt(value: number, what: string): void {
  assertSafeInt(value, what);
  if (value < 0) throw new UnitError(`${what} must be ≥ 0, got ${String(value)}`);
}

function assertPositiveInt(value: number, what: string): void {
  assertSafeInt(value, what);
  if (value <= 0) throw new UnitError(`${what} must be > 0, got ${String(value)}`);
}

function assertFinite(value: number, what: string): void {
  if (!Number.isFinite(value)) {
    throw new UnitError(`${what} must be a finite number, got ${String(value)}`);
  }
}

function toSafeNumber(value: bigint, what: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new UnitError(`${what} overflows the safe integer range: ${value.toString()}`);
  }
  return Number(value);
}

// ---------------------------------------------------------------------------
// Integer division with explicit rounding (non-negative operands only).
// ---------------------------------------------------------------------------

/** ⌈a / b⌉ for a ≥ 0, b > 0. */
export function ceilDiv(a: number, b: number): number {
  assertNonNegativeInt(a, 'dividend');
  assertPositiveInt(b, 'divisor');
  return toSafeNumber((BigInt(a) + BigInt(b) - 1n) / BigInt(b), 'ceilDiv');
}

/** ⌊a / b⌋ for a ≥ 0, b > 0. */
export function floorDiv(a: number, b: number): number {
  assertNonNegativeInt(a, 'dividend');
  assertPositiveInt(b, 'divisor');
  return toSafeNumber(BigInt(a) / BigInt(b), 'floorDiv');
}

/** a / b rounded half up, for a ≥ 0, b > 0. */
export function roundHalfUpDiv(a: number, b: number): number {
  assertNonNegativeInt(a, 'dividend');
  assertPositiveInt(b, 'divisor');
  return toSafeNumber((2n * BigInt(a) + BigInt(b)) / (2n * BigInt(b)), 'roundHalfUpDiv');
}

/**
 * ⌈a × b / c⌉ computed exactly with BigInt, for a, b ≥ 0 and c > 0.
 * Use it for every "quantity × price / scale" product (ADR-0002).
 */
export function mulDivCeil(a: number, b: number, c: number): number {
  assertNonNegativeInt(a, 'a');
  assertNonNegativeInt(b, 'b');
  assertPositiveInt(c, 'c');
  const c64 = BigInt(c);
  return toSafeNumber((BigInt(a) * BigInt(b) + c64 - 1n) / c64, 'mulDivCeil');
}

/** ⌊a × b / c⌋ computed exactly with BigInt, for a, b ≥ 0 and c > 0. */
export function mulDivFloor(a: number, b: number, c: number): number {
  assertNonNegativeInt(a, 'a');
  assertNonNegativeInt(b, 'b');
  assertPositiveInt(c, 'c');
  return toSafeNumber((BigInt(a) * BigInt(b)) / BigInt(c), 'mulDivFloor');
}

/** a × b / c rounded half up, computed exactly with BigInt. */
export function mulDivRoundHalfUp(a: number, b: number, c: number): number {
  assertNonNegativeInt(a, 'a');
  assertNonNegativeInt(b, 'b');
  assertPositiveInt(c, 'c');
  const c64 = BigInt(c);
  return toSafeNumber((2n * BigInt(a) * BigInt(b) + c64) / (2n * c64), 'mulDivRoundHalfUp');
}

/** Smallest multiple of `step` that is ≥ `value` (value ≥ 0, step > 0). */
export function roundUpToMultiple(value: number, step: number): number {
  return ceilDiv(value, step) * step;
}

// ---------------------------------------------------------------------------
// Constructors and conversions (the edges of the engine).
// ---------------------------------------------------------------------------

/** Converts millimetres (may have decimals, e.g. 50.8) to integer µm, rounding to the nearest µm. */
export function mmToUm(mm: number): Um {
  assertFinite(mm, 'mm');
  const um = Math.round(mm * UM_PER_MM);
  assertSafeInt(um, 'µm');
  return (um === 0 ? 0 : um) as Um; // normalise -0
}

/** Converts metres to integer µm, rounding to the nearest µm. */
export function mToUm(m: number): Um {
  assertFinite(m, 'm');
  const um = Math.round(m * UM_PER_M);
  assertSafeInt(um, 'µm');
  return (um === 0 ? 0 : um) as Um;
}

/** Display only: µm → mm as a float. Never feed the result back into calculations. */
export function umToMm(um: Um): number {
  return um / UM_PER_MM;
}

/** Display only: µm → m as a float. */
export function umToM(um: Um): number {
  return um / UM_PER_M;
}

/** Wraps an integer already expressed in µm. */
export function um(value: number): Um {
  assertSafeInt(value, 'µm');
  return value as Um;
}

/** Wraps a non-negative integer amount of CLP. */
export function clp(value: number): Clp {
  assertNonNegativeInt(value, 'CLP');
  return value as Clp;
}

/** Wraps an integer number of basis points. */
export function bp(value: number): Bp {
  assertSafeInt(value, 'bp');
  return value as Bp;
}

/** Converts a percentage (e.g. 19 or 2.5) to basis points, rounding to the nearest bp. */
export function percentToBp(percent: number): Bp {
  assertFinite(percent, 'percent');
  const value = Math.round(percent * 100);
  return bp(value === 0 ? 0 : value);
}

/** Display only: basis points → percentage. */
export function bpToPercent(value: Bp): number {
  return value / 100;
}

/**
 * Rectangle area in mm², rounded UP (material is charged by area, so never
 * under-charge). Width and length in µm, both ≥ 0.
 */
export function areaMm2(widthUm: Um, lengthUm: Um): Mm2 {
  return mulDivCeil(widthUm, lengthUm, UM_PER_MM * UM_PER_MM) as Mm2;
}

/** Cost of an area at a price per m², rounded UP to whole CLP. */
export function costOfArea(area: Mm2, pricePerM2: Clp): Clp {
  return mulDivCeil(area, pricePerM2, 1_000_000) as Clp;
}

/** amount × bp / 10 000, rounded UP to whole CLP (costs). */
export function applyBpCeil(amount: Clp, rate: Bp): Clp {
  assertNonNegativeInt(rate, 'bp');
  return mulDivCeil(amount, rate, BP_PER_UNIT) as Clp;
}

/** amount × bp / 10 000, rounded half up (taxes such as IVA). */
export function applyBpRoundHalfUp(amount: Clp, rate: Bp): Clp {
  assertNonNegativeInt(rate, 'bp');
  return mulDivRoundHalfUp(amount, rate, BP_PER_UNIT) as Clp;
}

/** Unit price in milli-CLP, rounded UP: ⌈total × 1000 / qty⌉. */
export function unitPriceMilliClp(total: Clp, qty: number): MilliClp {
  assertPositiveInt(qty, 'qty');
  return mulDivCeil(total, MILLI_PER_CLP, qty) as MilliClp;
}

/** Sums CLP amounts, checking the result stays a safe integer. */
export function sumClp(amounts: readonly Clp[]): Clp {
  let total = 0;
  for (const amount of amounts) {
    total += amount;
    assertSafeInt(total, 'CLP sum');
  }
  return total as Clp;
}
