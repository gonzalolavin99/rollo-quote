# 0002 — Integer units and a single rounding policy

- Status: Accepted (2026-12)

## Context

Floating point drift (e.g. `0.1 + 0.2`) produces off-by-one-peso totals that differ between machines and make goldens brittle. Areas of long runs in µm² exceed `Number.MAX_SAFE_INTEGER`.

## Decision

- Lengths: integer µm. Areas: integer mm². Money: integer CLP. Unit prices: integer milli-CLP. Ratios: basis points.
- Conversions from human units (mm, %) only at the edges, through `engine/units`.
- Each cost line is rounded **up** to whole CLP exactly once; totals are sums of rounded lines.
- Products that can exceed 2⁵³ use `BigInt` internally.
- Only `engine/units` is allowed to round.

## Consequences

- Every helper throws on non-safe-integer inputs, so a unit mistake fails loudly instead of rounding silently.
- The one irrational formula (roll length, uses π) is computed in float64 and floored once (PLAN §13).
