/** Fictitious catalogue for tests (PLAN §13: never real data). */
import { DEFAULT_SETTINGS, clp, um } from '../../src/index.js';
import type { EngineContext } from '../../src/index.js';

export const CONTEXT: EngineContext = {
  settings: DEFAULT_SETTINGS,
  materials: [
    {
      id: 'mat-pp-white',
      code: 'PPW60',
      name: 'Demo white PP 60 µm / acrylic / glassine',
      caliperUm: um(140),
      pricePerM2Clp: clp(620),
      stockWidthsUm: [um(170_000), um(220_000), um(250_000), um(330_000)],
      active: true,
    },
    {
      id: 'mat-paper',
      code: 'SCP80',
      name: 'Demo semi-gloss paper / permanent / glassine',
      caliperUm: um(150),
      pricePerM2Clp: clp(380),
      stockWidthsUm: [um(220_000), um(330_000)],
      active: true,
    },
  ],
  machines: [
    {
      id: 'press-a',
      name: 'Demo press A (330 mm)',
      maxWebUm: um(330_000),
      minWebUm: um(100_000),
      maxColors: 6,
      gearPitchUm: um(3_175),
      availableTeeth: [64, 72, 80, 88, 96, 104, 112, 120],
      speedMPerMin: 60,
      setupMinPerJob: 30,
      setupMinPerColor: 15,
      hourlyRateClp: clp(38_000),
      active: true,
    },
  ],
  dies: [
    {
      id: 'die-100x50',
      code: 'R100x50-2x5',
      shape: 'rounded_rect',
      widthUm: um(100_000),
      heightUm: um(50_000),
      cornerRadiusUm: um(3_000),
      across: 2,
      around: 5,
      gapAcrossUm: um(3_000),
      gapAroundUm: um(5_880),
      teeth: 88,
      machineId: 'press-a',
      status: 'available',
    },
  ],
  finishes: [
    {
      id: 'fin-uv-gloss',
      code: 'UVG',
      name: 'Demo UV gloss varnish',
      kind: 'varnish',
      costModel: { type: 'per_m2', clpPerM2: clp(45), setupClp: clp(5_000) },
      setupWasteUm: um(5_000_000),
      active: true,
    },
  ],
};
