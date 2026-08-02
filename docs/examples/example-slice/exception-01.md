---
package: CORE-01
slice: S2
artifact: exception
status: closed
kind: MISSING_DECISION
ruling: RUL-12
---
# CORE-01/S2 exception 01 — empty-string vs. null for optional `notes`

## Evidence

The column contract (proposal §3) says `notes` is optional but does not state whether an
empty string is stored as `""` or normalized to `NULL`. `pipeline.ts` currently does
neither consistently (`file:line` refs at baseline: `src/import/pipeline.ts:88`).

## Options

1. Normalize to `NULL` (matches the rest of the schema's convention).
2. Store `""` as-is (byte-faithful to source).

## Recommendation

Option 1; the reporting queries in the proposal assume `IS NULL` semantics.

## Resolution

Orchestrator ruled option 1 as RUL-12 (technical mechanics inside the approved design;
appended to the ledger because it resolves a `MISSING_DECISION`). Implementor continued
with the resolution in-flight.
