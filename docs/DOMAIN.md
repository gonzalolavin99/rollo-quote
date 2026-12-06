# Domain formulas with worked examples

Filled task by task (PLAN §10). Every number here is fictitious and doubles as a unit test.

## Units and rounding (RQ-02, ADR-0002)

| Quantity | Internal unit | Example |
|---|---|---|
| Length | integer µm | 50.8 mm → `50 800` µm; gear pitch 1/8" → `3 175` µm |
| Area | integer mm², rounded **up** | 330 mm × 10 km → `3 300 000 000` mm² (3 300 m²) |
| Money | integer CLP | `1 990` |
| Unit price | integer milli-CLP, rounded **up** | 100 000 CLP / 3 000 labels → `33 334` (33,33 CLP) |
| Ratio | basis points | 19 % → `1 900` bp |

### Rounding rules

- Each cost line is rounded **up** to whole CLP once: `⌈a × b / c⌉` computed with BigInt (`mulDivCeil`).
  - Example: 0.001 m² of material at 1 000 CLP/m² = 1 CLP (not 0).
- Taxes (IVA) round **half up**: 1 001 CLP × 19 % = 190.19 → `190`; 50 CLP × 19 % = 9.5 → `10`.
- Totals are sums of already-rounded lines (`sumClp`), never re-rounded.
- Human inputs (mm, %) are converted once at the edge with nearest rounding: 50.1 mm → 50 100 µm even though `50.1 × 1000 = 50099.999…` in floating point.

## Imposition geometry (RQ-04)

Fictitious press A: gear pitch 3.175 mm, max web 330 mm, edge trim 4 mm per side, stock widths 170/220/250/330 mm.

| Step | Formula | Example: die 100 × 50 mm, 2 across × 5 around, 88 teeth, gap across 3 mm |
|---|---|---|
| Repeat | `teeth × gearPitch` | 88 × 3.175 = **279.4 mm** |
| Gap around (display) | `(repeat − around × H) / around` | (279.4 − 250) / 5 = **5.88 mm** |
| Web width | `a × W + (a − 1) × ga + 2 × m` | 200 + 3 + 8 = **211 mm** |
| Stock width | smallest stock ≥ web | **220 mm** |
| Score | `stock × repeat × 1000 / (a × r)` (mm² per 1 000 labels) | 220 × 279.4 × 1000 / 10 = **6 146 800 mm²** (6.15 m²) |

Ties in score are broken by fewer teeth (cheaper die), then fewer across (simpler finishing): the same die with 3 across needs a 314 mm web → 330 mm stock → 330 × 279.4 × 1000 / 15 = 6 146 800 mm², an exact tie, so 2-across wins.

### Matching an existing die (§6.2)

A die is a candidate when shape matches, corner radius (rounded rect) and both sizes are within ±0.5 mm. With `allowRotation`, W and H may be swapped; the delivered winding position then changes by turning the artwork 90° clockwise (top → left → bottom → right): position 1 → 4, 5 → 8. **Convention pending owner validation.** Candidates that match but cannot run are still returned with reasons (`TOO_MANY_COLORS`, `WEB_TOO_WIDE`, `WEB_TOO_NARROW`, `NO_STOCK_WIDTH`, `MACHINE_INACTIVE`).
