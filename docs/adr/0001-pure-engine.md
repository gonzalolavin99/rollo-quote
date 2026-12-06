# 0001 — Pure, dependency-free engine

- Status: Accepted (2026-12)

## Context

Prices must be exact, testable and reproducible. Any hidden input (DB reads, the clock, randomness, a library update) makes a sent quote impossible to explain later.

## Decision

`packages/engine` is a set of pure functions: `quote(input, context) → result`. No IO, no `Date.now()`, no `Math.random()`, no runtime dependencies. Enforced by ESLint rules scoped to `packages/engine/src` and by an empty `dependencies` field.

## Consequences

- The engine runs identically in the API, in the browser and in tests.
- Validation of untrusted input happens outside the engine (see ADR-0004); the engine trusts its types.
