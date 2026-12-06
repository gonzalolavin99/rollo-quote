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
