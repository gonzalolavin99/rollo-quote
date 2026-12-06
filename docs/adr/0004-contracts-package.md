# 0004 — Zod schemas in a shared contracts package

- Status: Accepted (2026-12)

## Context

The API and the web app both validate the same payloads; the engine must stay dependency-free (ADR-0001).

## Decision

`packages/contracts` holds Zod schemas for API payloads, settings and catalogue. API and web import them; nobody hand-writes DTOs. A type-level test (`expectTypeOf`) asserts that the Zod-inferred types are assignable to the engine's input types.

## Consequences

- One source of truth for validation; drift between engine types and schemas fails the typecheck.
