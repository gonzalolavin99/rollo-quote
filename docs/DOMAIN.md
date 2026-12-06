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

## New-die proposals (RQ-05)

Same label 100 × 50 mm on press A; settings: gap around 2.5–6 mm, gap across 3 mm, edge trim 4 mm, max 12 across, top 5.

**Around per gear** — `around = ⌊repeat / (H + 2.5)⌋`, accepted if `(repeat − around × H) / around ≤ 6 mm`:

| Teeth | Repeat (mm) | Around | Gap around (mm) | Valid |
|---|---|---|---|---|
| 64 | 203.2 | 3 | 17.73 | ✗ |
| 72 | 228.6 | 4 | 7.15 | ✗ |
| 80 | 254.0 | 4 | 13.50 | ✗ |
| **88** | 279.4 | 5 | 5.88 | ✓ |
| 96 | 304.8 | 5 | 10.96 | ✗ |
| **104** | 330.2 | 6 | 5.03 | ✓ |
| 112 | 355.6 | 6 | 9.27 | ✗ |
| **120** | 381.0 | 7 | 4.43 | ✓ |

**Across** — web 108 / 211 / 314 mm for 1 / 2 / 3 across → stock 170 / 220 / 330 mm; 4 across (417 mm) exceeds the press.

**Scores** (mm² per 1 000 labels, rounded up):

| | 1 across | 2 across | 3 across |
|---|---|---|---|
| 88 t × 5 | 9 499 600 | 6 146 800 | 6 146 800 |
| 104 t × 6 | 9 355 667 | 6 053 667 | 6 053 667 |
| 120 t × 7 | 9 252 858 | **5 987 143** | 5 987 143 |

Top 5 (ties → fewer teeth, then fewer across): 120 t 2×7 · 120 t 3×7 · 104 t 2×6 · 104 t 3×6 · 88 t 2×5.

The gap check uses the exact integer `repeat − around × H ≤ maxGap × around`, never a rounded gap. A 50 × 100 label (tall) has no valid gear straight; with `allowRotation` every proposal is the rotated 100 × 50 layout and the winding position changes 1 → 4.

## Material and waste (RQ-06)

Existing die 100 × 50 mm (2 × 5, repeat 279.4 mm, stock 220 mm), material at 620 CLP/m², 4 colours, no finishes, 10 000 labels. Settings: overs 2 %, setup 30 m/job + 10 m/colour, run waste 3 %, charge by stock width.

| Step | Formula | Value |
|---|---|---|
| Run quantity | ⌈10 000 × 1.02⌉ | 10 200 |
| Revolutions | ⌈10 200 / 10⌉ | 1 020 |
| Good run | 1 020 × 279.4 mm | 284.988 m |
| Setup waste | 30 + 4 × 10 | 70 m |
| Run waste | ⌈284.988 m × 3 %⌉ (µm) | 8.54964 m |
| Total | | 363.53764 m |
| Area | ⌈220 mm × 363 537.64 mm⌉ | 79 978 281 mm² (79.98 m²) |
| **Material cost** | ⌈79.978281 × 620⌉ | **49 587 CLP** |

Each finish adds its own setup waste (demo UV varnish: +5 m). Blank labels (0 colours) pay only the per-job setup.
