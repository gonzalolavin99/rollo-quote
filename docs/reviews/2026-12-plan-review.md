# Plan review — December 2026

Review of `docs/PLAN.md` (revision 1) before any code was written, done role by role as a full software company would. Every accepted finding has been applied to `docs/PLAN.md` (revision 2); the section where it landed is listed in the last column.

Severity: **🔴 blocker** (would produce wrong numbers or a rewrite later) · **🟠 important** (real cost if ignored) · **🟢 nice to have**.

---

## 1. Product manager / business analyst

| # | Sev | Finding | Fix | Plan § |
|---|---|---|---|---|
| P1 | 🟠 | The owner only sees working software at M5. Domain mistakes (the expensive kind) surface last. | Add a **walking skeleton** milestone right after the engine core: `/quotes/preview` + a bare form. Add a **domain validation session** with the owner before goldens are frozen. | §11 |
| P2 | 🟠 | "Margin" is used for `cost × (1 + m)`, which is a **markup**. Owners usually think in margin on price (`cost / (1 − m)`). A 30 % "margin" entered as markup yields a 23 % real margin. | Make the pricing mode explicit: `pricingMode: 'markup' \| 'margin'`, per-tier basis points, and show both figures in the breakdown. | §6.6 |
| P3 | 🟠 | Overs/unders (industry tolerance, e.g. ±10 % delivered quantity) are not modelled; production always over-runs a little. | Setting `oversBp` used in run length; quote terms show the tolerance. | §6.4, §7 |
| P4 | 🟢 | No KPIs for the product itself. | Add success metrics: time to quote, % quotes reproduced exactly, hit rate. | §1 |
| P5 | 🟢 | No company profile (name, RUT, address, logo, terms) for PDF headers. | `company_profile` table + settings screen. | §5, §9 |

## 2. Domain expert (flexo label production)

| # | Sev | Finding | Fix | Plan § |
|---|---|---|---|---|
| D1 | 🔴 | **"Pitch" means two different things**: the gear circular pitch (3.175 mm) and `labelHeight + gapAround`. §6.3 says `repeat = teeth × pitch`, which reads as the second. | Rename: `gearPitchUm` (gear) and `labelPitchUm` (label + gap). Glossary updated. | §2, §6 |
| D2 | 🔴 | **Rolls ignore lanes.** `rolls = ceil(qty / labelsPerRoll)` is wrong when `across > 1`: each lane is slit into its own rolls. 10 000 labels, 3 across, 1 000/roll → 12 rolls (3 lanes × 4), not 10. | `labelsPerLane = ceil(qty / across)`, `rollsPerLane = ceil(labelsPerLane / labelsPerRoll)`, `rolls = across × rollsPerLane`. | §6.7 |
| D3 | 🔴 | Roll length uses "material thickness" and "core" ambiguously. The wound thickness is the **full laminate** (face + adhesive + liner) and the inner diameter is the **core outer diameter** (core ID + 2 × wall). | `material.caliper_um` = total laminate; `coreWallUm` setting; formula uses core OD. | §5, §6.7 |
| D4 | 🟠 | Gap across is never defined for new dies; machine minimum web width is ignored. | `minGapAcrossUm` setting; reject `webWidth < machine.min_web`. | §6.3 |
| D5 | 🟠 | Plate area uses web width; plates only cover the printed area. | `plateWidth = across × (W + 2·bleed) + (across − 1) × ga + 2 × plateMargin`. | §6.5 |
| D6 | 🟠 | `goodRunM2` (ink) is used but never defined. | Defined as printed area: labels × label area × coverage. | §6.5 |

## 3. Software architect / tech lead

| # | Sev | Finding | Fix | Plan § |
|---|---|---|---|---|
| A1 | 🔴 | **Quotes are not reproducible.** Only `cost_settings` is snapshotted, but material prices, machine hourly rates, dies and finishes live in mutable catalogue tables. Editing a material price silently changes what an old quote "would" compute. | The engine receives an explicit `EngineContext` (catalogue subset + settings). `quote_versions.context` stores that snapshot. Catalogue rows are never hard-deleted. | §4.3, §5, §6.1 |
| A2 | 🔴 | **Engine is "zero deps" but RQ-03 puts a Zod schema in it.** | New `packages/contracts` (Zod schemas shared by API and web). Engine stays dependency-free; a type-level test proves the Zod-inferred types match engine types. | §4.1, §4.2, §12 |
| A3 | 🟠 | "Re-run an old quote with the stored engine version" is impossible once the code changes — only the current engine exists. | Stored `result` is the source of truth. Re-run is a regression check used only while `ENGINE_VERSION` is unchanged; bumping it requires updating goldens. | §4.3 |
| A4 | 🟠 | Floating point leaks: `materialM2 × price`, `repeat / around`, unit price "with 2 decimals" contradict integer-only money. µm² for a 10 km run (≈3·10¹⁵) is close to `Number.MAX_SAFE_INTEGER`. | Explicit **rounding policy**: areas in mm², `BigInt` for products that can overflow, round **up** once per cost line, unit price stored as integer **milli-CLP**. Gap distribution keeps `repeatUm` and `around` as integers and never stores a fractional pitch. | §4.3, §6 |
| A5 | 🟠 | `recommended` is "the middle tier", undefined for an even count and for zero feasible options. | `recommended: number \| null`, chosen by lowest total over all tiers (sum of tier prices), ties by score. | §6.8 |
| A6 | 🟢 | `docs/adr/` exists in the tree but no ADR is planned. | Seed ADR-0001…0004 for the decisions in §4.3. | §4.2 |

## 4. Backend engineer / DBA

| # | Sev | Finding | Fix | Plan § |
|---|---|---|---|---|
| B1 | 🔴 | Quote numbers "sequential per year" with no concurrency rule → two quotes with the same number. | `quote_counters(year, last)` incremented with `UPDATE … RETURNING` inside the transaction; year in `America/Santiago`. | §5 |
| B2 | 🟠 | Session cookie with no `sessions` table. | `sessions(id, user_id, expires_at, …)`, hashed token, sliding expiry. | §5, §8 |
| B3 | 🟠 | Money column types unspecified. | `bigint` for CLP, `int` for µm, `timestamptz` everywhere. | §5 |
| B4 | 🟠 | `jobs` does not record which layout option was accepted. | `jobs.option_index`. | §5 |
| B5 | 🟢 | `customers.rut` not unique; `finishes.cost_model` unvalidated JSON. | Unique RUT (nullable), Zod discriminated union for `cost_model`. | §5 |
| B6 | 🟢 | "Expired" both stored and computed. | Stored status never becomes `expired`; `effectiveStatus` is computed on read. | §5, §8 |

## 5. Frontend engineer / UX designer

| # | Sev | Finding | Fix | Plan § |
|---|---|---|---|---|
| F1 | 🟠 | Stack versions are dated (React 18). | React 19, Tailwind 4, Vite current. | §4.1 |
| F2 | 🟠 | API types duplicated by hand in the web app. | Web imports `packages/contracts`; no hand-written DTOs. | §4.1 |
| F3 | 🟢 | No accessibility bar. | WCAG 2.2 AA basics: labels, keyboard, contrast; axe check in E2E. | §9, §10 |
| F4 | 🟢 | Wireframes not planned; the quote builder is the whole product. | Low-fi wireframes reviewed with the owner before RQ-25. | §11 |

## 6. QA engineer

| # | Sev | Finding | Fix | Plan § |
|---|---|---|---|---|
| Q1 | 🔴 | **Property "unit price non-increasing with qty" is false.** Crossing a revolution or roll boundary adds a step cost, so `unit(q + 1)` can be greater than `unit(q)`. The suite would be flaky or force a fudge. | Property restated with a bound: `unit(q2) ≤ unit(q1) + stepCost / q2` for `q2 ≥ q1`, and strict non-increase for `q2 ≥ 2·q1`. | §10 |
| Q2 | 🟠 | Golden expectations must be independent, but no tool is planned to compute them. | A reviewed spreadsheet (`docs/golden-calculator.ods`, fictitious data) is the oracle; each golden cites its row. | §10, §13 |
| Q3 | 🟠 | PDFs embed creation dates → non-deterministic bytes. | Inject a clock; fixed date in tests. | §7 |
| Q4 | 🟢 | `qpdf` is not installed on CI runners by default. | CI step `apt-get install qpdf`. | §10 |

## 7. DevOps / SRE

| # | Sev | Finding | Fix | Plan § |
|---|---|---|---|---|
| O1 | 🔴 | **Node 20 is end-of-life (April 2026).** | Node **24 LTS**, pinned in `.nvmrc` and `engines`. | §4.1 |
| O2 | 🟠 | "Runs offline on a laptop" but three roles use it concurrently: there is no deployment story. | Target: one small on-prem box or VPS with Docker Compose (api + web static + Postgres) behind Caddy (TLS). | §14 |
| O3 | 🟠 | No backups. Quotes are business records. | Nightly `pg_dump`, 30-day retention, **restore tested** each release. | §14 |
| O4 | 🟠 | No observability. | Structured logs (pino) with request id, `/health` + `/ready`, error log table/viewer. | §14 |
| O5 | 🟢 | Postgres service in RQ-01 CI is premature. | Added in RQ-14 when the DB appears. | §12 |
| O6 | 🟢 | No dependency updates or release process. | Dependabot, semver tags, `CHANGELOG.md`. | §14 |

## 8. Security engineer

| # | Sev | Finding | Fix | Plan § |
|---|---|---|---|---|
| S1 | 🔴 | Cookie sessions without **CSRF** protection. | `SameSite=Lax` + `Origin` check on every mutating request. | §8 |
| S2 | 🟠 | No brute-force protection on login. | Rate limit per IP + per account, constant-time failures. | §8 |
| S3 | 🟠 | No security headers / CORS policy. | `@fastify/helmet`, CORS same-origin only. | §8 |
| S4 | 🟢 | No threat model. | Short STRIDE table in `docs/SECURITY.md`. | §15 |

## 9. Legal / compliance (Chile)

| # | Sev | Finding | Fix | Plan § |
|---|---|---|---|---|
| L1 | 🟠 | **Ley 21.719** (personal data protection) is in force since December 2026. Customer contact names, emails and phones are personal data. | Data minimisation, retention policy, export/delete of a customer's contact data, access logged in `audit_log`. | §15 |
| L2 | 🟢 | IVA rate hard-coded in examples. | Rate stays a versioned setting (already planned); add effective date. | §6.6 |

## 10. Engineering manager / delivery

| # | Sev | Finding | Fix | Plan § |
|---|---|---|---|---|
| M1 | 🟠 | Dependencies are over-serialised: RQ-06 waits for RQ-04, PDFs wait for full orchestration. | Depend on types (RQ-03) instead; PDFs build from fixture results. Critical path shortened by ~4 tasks. | §12 |
| M2 | 🟠 | No tasks for contracts, ADRs, security, deployment, backups, data protection. | RQ-30…RQ-35 added. | §12 |
| M3 | 🟢 | No PR template / CODEOWNERS / issue templates. | Added to RQ-01. | §12 |
