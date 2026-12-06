/**
 * Material and waste (PLAN §6.4).
 *
 *   runQty        = ⌈qty × (1 + overs)⌉
 *   revolutions   = ⌈runQty / (across × around)⌉
 *   goodRun       = revolutions × repeat
 *   setup         = perJob + colours × perColour + Σ finish setup waste
 *   runWaste      = ⌈goodRun × runWasteBp / 10 000⌉
 *   total         = goodRun + setup + runWaste
 *   materialMm2   = ⌈chargedWidth × total⌉        (stock or web width, setting)
 *   materialCost  = ⌈materialMm2 × price/m² / 10⁶⌉
 */
import type {
  CostLine,
  CostSettings,
  Finish,
  LayoutOption,
  Material,
  MetersBreakdown,
} from '../types.js';
import {
  BP_PER_UNIT,
  areaMm2,
  ceilDiv,
  costOfArea,
  mulDivCeil,
  umToM,
  type Clp,
  type Mm2,
  type Um,
} from '../units.js';

export interface MaterialResult {
  readonly runQty: number;
  readonly revolutions: number;
  readonly meters: MetersBreakdown;
  readonly chargedWidthUm: Um;
  readonly materialMm2: Mm2;
  readonly costLine: CostLine;
}

export function runQuantity(qty: number, settings: CostSettings): number {
  if (!Number.isSafeInteger(qty) || qty < 1) throw new RangeError('qty must be an integer ≥ 1');
  return mulDivCeil(qty, BP_PER_UNIT + settings.oversBp, BP_PER_UNIT);
}

export function computeMaterial(
  layout: LayoutOption,
  qty: number,
  colors: number,
  finishes: readonly Finish[],
  material: Material,
  settings: CostSettings,
): MaterialResult {
  const runQty = runQuantity(qty, settings);
  const labelsPerRevolution = layout.across * layout.around;
  const revolutions = ceilDiv(runQty, labelsPerRevolution);
  const goodRunUm = (revolutions * layout.repeatUm) as Um;
  const finishWaste = finishes.reduce((sum, f) => sum + f.setupWasteUm, 0);
  const setupUm = (settings.setupWastePerJobUm +
    colors * settings.setupWastePerColorUm +
    finishWaste) as Um;
  const runWasteUm = mulDivCeil(goodRunUm, settings.runWasteBp, BP_PER_UNIT) as Um;
  const totalUm = (goodRunUm + setupUm + runWasteUm) as Um;

  const chargedWidthUm =
    settings.chargeMaterialBy === 'stock_width' ? layout.stockWidthUm : layout.webWidthUm;
  const materialMm2 = areaMm2(chargedWidthUm, totalUm);
  const amountClp: Clp = costOfArea(materialMm2, material.pricePerM2Clp);

  return {
    runQty,
    revolutions,
    meters: { goodRunUm, setupUm, runWasteUm, totalUm },
    chargedWidthUm,
    materialMm2,
    costLine: {
      key: 'material',
      amountClp,
      formula: 'ceil(chargedWidth × totalLength × pricePerM2)',
      inputs: {
        material: material.code,
        chargedBy: settings.chargeMaterialBy,
        chargedWidthMm: chargedWidthUm / 1_000,
        goodRunM: umToM(goodRunUm),
        setupM: umToM(setupUm),
        runWasteM: umToM(runWasteUm),
        totalM: umToM(totalUm),
        areaM2: materialMm2 / 1_000_000,
        pricePerM2Clp: material.pricePerM2Clp,
      },
    },
  };
}
