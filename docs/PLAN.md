# rollo-quote — Build Plan

> Single source of truth for building `rollo-quote`. Every backlog task (§12) references a section of this file.
> Status: **revision 2** (December 2026). Revision 1 was reviewed role by role in [`reviews/2026-12-plan-review.md`](reviews/2026-12-plan-review.md); finding ids (e.g. `D2`, `A1`) are cited where they changed this plan.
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

### Success metrics

- A standard quote (existing die, 3 tiers) takes **< 3 minutes** from spec to PDF.
- **100 %** of stored quote versions re-render identical numbers (reproducibility).
- Engine prices match the owner's reference spreadsheet within **1 CLP** on every golden scenario.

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
| **Gear pitch** (`gearPitchUm`) | Circular pitch of the press gears. Common value 1/8" = 3 175 µm. **Setting per machine**, never a constant. |
| **Repeat** (`repeatUm`) | Length of one revolution of the die/cylinder: `repeat = teeth × gearPitch`. |
| **Label pitch** (`labelPitchUm`) | `labelHeight + gapAround` = `repeat / around`. Never stored as a rounded number: compute from `repeatUm` and `around` (integers) to avoid drift (D1, A4). |
| **Edge trim / matrix margin** (`m`) | Material left on each side of the web. Typical 3–6 mm. |
| **Web width** | `a × W + (a − 1) × ga + 2 × m`. Must be ≤ machine max web width and ≤ a stock material width. |
| **Die (troquel)** | Rotary or flexible magnetic die with fixed W, H, shape, corner radius, a, r, gaps and teeth. Existing dies cost nothing extra; new dies have a cost and lead time. |
| **Plate (cliché)** | One photopolymer plate per colour. Cost ∝ area (`web width × repeat`). Reprints of an existing job may reuse plates. |
| **Setup waste** | Metres of material spent registering colours and die before the good run (per job + per colour). |
| **Run waste** | Percentage lost during the run (splices, defects). |
| **Core** | Cardboard tube the finished roll is wound on: 25, 40, 76 mm **inner** diameter common. Core outer diameter = ID + 2 × wall (D3). |
| **Caliper** | Total thickness of the laminate (face + adhesive + liner) — what actually winds onto the roll (D3). |
| **Overs / unders** | Delivered-quantity tolerance agreed with the customer (e.g. ±10 %). Production aims slightly over (P3). |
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
| Runtime | **Node 24 LTS** (Node 20 is EOL since April 2026 — O1), pinned in `.nvmrc` and `engines` |
| Engine | `packages/engine` — pure functions, zero IO, **zero runtime deps** |
| Contracts | `packages/contracts` — Zod 4 schemas for API payloads, settings and catalogue; shared by API and web (A2, F2) |
| PDF | `packages/pdf` — `pdf-lib` (vector drawing, spot colours via separation colour spaces); clock injected (Q3) |
| API | `apps/api` — Fastify 5 + Zod (via contracts) + Kysely (typed SQL) + PostgreSQL 17 + Kysely migrations |
| Web | `apps/web` — React 19 + Vite + TanStack Query + React Hook Form + Tailwind 4 (shadcn/ui optional) |
| Auth | Local users, `argon2id` hashes, httpOnly `SameSite=Lax` session cookie backed by a `sessions` table, roles `admin` / `sales` / `production` |
| Tests | vitest (engine, pdf, api with a real local Postgres), fast-check, Playwright E2E + axe |
| Tooling | TypeScript 6 strict (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), ESLint 10 flat config + typescript-eslint, Prettier |
| CI | GitHub Actions: lint · typecheck · test · coverage; Postgres service from RQ-14 (O5) |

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
│  ├─ contracts/        # Zod schemas shared by api + web
│  └─ pdf/              # quote, proof, job sheet
├─ apps/
│  ├─ api/              # Fastify, migrations, seeds (fictitious)
│  └─ web/              # React UI
├─ e2e/                 # Playwright
├─ docs/
│  ├─ PLAN.md
│  ├─ DOMAIN.md         # formulas with worked examples (filled while building)
│  ├─ adr/              # 0001 pure engine · 0002 integer units · 0003 context snapshot · 0004 contracts package
│  └─ reviews/
└─ README.md CONTRIBUTING.md LICENSE
```

### 4.3 Key architectural decisions

1. **Engine is pure and versioned** (`ENGINE_VERSION` constant). It never reads the DB: it receives `quote(input, context)` where `EngineContext` carries the catalogue subset it needs (materials, machines, dies, finishes) and the settings (A1).
2. **Reproducibility by snapshot.** Each quote version stores `input` + `context` snapshot + `engineVersion` + `result`. The stored `result` is the **source of truth** for what was sent. While `ENGINE_VERSION` is unchanged, re-running `input` + `context` must reproduce `result` byte for byte (a regression check). Any intentional numeric change bumps `ENGINE_VERSION` and updates the affected goldens with a justification (A3).
3. **Units:** lengths in integer **micrometres**; areas in integer **mm²**; money in integer **CLP**; unit prices in integer **milli-CLP**; percentages as basis points (1 % = 100 bp). Conversions only at the edges.
4. **Rounding policy** (A4): every cost line is rounded **up** (`ceil`) to whole CLP exactly once, at the end of its own computation; totals are sums of rounded lines; any product that can exceed 2⁵³ is computed with `BigInt`. Rounding helpers live in `engine/units` and are the only place allowed to round.
5. **Explainable results:** every cost line carries a `formula` string and the inputs used, so the UI and PDF can show *why* a number is what it is.
6. **Infeasibility is a result, not an exception:** `{ feasible: false, reasons: ['WEB_TOO_WIDE', …] }`.

---

## 5. Data model (PostgreSQL)

Types: ids `uuid`; money `bigint` (CLP); lengths `int` (µm); times `timestamptz`. Catalogue rows are never hard-deleted (`active = false`) so snapshots and FKs stay valid (B3, A1).

```
users(id, email unique, name, password_hash, role, active, created_at)
sessions(id, user_id, token_hash, created_at, expires_at, last_seen_at, ip, user_agent)   -- B2
company_profile(id, legal_name, rut, address, phone, email, logo, quote_terms, updated_at) -- P5, single row
customers(id, legal_name, rut unique null, contact_name, email, phone, notes, created_at)  -- fictitious seeds only
materials(id, code unique, name, face_stock, adhesive, liner, caliper_um, price_per_m2_clp,
          stock_widths_um int[], active)
machines(id, name, max_web_um, min_web_um, max_colors, gear_pitch_um, available_teeth int[],
         speed_m_min, setup_min_per_job, setup_min_per_color, hourly_rate_clp, active)
dies(id, code, shape, width_um, height_um, corner_radius_um, across, around,
     gap_across_um, gap_around_um, teeth, machine_id, status ('available'|'worn'|'retired'), notes)
finishes(id, code, name, kind ('varnish'|'lamination'|'hot_foil'|'cold_foil'|'embossing'),
         cost_model jsonb, setup_waste_m, active)
cost_settings(id, version, created_at, created_by, data jsonb)   -- immutable rows; latest = current
quote_counters(year int primary key, last int)                   -- B1
quotes(id, number unique, customer_id, status ('draft'|'sent'|'accepted'|'rejected'),
       current_version, valid_until date, created_by, created_at)
quote_versions(id, quote_id, version, engine_version, cost_settings_id,
               input jsonb, context jsonb, result jsonb, created_by, created_at)   -- A1
jobs(id, quote_version_id, option_index, tier_qty, status ('planned'|'printing'|'finishing'|'done'),
     due_date, created_at)                                                        -- B4
audit_log(id, user_id, entity, entity_id, action, diff jsonb, at)
```

Constraints worth testing: unique `dies.code`, unique `(quote_id, version)`; `cost_settings` and `quote_versions` rows never updated (DB trigger raising on `UPDATE`); `quotes.number` = `YYYY-NNNN`, allocated with `UPDATE quote_counters SET last = last + 1 WHERE year = $1 RETURNING last` inside the creating transaction, year taken in `America/Santiago` (B1). `expired` is **not** stored: `effectiveStatus = status = 'sent' && today > valid_until ? 'expired' : status` (B6). `finishes.cost_model` validated by a Zod discriminated union on write (B5).

---

## 6. Engine specification (`packages/engine`)

### 6.1 Input

```ts
// Input crosses the API boundary in mm (human units); the engine converts to µm once.
interface LabelSpec {
  shape: 'rect' | 'rounded_rect' | 'circle' | 'oval';
  widthMm: number;  heightMm: number;  cornerRadiusMm?: number;
  allowRotation?: boolean;      // default false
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
// Everything the engine may read. Snapshotted into quote_versions.context (A1).
interface EngineContext {
  settings: CostSettings;
  materials: Material[]; machines: Machine[]; dies: Die[]; finishes: Finish[];
}
declare function quote(input: QuoteInput, context: EngineContext): QuoteResult;
```

### 6.2 Imposition — existing dies

For each available die on a compatible machine:

- Shape matches; `|die.W − W| ≤ tol` and `|die.H − H| ≤ tol` (tol default 0.5 mm, setting). Rotating the label 90° is allowed only if the artwork orientation allows it (`label.allowRotation`, default false) → winding position changes accordingly (document the mapping).
- Web width with die across and settings margin ≤ machine max web and ≤ some stock material width.
- Produce a `LayoutOption { source: 'existing_die', dieId, across, around, repeatUm, webWidthUm, stockWidthUm, … }`.

### 6.3 Imposition — new die proposals

For each machine and each `teeth` in `machine.available_teeth`:

1. `repeatUm = teeth × machine.gearPitchUm` (integer).
2. `around = floor(repeatUm / (H + minGapAroundUm))`; skip if 0. The remainder is distributed: `gapAroundUm = repeatUm / around − H`, kept as the exact rational `(repeatUm − around × H) / around` and checked against `[minGapAroundUm, maxGapAroundUm]`; displayed rounded to 0.01 mm (D1, A4).
3. Gap across is `settings.minGapAcrossUm` (D4). For `across` from 1 upward while web width ≤ min(machine max, largest stock width): compute web width; reject if `< machine.minWebUm`; choose the smallest stock width ≥ web width.
4. Score each option (lower is better): material m² per 1 000 labels including trim waste to stock width; tie-break by fewer teeth (cheaper die), then fewer across (simpler finishing).
5. Keep the top N (setting, default 5) options.

Edge cases: label taller than max repeat → infeasible `LABEL_TOO_TALL`; label wider than max web → `LABEL_TOO_WIDE`; circle labels use diameter for W and H; very small labels → `across` capped by a setting (`maxAcross`, e.g. 12) because slitting many lanes is impractical.

### 6.4 Material and waste

```
runQty             = ceil(qty × (10 000 + settings.oversBp) / 10 000)       (P3)
labelsPerRevolution = across × around
revolutions        = ceil(runQty / labelsPerRevolution)
goodRunMeters      = revolutions × repeat
setupMeters        = settings.setupWastePerJobM + colors × settings.setupWastePerColorM
                     + Σ finish.setup_waste_m
runWasteMeters     = goodRunMeters × settings.runWasteBp / 10 000
totalMeters        = goodRunMeters + setupMeters + runWasteMeters
materialMm2        = totalMeters × chargedWidth   (setting: charge stock width or web width; mm², integer)
materialCost       = ceilDiv(materialMm2 × material.price_per_m2, 1 000 000)   (BigInt product)
```

### 6.5 Plates, ink, press, finishing

```
plateWidth     = across × (W + 2·bleed) + (across − 1) × ga + 2 × settings.plateMargin   (D5)
plateAreaCm2   = plateWidth × (repeat + 2 × settings.plateMargin) per colour
plateCost      = reprint.reusePlates ? 0 : colors × plateAreaCm2 × settings.plateCostPerCm2
printedM2      = revolutions × across × around × labelAreaMm2 / 10⁶                      (D6)
inkCost        = colors × printedM2 × settings.inkCoverageBp/10 000 × settings.inkCostPerM2PerColor
pressMinutes   = machine.setup_min_per_job + colors × machine.setup_min_per_color
                 + totalMeters / machine.speed_m_min
pressCost      = ceil(pressMinutes / 60 × machine.hourly_rate)
finishingCost  = Σ finish cost models (per m², per m, fixed setup)
rewindCost     = rolls × (settings.costPerRoll + settings.coreCost[coreMm])
newDieCost     = option.source === 'new_die' ? dieCostModel(W, H, across, around, shape) : 0
```

`dieCostModel` is a setting: base + per cavity + per cm of cutting edge (perimeter × cavities). Perimeter formulas per shape (rounded rect, circle, oval — Ramanujan approximation for ellipse perimeter, documented).

### 6.6 Price

```
costTotal   = material + plates + ink + press + finishing + rewind + (die if charged in price)
price       = pricingMode === 'markup'
                ? costTotal × (10 000 + bp) / 10 000          (bp by tier, setting table)
                : costTotal × 10 000 / (10 000 − bp)          (margin on price; bp < 10 000)   (P2)
priceTotal  = roundUpTo(max(price, settings.minimumOrderClp), settings.roundToClp)   (e.g. 100)
unitPriceMilliClp = ceilDiv(priceTotal × 1 000, qty)          → displayed with 2 decimals
iva         = roundHalfUp(priceTotal × settings.ivaBp / 10 000)   (ivaBp = 1 900, with effective date — L2)
```

The breakdown always shows both **markup** and **margin** percentages actually achieved, whichever mode is configured.

New die cost is configurable as: included in the price, or shown as a separate one-off line (default: separate line, so tiers stay comparable).

### 6.7 Rolls

```
t                   = material.caliper_um                          (full laminate — D3)
d                   = coreMm × 1000 + 2 × settings.coreWallUm      (core OUTER diameter — D3)
lengthPerRoll(D, d) = π × (D² − d²) / (4 × t)                       (D = max OD)
labelsPerRollMax    = floor(lengthPerRoll × around / repeat)       (i.e. / labelPitch, exact)
labelsPerRoll       = min(requested ?? ∞, labelsPerRollMax)
labelsPerLane       = ceil(runQty / across)                         (D2)
rollsPerLane        = ceil(labelsPerLane / labelsPerRoll)
rolls               = across × rollsPerLane
lastRollLabels      = labelsPerLane − (rollsPerLane − 1) × labelsPerRoll
odMm                = actual OD of a full roll, from the inverse formula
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
      qty: number; meters: {...}; costLines: CostLine[]; priceTotal: number; unitPriceMilliClp: number; iva: number;
      rolls: { labelsPerRoll: number; labelsPerLane: number; rollsPerLane: number; rolls: number; lastRollLabels: number; odMm: number };
    }>;
  }>;
  recommended: number | null;   // feasible option with the lowest Σ tier priceTotal; tie → lower score; null if none (A5)
}
interface CostLine { key: string; amountClp: number; formula: string; inputs: Record<string, number|string> }
```

Every `reasons` / `warnings` entry is a stable machine code (`WEB_TOO_WIDE`, `OD_LIMIT_REDUCED_LABELS_PER_ROLL`, …) listed in `engine/src/codes.ts`; the UI and PDFs translate them.

---

## 7. PDFs (`packages/pdf`)

| PDF | Content | Checks |
|---|---|---|
| Quote | Company header (fictitious), customer, spec, tier table, new-die line, validity, terms | Text extractable (pdfjs), totals equal engine output |
| Proof (dieline) | Page size = label + bleed + slug area at **1:1**; die line as **separation colour "CutContour"** (overprint, 0.25 pt); bleed box and trim box set; safe-area guide in a non-printing layer/colour; artwork image placed or a placeholder; info block (size, material, colours, winding position diagram) | `qpdf --check` passes; TrimBox size equals label size in pt (1 mm = 72/25.4 pt) ± 0.01; separation colour present |
| Job sheet | Layout drawing to scale (web with lanes, gaps, margins, repeat), die code or "NEW DIE", plates, material + stock width, metres, rolls, core, OD, winding diagram, due date | Drawing dimensions computed from engine values (tested via the geometry model, not pixels) |

Winding diagrams for positions 1–8 are drawn as vector glyphs (own drawing, no copied artwork).

All generators take `{ now: Date }` (or a fixed `CreationDate`) so the same input yields the **same bytes** — required for snapshot tests (Q3). The quote PDF prints the overs/unders tolerance in its terms (P3) and the company header from `company_profile` (P5). PDF tests build from **fixture** `QuoteResult` JSON, so they do not wait for the full engine (M1).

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

Security (S1–S3): every mutating request must carry an `Origin` matching the app origin (CSRF); session cookie `HttpOnly; Secure; SameSite=Lax`; session token stored hashed; login rate-limited per IP and per email with uniform error messages; `@fastify/helmet` headers; CORS disabled (same-origin SPA served by the reverse proxy); request body size limits; errors never leak stack traces. Error format: `{ error: { code, message, details? } }`.

---

## 9. Web UI (`apps/web`)

Screens: Login · Quotes list (filters by status/customer/date) · **Quote builder** (spec form → layout options cards with mini web drawing, cost breakdown with formulas on hover, tiers table, warnings) · Quote detail (versions timeline, diff between versions, PDFs, status actions) · Jobs board (by status) · Catalogue (materials, dies, machines, finishes) · Settings (versioned, read-only history).

UX details: unit inputs in mm with live validation; engine runs on `/quotes/preview` with debounce; clear empty/error/infeasible states; Spanish UI strings (i18n-ready keys), CLP formatting (`es-CL`). Accessibility: WCAG 2.2 AA basics — labelled inputs, full keyboard use, visible focus, contrast; checked with axe in E2E (F3). Company profile screen (P5). Low-fi wireframes of the quote builder are reviewed with the owner before RQ-25 (F4).

---

## 10. Testing and quality bar

| Layer | Tests |
|---|---|
| Engine unit | Every formula in §6 with hand-computed examples (also written in `docs/DOMAIN.md`). |
| Engine golden | ≥ 30 scenarios `test/golden/<name>.input.json` (+ context) → `.expected.json` covering: existing die hit, no die fits, new die options, rotation, reprint with plates, 0 colours, many colours, finishes, OD limits, multi-lane rolls, overs, minimum order, markup vs margin, tiny and huge quantities, infeasible cases. Expected values come from the **reference spreadsheet** `docs/golden-calculator.ods` (fictitious data), each golden citing its sheet row (Q2). Changing one requires a PR note explaining why. |
| Engine property | fast-check (same option, same margin bp): total price non-decreasing with qty; **bounded** unit price: `unit(q2) ≤ unit(q1) + maxStepCost / q2` for `q2 ≥ q1`, and `unit(q2) ≤ unit(q1)` for `q2 ≥ 2·q1` (Q1 — strict monotonicity is false at revolution/roll boundaries); meters ≥ good-run meters; web width ≤ machine max when feasible; `rolls × labelsPerRoll ≥ runQty`; `Σ cost lines = costTotal`. |
| PDF | `qpdf --check` (installed in CI with apt — Q4); pdfjs parse: page/trim box sizes, presence of "CutContour", totals text; same input → same bytes. |
| API | Integration tests against a real local Postgres (test DB created per run, migrations applied); auth/role matrix; status transitions; versioning immutability. |
| E2E | Playwright: login → create quote → pick option → set tiers → generate PDFs → accept tier → job appears; axe scan on each screen. |
| Security | Auth/CSRF/rate-limit tests in API suite; `npm audit --omit=dev` in CI (fails on high). |
| Quality | `npm run lint`, `typecheck`, coverage ≥ 90 % lines/branches on engine, CI green. |

---

## 11. Milestones

| # | Milestone | Done when |
|---|---|---|
| M0 | Scaffold | Workspaces, CI, lint/typecheck/test, ADRs, repo hygiene |
| M1 | Engine core | Units, imposition (existing + new dies), material/waste, golden harness |
| **M1.5** | **Walking skeleton + domain validation** | `/quotes/preview` behind a bare form, deployed locally; **owner session** validates layouts and metres against the reference spreadsheet; goldens frozen after sign-off (P1) |
| M2 | Engine complete | Costing, price, rolls, die cost, property tests, ≥ 30 golden |
| M3 | API | Schema, migrations, fictitious seeds, auth, catalogue, quotes with versions |
| M4 | PDFs | Quote, proof, job sheet with checks (can run in parallel with M3 — M1) |
| M5 | Web | All screens in §9 |
| M6 | E2E + ops | Playwright flow, deployment, backups, docs, demo seed, screenshots (fictitious data) |

---

## 12. Backlog (ready for the agent factory)

One task = one PR titled `RQ-xx: …`, with tests, CI green, dependencies merged first.

| ID | Task | Depends | Acceptance criteria |
|---|---|---|---|
| ✅ RQ-01 | Monorepo scaffold (workspaces, TS strict, ESLint, Prettier, vitest), CI, PR/issue templates, CODEOWNERS, Dependabot, ADRs 0001–0004 | — | All scripts pass in CI |
| ✅ RQ-02 | `engine/units`: µm/mm/m, CLP ints, bp; safe rounding helpers | RQ-01 | Unit tests incl. rounding edge cases |
| ✅ RQ-03 | Engine types (§6.1, §6.8), `EngineContext`, reason/warning codes, default settings fixture (fictitious values) — **no Zod in engine** | RQ-02 | Types exported; fixture typechecks |
| ✅ RQ-04 | Existing-die matching (§6.2) | RQ-03 | Tolerance, rotation, machine compatibility tests |
| ✅ RQ-05 | New-die proposals (§6.3) | RQ-03 | Gap distribution, across loop, scoring, infeasible reasons |
| ✅ RQ-06 | Material & waste (§6.4) incl. overs | RQ-03 | Hand-computed examples in DOMAIN.md + tests |
| RQ-07 | Golden test harness (load, run, diff with readable output) + first 10 scenarios | RQ-06 | `npm test` runs goldens |
| RQ-08 | Plates, ink, press, finishing, rewind (§6.5) | RQ-06 | Each with formula + inputs in CostLine |
| RQ-09 | Die cost model incl. ellipse perimeter | RQ-05 | Shape perimeter tests |
| RQ-10 | Price, margins by tier, minimum order, rounding, IVA (§6.6) | RQ-08 | Tests incl. minimum-order kick-in |
| RQ-11 | Rolls (§6.7) | RQ-03 | OD limit, partial roll, multi-lane tests |
| RQ-12 | `quote()` orchestration + recommendation + 20 more golden scenarios | RQ-09..11 | ≥ 30 goldens pass |
| RQ-13 | Property tests (§10) | RQ-12 | fast-check suites green with ≥ 500 runs |
| RQ-14 | DB schema + migrations + fictitious seeds; Postgres service added to CI | RQ-01 | Migrate up/down on empty DB; seeds load; immutability triggers tested |
| RQ-15 | API skeleton: Fastify, Zod, error format, OpenAPI, health | RQ-14 | Integration test harness with test DB |
| RQ-16 | Auth + roles + sessions + CSRF origin check + login rate limit | RQ-15 | Role matrix, CSRF and rate-limit tests |
| RQ-17 | Catalogue CRUD + audit log | RQ-16 | Validation + permission tests |
| RQ-18 | Versioned settings | RQ-16 | Immutability test |
| RQ-19 | Quotes: preview, create, versions, status machine, accept → job | RQ-12, RQ-18 | Reproducibility test (stored version re-run = same result) |
| RQ-20 | PDF: quote | RQ-03 | pdfjs text checks (fixture results) |
| RQ-21 | PDF: proof with CutContour, bleed/trim boxes — **spike first** | RQ-03 | qpdf + box size checks |
| RQ-22 | PDF: job sheet with layout drawing and winding diagrams | RQ-03 | Geometry model tests |
| RQ-23 | PDF endpoints | RQ-19..22 | Streams with correct headers |
| RQ-24 | Web scaffold: routing, auth, API client from contracts, layout, i18n keys | RQ-16, RQ-30 | Login works against API |
| RQ-25 | Quote builder screen | RQ-19, RQ-24 | Live preview, options, breakdown, tiers |
| RQ-26 | Quote detail: versions, diff, PDFs, status actions | RQ-25 | — |
| RQ-27 | Jobs board + catalogue + settings screens | RQ-24 | — |
| RQ-28 | Playwright E2E main flow | RQ-26, RQ-27 | Green in CI |
| RQ-29 | Demo seed + README screenshots (fictitious) + DOMAIN.md complete | RQ-28 | — |
| RQ-30 | `packages/contracts`: Zod schemas for settings, catalogue, quote input; type-equality test vs engine types | RQ-03 | `expectTypeOf` tests pass |
| RQ-31 | Walking skeleton: `/quotes/preview` + bare HTML form (M1.5) | RQ-06, RQ-30 | Owner can run a preview locally |
| RQ-32 | Reference spreadsheet `docs/golden-calculator.ods` (fictitious) + owner sign-off checklist | RQ-06 | Goldens cite rows |
| RQ-33 | Company profile (table, API, screen, PDF header) | RQ-17 | Shown on quote PDF |
| RQ-34 | Deployment: Dockerfiles, `compose.yaml` (api, web, postgres, caddy), nightly `pg_dump` + restore script and test | RQ-23, RQ-24 | Restore drill documented and passing |
| RQ-35 | Data protection (Ley 21.719): retention policy, export/anonymise customer contact, audit of access; `docs/SECURITY.md` threat model | RQ-17 | Export/anonymise tests |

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
| Floating point in roll length (π) | `lengthPerRoll` is the only irrational formula; compute in float64 then `floor` once, and cover with a test at the boundary. |
| Markup vs margin confusion | Owner must confirm which one their spreadsheet uses before goldens are frozen (M1.5). |

---

## 14. Operations

| Topic | Decision |
|---|---|
| Deployment | One small on-prem machine or VPS: Docker Compose with `api`, `web` (static files), `postgres:17`, `caddy` (TLS, serves SPA, proxies `/api`). Native install documented as alternative (O2). |
| Config | 12-factor env vars validated with Zod at boot; `.env.example` kept current. |
| Backups | Nightly `pg_dump -Fc`, 30-day retention, copy off-machine; **restore drill** before every release (O3). |
| Observability | pino JSON logs with request id; `/health` (process) and `/ready` (DB); unhandled errors logged with context (O4). |
| Releases | SemVer tags, `CHANGELOG.md`, migrations run on start inside a transaction; Dependabot weekly (O6). |

---

## 15. Security and data protection

| Topic | Decision |
|---|---|
| Threat model | STRIDE table in `docs/SECURITY.md` (S4). |
| Personal data (Ley 21.719, in force Dec 2026) | Only business contact data for customers; documented purpose and retention; admin can export and anonymise a customer's contact data; access to customer data logged (L1). |
| Secrets | Never in the repo; env only. |
| Dependencies | `npm audit` in CI; lockfile committed; minimal runtime deps. |
