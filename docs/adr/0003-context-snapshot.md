# 0003 — Reproducible quotes by snapshotting the engine context

- Status: Accepted (2026-12)

## Context

Material prices, machine rates, dies and finishes live in mutable catalogue tables. Snapshotting only cost settings would let a catalogue edit silently change what an old quote "would" compute.

## Decision

The engine receives an explicit `EngineContext` (settings + the catalogue rows it may use). Each `quote_versions` row stores `input`, `context`, `engine_version` and `result`. The stored `result` is the source of truth. While `ENGINE_VERSION` is unchanged, re-running `input` + `context` must reproduce `result` exactly; intentional changes bump `ENGINE_VERSION`.

## Consequences

- Quote versions are larger (a few KB of JSON); acceptable.
- Catalogue rows are deactivated, never deleted.
