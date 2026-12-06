# rollo-quote — Build Plan

> Single source of truth for building `rollo-quote`. Every backlog task (§12) references a section of this file.
> Status: **planning**. Nothing is implemented yet.
> **All prices, customers and materials in this repo are fictitious.** Real business data never goes into the repo, fixtures or screenshots.

---

## 1. Vision

`rollo-quote` is a quoting and job-planning tool for a small **flexographic roll-label printer**. Given a label (size, shape, material, colours, finishes) and a quantity, it:

1. Finds the best way to lay the label out on the press (**imposition**): labels across the web, labels around the die, web width, existing die vs new die.
2. Computes material, waste, plates, ink, press time, finishing and margins → **price per tier** (e.g. 1k / 5k / 10k / 25k labels).
3. Computes the **finished rolls**: core, outer diameter, labels per roll, number of rolls, winding direction.
4. Produces **PDFs**: customer quote, 1:1 dieline proof (with bleed and safe area), production job sheet.
5. Keeps **versioned quotes** so a quote sent last month still shows the numbers it was sent with, even if prices changed.

### Why it matters

Small label printers quote with spreadsheets and experience. Errors are expensive: a wrong web width, forgetting setup waste, or choosing a new die when an existing one fits. The domain math is exact and very testable, which makes it a good engineering project: pure engine, real constraints, verifiable outputs.

### Non-goals (v1)

- No e-commerce, no online payments, no customer portal.
- No integration with accounting or SII invoicing.
- No AI features.
- No colour management / RIP / artwork editing (the proof uses the artwork as an image or a placeholder).

---

## 2. Domain glossary (read this first)

| Term | Meaning |
|---|---|
| **Web** | The continuous strip of label material running through the press. |
| **Across** (`a`) | Number of labels side by side across the web (lanes). |
| **Around** (`r`) | Number of labels along one die revolution. |
| **Gap across / around** (`ga`, `gr`) | Space between labels (matrix that is stripped away). Typical 2–4 mm. |
| **Repeat** | Length of one revolution of the die/cylinder. For gear-driven cylinders: `repeat = teeth × 3.175 mm` (1/8" circular pitch). **Verify the pitch used by the actual press/gears and make it configurable.** |
| **Pitch** | `labelHeight + gapAround`. `r × pitch` must equal the repeat (a die is built so this is exact). |
| **Edge trim / matrix margin** (`m`) | Material left on each side of the web. Typical 3–6 mm. |
| **Web width** | `a × W + (a − 1) × ga + 2 × m`. Must be ≤ machine max web width and ≤ a stock material width. |
| **Die (troquel)** | Rotary or flexible magnetic die with fixed W, H, shape, corner radius, a, r, gaps and teeth. Existing dies cost nothing extra; new dies have a cost and lead time. |
| **Plate (cliché)** | One photopolymer plate per colour. Cost ∝ area (`web width × repeat`). Reprints of an existing job may reuse plates. |
| **Setup waste** | Metres of material spent registering colours and die before the good run (per job + per colour). |
| **Run waste** | Percentage lost during the run (splices, defects). |
| **Core** | Cardboard tube the finished roll is wound on: 25, 40, 76 mm common. |
| **Outer diameter (OD)** | Max roll diameter accepted by the customer's applicator. |
| **Winding position** | 1–8 per the standard unwind chart (outside/inside wound × 4 orientations). Stored and printed on the job sheet. |
| **Tier** | A quantity for which a price is given. |

---

## 3. Users and flows

Single company, few internal users (owner + sales + production).

1. **Sales** creates a quote: picks/creates a customer → enters label spec → engine proposes layouts → chooses one → sets tiers → reviews price breakdown → generates quote PDF → marks as sent.
2. Customer accepts a tier → quote becomes a **job** → production gets a job sheet PDF with layout, die, plates, material, rolls, winding.
3. **Owner** maintains the catalogue (materials, dies, machines, finishes) and the **cost settings** (hourly rates, margins, waste parameters). Changing settings creates a new settings version; existing quotes keep theirs.

---

## 4. Architecture

### 4.1 Stack

| Layer | Choice |
|---|---|
| Language | TypeScript strict everywhere |
| Monorepo | npm workspaces |
| Engine | `packages/engine` — pure functions, zero IO, zero deps |
| PDF | `packages/pdf` — `pdf-lib` (vector drawing, spot colours via separation colour spaces) |
| API | `apps/api` — Fastify + Zod validation + Kysely (typed SQL) + PostgreSQL 15+ + node-pg-migrate (or Kysely migrations) |
| Web | `apps/web` — React 18 + Vite + TanStack Query + React Hook Form + Zod + Tailwind (shadcn/ui optional) |
| Auth | Local users, `argon2` password hashes, httpOnly session cookie, roles `admin` / `sales` / `production` |
| Tests | vitest (engine, pdf, api with a real local Postgres), fast-check, Playwright E2E |
| CI | GitHub Actions with a Postgres service container |

Everything must run **offline** on a laptop: `docker` is optional — a native local Postgres must work (document both).

### 4.2 Layout

```
rollo-quote/
├─ packages/
│  ├─ engine/           # imposition, costing, rolls, die selection — pure
│  │  ├─ src/units.ts   # µm / mm / m, money in integer CLP
│  │  ├─ src/imposition/
│  │  ├─ src/costing/
│  │  ├─ src/rolls/
│  │  ├─ src/dies/
│  │  └─ test/golden/   # golden scenarios (JSON in → JSON out)
│  └─ pdf/              # quote, proof, job sheet
├─ apps/
│  ├─ api/              # Fastify, migrations, seeds (fictitious)
│  └─ web/              # React UI
├─ e2e/                 # Playwright
├─ docs/
│  ├─ PLAN.md
│  ├─ DOMAIN.md         # formulas with worked examples (filled while building)
│  └─ adr/
└─ README.md CONTRIBUTING.md LICENSE
```

### 4.3 Key architectural decisions

1. **Engine is pure and versioned** (`ENGINE_VERSION` constant). Each quote version stores inputs + settings snapshot + engine version + outputs. Re-running an old quote with the stored inputs and engine version must reproduce it.
2. **Units:** lengths in integer **micrometres** internally (no floating drift); money in integer **CLP**; percentages as basis points (1 % = 100 bp). Conversions only at the edges.
3. **Explainable results:** every cost line carries a `formula` string and the inputs used, so the UI and PDF can show *why* a number is what it is.
4. **Infeasibility is a result, not an exception:** `{ feasible: false, reasons: ['WEB_TOO_WIDE', …] }`.

---

## 5. Data model (PostgreSQL)

```
users(id, email, name, password_hash, role, created_at)
customers(id, legal_name, rut, contact_name, email, phone, notes, created_at)      -- fictitious seeds only
materials(id, code, name, face_stock, adhesive, liner, thickness_um, price_per_m2_clp,
          stock_widths_mm int[], active)
machines(id, name, max_web_mm, min_web_mm, max_colors, available_teeth int[],
         speed_m_min, setup_min_per_job, setup_min_per_color, hourly_rate_clp, active)
dies(id, code, shape, width_um, height_um, corner_radius_um, across, around,
     gap_across_um, gap_around_um, teeth, machine_id, status ('available'|'worn'|'retired'), notes)
finishes(id, code, name, kind ('varnish'|'lamination'|'hot_foil'|'cold_foil'|'embossing'),
         cost_model jsonb, setup_waste_m, active)
cost_settings(id, version, created_at, created_by, data jsonb)   -- immutable rows; latest = current
quotes(id, number, customer_id, status ('draft'|'sent'|'accepted'|'rejected'|'expired'),
       current_version, valid_until, created_by, created_at)
quote_versions(id, quote_id, version, engine_version, cost_settings_id,
               input jsonb, result jsonb, created_at)
jobs(id, quote_version_id, tier_qty, status ('planned'|'printing'|'finishing'|'done'),
     due_date, created_at)
audit_log(id, user_id, entity, entity_id, action, diff jsonb, at)
```

Constraints worth testing: unique `dies.code`, unique `(quote_id, version)`, `cost_settings` rows never updated (trigger or app rule), `quotes.number` sequential per year (`2027-0001`).

---

## 6. Engine specification (`packages/engine`)

### 6.1 Input

```ts
interface LabelSpec {
  shape: 'rect' | 'rounded_rect' | 'circle' | 'oval';
  widthMm: number;  heightMm: number;  cornerRadiusMm?: number;
  materialId: string;
  colors: number;               // 0–8 (0 = blank labels)
  finishes: string[];           // finish ids
  bleedMm?: number;             // default from settings (e.g. 1.5)
}
interface RollSpec {
  coreMm: 25 | 40 | 76 | number;
  maxOuterDiameterMm?: number;
  labelsPerRoll?: number;       // requested; may be reduced by OD
  windingPosition: 1|2|3|4|5|6|7|8;
}
interface QuoteInput {
  label: LabelSpec; roll: RollSpec; tiers: number[];
  machineId?: string;           // else engine evaluates all active machines
  reprint?: { reusePlates: boolean; dieId?: string };
}
```

### 6.2 Imposition — existing dies

For each available die on a compatible machine:

- Shape matches; `|die.W − W| ≤ tol` and `|die.H − H| ≤ tol` (tol default 0.5 mm, setting). Rotating the label 90° is allowed only if the artwork orientation allows it (`label.allowRotation`, default false) → winding position changes accordingly (document the mapping).
- Web width with die across and settings margin ≤ machine max web and ≤ some stock material width.
- Produce a `LayoutOption { source: 'existing_die', dieId, across, around, repeatUm, webWidthUm, stockWidthUm, … }`.

### 6.3 Imposition — new die proposals

For each machine and each `teeth` in `machine.available_teeth`:

1. `repeat = teeth × pitch`.
2. `around = floor(repeat / (H + minGapAround))`; skip if 0. Then distribute the remainder: `gapAround = repeat / around − H` (must be within `[minGap, maxGap]`).
3. For `across` from 1 upward while web width ≤ min(machine max, largest stock width): compute web width; choose the smallest stock width ≥ web width.
4. Score each option (lower is better): material m² per 1 000 labels including trim waste to stock width; tie-break by fewer teeth (cheaper die), then fewer across (simpler finishing).
5. Keep the top N (setting, default 5) options.

Edge cases: label taller than max repeat → infeasible `LABEL_TOO_TALL`; label wider than max web → `LABEL_TOO_WIDE`; circle labels use diameter for W and H; very small labels → `across` capped by a setting (`maxAcross`, e.g. 12) because slitting many lanes is impractical.

### 6.4 Material and waste

```
labelsPerRevolution = across × around
revolutions        = ceil(qty / labelsPerRevolution)
goodRunMeters      = revolutions × repeat
setupMeters        = settings.setupWastePerJobM + colors × settings.setupWastePerColorM
                     + Σ finish.setup_waste_m
runWasteMeters     = goodRunMeters × settings.runWasteBp / 10 000
totalMeters        = goodRunMeters + setupMeters + runWasteMeters
materialM2         = totalMeters × stockWidth   (setting: charge stock width or web width)
materialCost       = ceil(materialM2 × material.price_per_m2)
```

### 6.5 Plates, ink, press, finishing

```
plateAreaCm2   = (webWidth + plateMargin) × (repeat) per colour
plateCost      = reprint.reusePlates ? 0 : colors × plateAreaCm2 × settings.plateCostPerCm2
inkCost        = colors × goodRunM2 × settings.inkCostPerM2PerColor       (coverage factor setting)
pressMinutes   = machine.setup_min_per_job + colors × machine.setup_min_per_color
                 + totalMeters / machine.speed_m_min
pressCost      = ceil(pressMinutes / 60 × machine.hourly_rate)
finishingCost  = Σ finish cost models (per m², per m, fixed setup)
rewindCost     = rolls × settings.costPerRoll + coreCost × rolls
newDieCost     = option.source === 'new_die' ? dieCostModel(W, H, across, around, shape) : 0
```

`dieCostModel` is a setting: base + per cavity + per cm of cutting edge (perimeter × cavities). Perimeter formulas per shape (rounded rect, circle, oval — Ramanujan approximation for ellipse perimeter, documented).

### 6.6 Price

```
costTotal   = material + plates + ink + press + finishing + rewind + (die if charged in price)
price       = costTotal × (1 + marginBp/10 000), with marginBp by tier (setting table)
priceTotal  = max(price, settings.minimumOrderClp)
unitPrice   = priceTotal / qty   → shown with 2 decimals; total rounded up to settings.roundToClp (e.g. 100)
iva         = round(priceTotal × 0.19)   (rate in settings)
```

New die cost is configurable as: included in the price, or shown as a separate one-off line (default: separate line, so tiers stay comparable).

### 6.7 Rolls

```
thickness t (µm) from material
lengthPerRoll(D, d) = π × (D² − d²) / (4 × t)          (D = OD, d = core OD; verify core wall thickness setting)
labelsPerRollMax    = floor(lengthPerRoll / pitch)
labelsPerRoll       = min(requested ?? ∞, labelsPerRollMax)
rolls               = ceil(qty / labelsPerRoll)          (each lane yields rolls in parallel)
```

Edge cases: requested labels per roll exceeds OD limit → reduce and add a warning `OD_LIMIT_REDUCED_LABELS_PER_ROLL`; quantity smaller than one roll; `across > 1` means lanes are slit into separate rolls; final roll is a partial roll (show it).

### 6.8 Output

```ts
interface QuoteResult {
  engineVersion: string;
  options: Array<{
    layout: LayoutOption;
    feasible: boolean; reasons: string[]; warnings: string[];
    tiers: Array<{
      qty: number; meters: {...}; costLines: CostLine[]; priceTotal: number; unitPrice: number; iva: number;
      rolls: { labelsPerRoll: number; rolls: number; lastRollLabels: number; odMm: number };
    }>;
  }>;
  recommended: number;   // index of the cheapest feasible option at the middle tier
}
interface CostLine { key: string; amountClp: number; formula: string; inputs: Record<string, number|string> }
```

---

## 7. PDFs (`packages/pdf`)

| PDF | Content | Checks |
|---|---|---|
| Quote | Company header (fictitious), customer, spec, tier table, new-die line, validity, terms | Text extractable (pdfjs), totals equal engine output |
| Proof (dieline) | Page size = label + bleed + slug area at **1:1**; die line as **separation colour "CutContour"** (overprint, 0.25 pt); bleed box and trim box set; safe-area guide in a non-printing layer/colour; artwork image placed or a placeholder; info block (size, material, colours, winding position diagram) | `qpdf --check` passes; TrimBox size equals label size in pt (1 mm = 72/25.4 pt) ± 0.01; separation colour present |
| Job sheet | Layout drawing to scale (web with lanes, gaps, margins, repeat), die code or "NEW DIE", plates, material + stock width, metres, rolls, core, OD, winding diagram, due date | Drawing dimensions computed from engine values (tested via the geometry model, not pixels) |

Winding diagrams for positions 1–8 are drawn as vector glyphs (own drawing, no copied artwork).

---

## 8. API (`apps/api`)

REST, JSON, Zod-validated, OpenAPI generated from schemas.

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/login`, `/auth/logout`; GET `/auth/me` | session cookie |
| CRUD | `/materials`, `/machines`, `/dies`, `/finishes`, `/customers` | admin for catalogue; sales for customers |
| GET/POST | `/settings` | POST creates a new immutable version |
| POST | `/quotes/preview` | runs engine, does not persist |
| POST | `/quotes` | creates quote + version 1 |
| POST | `/quotes/:id/versions` | new version (re-run with current settings or edited input) |
| POST | `/quotes/:id/status` | transitions validated (draft→sent→accepted/rejected; sent→expired by job) |
| GET | `/quotes/:id/versions/:v/pdf/{quote,proof}` | streams PDF |
| POST | `/quotes/:id/accept` | `{ tierQty }` → creates job |
| GET | `/jobs`, `/jobs/:id/pdf` | job sheet |

Rules: role checks on every route; RUT validated (mod 11); money as integers; pagination on lists; audit log on catalogue/settings/status changes; quote expiry computed on read (no cron needed for v1).

---

## 9. Web UI (`apps/web`)

Screens: Login · Quotes list (filters by status/customer/date) · **Quote builder** (spec form → layout options cards with mini web drawing, cost breakdown with formulas on hover, tiers table, warnings) · Quote detail (versions timeline, diff between versions, PDFs, status actions) · Jobs board (by status) · Catalogue (materials, dies, machines, finishes) · Settings (versioned, read-only history).

UX details: unit inputs in mm with live validation; engine runs on `/quotes/preview` with debounce; clear empty/error/infeasible states; Spanish UI strings (i18n-ready keys), CLP formatting.

---

## 10. Testing and quality bar

| Layer | Tests |
|---|---|
| Engine unit | Every formula in §6 with hand-computed examples (also written in `docs/DOMAIN.md`). |
| Engine golden | ≥ 30 scenarios `test/golden/<name>.input.json` → `.expected.json` covering: existing die hit, no die fits, new die options, rotation, reprint with plates, 0 colours, many colours, finishes, OD limits, minimum order, tiny and huge quantities, infeasible cases. Expected files are reviewed by the owner; changing one requires a PR note explaining why. |
| Engine property | fast-check: total price non-decreasing with qty; unit price non-increasing with qty (same option, margins held constant); meters ≥ good-run meters; web width ≤ machine max when feasible; rolls × labelsPerRoll ≥ qty. |
| PDF | `qpdf --check`; pdfjs parse: page/trim box sizes, presence of "CutContour", totals text. |
| API | Integration tests against a real local Postgres (test DB created per run, migrations applied); auth/role matrix; status transitions; versioning immutability. |
| E2E | Playwright: login → create quote → pick option → set tiers → generate PDFs → accept tier → job appears. |
| Quality | `npm run lint`, `typecheck`, coverage ≥ 90 % on engine, CI green. |

---

## 11. Milestones

| # | Milestone | Done when |
|---|---|---|
| M0 | Scaffold | Workspaces, CI with Postgres, lint/typecheck/test |
| M1 | Engine core | Units, imposition (existing + new dies), material/waste, golden harness |
| M2 | Engine complete | Costing, price, rolls, die cost, property tests, ≥ 30 golden |
| M3 | API | Schema, migrations, fictitious seeds, auth, catalogue, quotes with versions |
| M4 | PDFs | Quote, proof, job sheet with checks |
| M5 | Web | All screens in §9 |
| M6 | E2E + polish | Playwright flow, docs, demo seed, screenshots (fictitious data) |

---

## 12. Backlog (ready for the agent factory)

One task = one PR titled `RQ-xx: …`, with tests, CI green, dependencies merged first.

| ID | Task | Depends | Acceptance criteria |
|---|---|---|---|
| RQ-01 | Monorepo scaffold (workspaces, TS strict, ESLint, Prettier, vitest), CI with Postgres service | — | All scripts pass in CI |
| RQ-02 | `engine/units`: µm/mm/m, CLP ints, bp; safe rounding helpers | RQ-01 | Unit tests incl. rounding edge cases |
| RQ-03 | Engine types (§6.1, §6.8) + settings schema (Zod) with documented defaults | RQ-02 | Types exported; default settings fixture (fictitious values) |
| RQ-04 | Existing-die matching (§6.2) | RQ-03 | Tolerance, rotation, machine compatibility tests |
| RQ-05 | New-die proposals (§6.3) | RQ-03 | Gap distribution, across loop, scoring, infeasible reasons |
| RQ-06 | Material & waste (§6.4) | RQ-04 | Hand-computed examples in DOMAIN.md + tests |
| RQ-07 | Golden test harness (load, run, diff with readable output) + first 10 scenarios | RQ-06 | `npm test` runs goldens |
| RQ-08 | Plates, ink, press, finishing, rewind (§6.5) | RQ-06 | Each with formula + inputs in CostLine |
| RQ-09 | Die cost model incl. ellipse perimeter | RQ-05 | Shape perimeter tests |
| RQ-10 | Price, margins by tier, minimum order, rounding, IVA (§6.6) | RQ-08 | Tests incl. minimum-order kick-in |
| RQ-11 | Rolls (§6.7) | RQ-06 | OD limit, partial roll, multi-lane tests |
| RQ-12 | `quote()` orchestration + recommendation + 20 more golden scenarios | RQ-09..11 | ≥ 30 goldens pass |
| RQ-13 | Property tests (§10) | RQ-12 | fast-check suites green with ≥ 500 runs |
| RQ-14 | DB schema + migrations + fictitious seeds | RQ-01 | Migrate up/down on empty DB; seeds load |
| RQ-15 | API skeleton: Fastify, Zod, error format, OpenAPI, health | RQ-14 | Integration test harness with test DB |
| RQ-16 | Auth + roles | RQ-15 | Role matrix tests |
| RQ-17 | Catalogue CRUD + audit log | RQ-16 | Validation + permission tests |
| RQ-18 | Versioned settings | RQ-16 | Immutability test |
| RQ-19 | Quotes: preview, create, versions, status machine, accept → job | RQ-12, RQ-18 | Reproducibility test (stored version re-run = same result) |
| RQ-20 | PDF: quote | RQ-12 | pdfjs text checks |
| RQ-21 | PDF: proof with CutContour, bleed/trim boxes | RQ-12 | qpdf + box size checks |
| RQ-22 | PDF: job sheet with layout drawing and winding diagrams | RQ-12 | Geometry model tests |
| RQ-23 | PDF endpoints | RQ-19..22 | Streams with correct headers |
| RQ-24 | Web scaffold: routing, auth, API client, layout, i18n keys | RQ-16 | Login works against API |
| RQ-25 | Quote builder screen | RQ-19, RQ-24 | Live preview, options, breakdown, tiers |
| RQ-26 | Quote detail: versions, diff, PDFs, status actions | RQ-25 | — |
| RQ-27 | Jobs board + catalogue + settings screens | RQ-24 | — |
| RQ-28 | Playwright E2E main flow | RQ-26, RQ-27 | Green in CI |
| RQ-29 | Demo seed + README screenshots (fictitious) + DOMAIN.md complete | RQ-28 | — |

### Later ideas

- Reprint flow from a past job (copies spec, reuses die/plates).
- Capacity planning / press scheduling (see a separate project idea).
- Price in UF option, using `chile-kit` for UF/IVA/RUT/CLP once published.
- Import existing die list from CSV.

---

## 13. Risks and open questions

| Item | Note |
|---|---|
| Real business data | Never commit real prices, customers, die lists or quotes. Seeds and goldens are invented. |
| Domain constants (pitch, margins, waste, core wall) | All settings, not constants. Owner validates defaults. |
| Golden expectations | Must be computed independently (by hand/spreadsheet) and reviewed — the engine must not generate its own expectations. |
| PDF spot colours in pdf-lib | Spike early (RQ-21) to confirm Separation colour space support; fallback: write the colour space dictionary manually. |
| chile-kit dependency | Until published, keep tiny local helpers for RUT/CLP behind an interface to swap later. |
