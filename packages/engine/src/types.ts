/**
 * Engine input, context and output types (PLAN §6.1, §6.8, ADR-0003).
 *
 * Input crosses the API boundary in human units (mm); catalogue and settings
 * are stored in internal units (µm, CLP, bp). The engine converts input once.
 */
import type { ReasonCode, WarningCode } from './codes.js';
import type { Bp, Clp, MilliClp, Um } from './units.js';

export type Shape = 'rect' | 'rounded_rect' | 'circle' | 'oval';
export type WindingPosition = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

// ---------------------------------------------------------------- input ----

export interface LabelSpec {
  readonly shape: Shape;
  readonly widthMm: number;
  readonly heightMm: number;
  readonly cornerRadiusMm?: number;
  /** Rotating 90° changes the winding position (PLAN §6.2). Default false. */
  readonly allowRotation?: boolean;
  readonly materialId: string;
  /** 0–8; 0 = blank labels. */
  readonly colors: number;
  readonly finishIds: readonly string[];
  /** Defaults to `settings.defaultBleedUm`. */
  readonly bleedMm?: number;
}

export interface RollSpec {
  /** Core inner diameter in mm (25, 40, 76 are common). */
  readonly coreMm: number;
  readonly maxOuterDiameterMm?: number;
  /** Requested; may be reduced by the OD limit. */
  readonly labelsPerRoll?: number;
  readonly windingPosition: WindingPosition;
}

export interface QuoteInput {
  readonly label: LabelSpec;
  readonly roll: RollSpec;
  /** Quantities to price, ascending, each ≥ 1. */
  readonly tiers: readonly number[];
  /** When absent, every active machine is evaluated. */
  readonly machineId?: string;
  readonly reprint?: { readonly reusePlates: boolean; readonly dieId?: string };
}

// ------------------------------------------------------------ catalogue ----

export interface Material {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  /** Full laminate thickness (face + adhesive + liner). */
  readonly caliperUm: Um;
  readonly pricePerM2Clp: Clp;
  readonly stockWidthsUm: readonly Um[];
  readonly active: boolean;
}

export interface Machine {
  readonly id: string;
  readonly name: string;
  readonly maxWebUm: Um;
  readonly minWebUm: Um;
  readonly maxColors: number;
  readonly gearPitchUm: Um;
  readonly availableTeeth: readonly number[];
  readonly speedMPerMin: number;
  readonly setupMinPerJob: number;
  readonly setupMinPerColor: number;
  readonly hourlyRateClp: Clp;
  readonly active: boolean;
}

export type DieStatus = 'available' | 'worn' | 'retired';

export interface Die {
  readonly id: string;
  readonly code: string;
  readonly shape: Shape;
  readonly widthUm: Um;
  readonly heightUm: Um;
  readonly cornerRadiusUm: Um;
  readonly across: number;
  readonly around: number;
  readonly gapAcrossUm: Um;
  /** Nominal; the exact value is (repeat − around × height) / around. */
  readonly gapAroundUm: Um;
  readonly teeth: number;
  readonly machineId: string;
  readonly status: DieStatus;
}

export type FinishKind = 'varnish' | 'lamination' | 'hot_foil' | 'cold_foil' | 'embossing';

export type FinishCostModel =
  | { readonly type: 'per_m2'; readonly clpPerM2: Clp; readonly setupClp: Clp }
  | { readonly type: 'per_m'; readonly clpPerM: Clp; readonly setupClp: Clp }
  | { readonly type: 'fixed'; readonly setupClp: Clp };

export interface Finish {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly kind: FinishKind;
  readonly costModel: FinishCostModel;
  readonly setupWasteUm: Um;
  readonly active: boolean;
}

// ------------------------------------------------------------- settings ----

export interface TierMarginRow {
  /** Applies to quantities ≥ minQty (rows sorted ascending). */
  readonly minQty: number;
  readonly bp: Bp;
}

export interface DieCostModel {
  readonly baseClp: Clp;
  readonly perCavityClp: Clp;
  /** Cutting edge cost per cm (perimeter × cavities). */
  readonly perCmEdgeClp: Clp;
  readonly leadTimeDays: number;
}

export interface CostSettings {
  // imposition
  readonly sizeToleranceUm: Um;
  readonly edgeTrimUm: Um;
  readonly minGapAcrossUm: Um;
  readonly minGapAroundUm: Um;
  readonly maxGapAroundUm: Um;
  readonly maxAcross: number;
  readonly topNewDieOptions: number;
  readonly defaultBleedUm: Um;
  // material & waste
  readonly chargeMaterialBy: 'stock_width' | 'web_width';
  readonly setupWastePerJobUm: Um;
  readonly setupWastePerColorUm: Um;
  readonly runWasteBp: Bp;
  readonly oversBp: Bp;
  // plates & ink
  readonly plateMarginUm: Um;
  readonly plateCostPerCm2Clp: Clp;
  readonly inkCoverageBp: Bp;
  readonly inkCostPerM2PerColorClp: Clp;
  // rolls & rewinding
  readonly coreWallUm: Um;
  readonly costPerRollClp: Clp;
  /** Keyed by core inner diameter in mm, e.g. { "76": 350 }. */
  readonly coreCostClp: Readonly<Record<string, Clp>>;
  // dies
  readonly dieCost: DieCostModel;
  readonly chargeNewDie: 'separate_line' | 'included';
  // price
  readonly pricingMode: 'markup' | 'margin';
  readonly marginByTier: readonly TierMarginRow[];
  readonly minimumOrderClp: Clp;
  readonly roundToClp: Clp;
  readonly ivaBp: Bp;
  readonly quoteValidityDays: number;
}

/** Everything the engine may read. Snapshotted into quote_versions.context. */
export interface EngineContext {
  readonly settings: CostSettings;
  readonly materials: readonly Material[];
  readonly machines: readonly Machine[];
  readonly dies: readonly Die[];
  readonly finishes: readonly Finish[];
}

// --------------------------------------------------------------- output ----

export type LayoutSource = 'existing_die' | 'new_die';

export interface LayoutOption {
  readonly source: LayoutSource;
  readonly machineId: string;
  readonly dieId?: string;
  readonly rotated: boolean;
  /** Winding position the customer will receive (changes when rotated). */
  readonly windingPosition: WindingPosition;
  readonly across: number;
  readonly around: number;
  readonly teeth: number;
  readonly repeatUm: Um;
  readonly labelWidthUm: Um;
  readonly labelHeightUm: Um;
  readonly gapAcrossUm: Um;
  /** Rounded for display; calculations use repeatUm and around. */
  readonly gapAroundUm: Um;
  readonly webWidthUm: Um;
  readonly stockWidthUm: Um;
  /** Lower is better (material mm² per 1 000 labels incl. trim). */
  readonly score: number;
}

export interface CostLine {
  readonly key: string;
  readonly amountClp: Clp;
  /** Human-readable formula, e.g. "ceil(m² × price/m²)". */
  readonly formula: string;
  readonly inputs: Readonly<Record<string, number | string>>;
}

export interface MetersBreakdown {
  readonly goodRunUm: Um;
  readonly setupUm: Um;
  readonly runWasteUm: Um;
  readonly totalUm: Um;
}

export interface RollsResult {
  readonly labelsPerRoll: number;
  readonly labelsPerLane: number;
  readonly rollsPerLane: number;
  readonly rolls: number;
  readonly lastRollLabels: number;
  readonly odMm: number;
}

export interface TierResult {
  readonly qty: number;
  readonly runQty: number;
  readonly meters: MetersBreakdown;
  readonly costLines: readonly CostLine[];
  readonly costTotalClp: Clp;
  readonly priceTotalClp: Clp;
  readonly unitPriceMilliClp: MilliClp;
  readonly ivaClp: Clp;
  readonly achievedMarkupBp: Bp;
  readonly achievedMarginBp: Bp;
  readonly rolls: RollsResult;
}

export interface OptionResult {
  readonly layout: LayoutOption;
  readonly feasible: boolean;
  readonly reasons: readonly ReasonCode[];
  readonly warnings: readonly WarningCode[];
  readonly tiers: readonly TierResult[];
  /** One-off new-die cost when charged as a separate line. */
  readonly newDieClp?: Clp;
}

export interface QuoteResult {
  readonly engineVersion: string;
  readonly options: readonly OptionResult[];
  /** Feasible option with the lowest Σ tier price; ties → lower score; null if none. */
  readonly recommended: number | null;
  /** Reasons that apply to the request as a whole (e.g. MATERIAL_NOT_FOUND). */
  readonly reasons: readonly ReasonCode[];
}
