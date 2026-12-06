/**
 * Default cost settings. ALL VALUES ARE FICTITIOUS (PLAN header, §13):
 * plausible orders of magnitude for development and tests, never real prices.
 * The owner validates real defaults during M1.5.
 */
import type { CostSettings } from './types.js';
import { bp, clp, um } from './units.js';

export const DEFAULT_SETTINGS: CostSettings = Object.freeze({
  sizeToleranceUm: um(500),
  edgeTrimUm: um(4_000),
  minGapAcrossUm: um(3_000),
  minGapAroundUm: um(2_500),
  maxGapAroundUm: um(6_000),
  maxAcross: 12,
  topNewDieOptions: 5,
  defaultBleedUm: um(1_500),

  chargeMaterialBy: 'stock_width',
  setupWastePerJobUm: um(30_000_000), // 30 m
  setupWastePerColorUm: um(10_000_000), // 10 m
  runWasteBp: bp(300), // 3 %
  oversBp: bp(200), // 2 %

  plateMarginUm: um(10_000),
  plateCostPerCm2Clp: clp(40),
  inkCoverageBp: bp(3_000), // 30 %
  inkCostPerM2PerColorClp: clp(25),

  coreWallUm: um(4_000),
  costPerRollClp: clp(150),
  coreCostClp: Object.freeze({ '25': clp(120), '40': clp(180), '76': clp(350) }),

  dieCost: Object.freeze({
    baseClp: clp(90_000),
    perCavityClp: clp(2_500),
    perCmEdgeClp: clp(180),
    leadTimeDays: 7,
  }),
  chargeNewDie: 'separate_line',

  pricingMode: 'markup',
  marginByTier: Object.freeze([
    { minQty: 1, bp: bp(6_000) },
    { minQty: 5_000, bp: bp(4_500) },
    { minQty: 10_000, bp: bp(3_500) },
    { minQty: 25_000, bp: bp(2_800) },
  ]),
  minimumOrderClp: clp(45_000),
  roundToClp: clp(100),
  ivaBp: bp(1_900),
  quoteValidityDays: 15,
});
