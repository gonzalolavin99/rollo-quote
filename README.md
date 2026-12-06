# rollo-quote

Quoting and job-planning tool for flexographic **roll-label** printers: imposition (labels across/around, web width, existing vs new die), costing with waste, finished-roll calculations, and PDF quotes, 1:1 dieline proofs and production job sheets.

> **Status: M0 (scaffold) in progress.** Full design and task backlog: [`docs/PLAN.md`](docs/PLAN.md).
> All data in this repository (prices, customers, materials, dies) is **fictitious**.

## What it does

- **Imposition engine** — matches existing dies within tolerance or proposes new dies from the press's available gear teeth, choosing across/around and the smallest stock material width.
- **Costing** — material incl. setup and run waste, plates, ink, press time, finishes, rewinding, new-die cost, margins by quantity tier, minimum order, IVA.
- **Rolls** — labels per roll from core and maximum outer diameter, number of rolls, winding position 1–8.
- **Explainable numbers** — every cost line carries its formula and inputs.
- **Versioned quotes** — a sent quote is reproducible even after prices change.
- **PDFs** — customer quote, 1:1 proof with bleed/trim boxes and a `CutContour` spot-colour die line, production job sheet with a to-scale layout.

## Stack

TypeScript monorepo · pure engine package · `pdf-lib` · Fastify + Zod + Kysely + PostgreSQL · React + Vite + TanStack Query · vitest + fast-check + Playwright.

```
packages/engine   pure imposition & costing (zero deps)
packages/pdf      quote, proof, job sheet
apps/api          REST API, migrations, fictitious seeds
apps/web          React UI
e2e/              Playwright
```

## Development

Requires Node 24 LTS (see `.nvmrc`) and a local PostgreSQL ≥ 17 (Docker optional).

```bash
npm ci
cp apps/api/.env.example apps/api/.env   # local DB URL
npm run db:migrate && npm run db:seed
npm run dev
npm test
```

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 Gonzalo Lavín
