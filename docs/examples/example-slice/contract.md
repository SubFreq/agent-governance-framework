---
package: CORE-01
slice: S2
artifact: contract
status: closed
version: 1
created: 2026-03-12
citations: [RUL-4, RUL-7, RUL-9]
package_approval: RUL-11
review_tier: code
per_slice_approval: false
casting:
  implementor: Claude Opus, medium effort
  reviewer: Terra 5.6, high effort (Codex CLI, pinned)
budget:
  expected_burn: ~180k tokens (from CORE-01/S1 completion telemetry)
---
# CORE-01/S2 contract

## Goal and definition of done

Row-level validation for the CSV import pipeline: every incoming row is validated against
the column contract from RUL-7 before insert; invalid rows land in `import_rejects` with a
machine-readable reason. Done when all Required checks pass and the two new tests named
below exist and pass.

## In scope

- `src/import/validateRow.ts` (new), wired into `src/import/pipeline.ts`
- `import_rejects` table migration
- Unit tests for every rejection reason enumerated below

## Out of scope

- Retry/reprocess UI (routed to CORE-02)
- Header-mapping changes (settled by RUL-7; cite, do not revisit)

## Canonical sources (exact sections the implementor must read)

- `docs/work-packages/CORE-01/CORE-01_PROPOSAL.md` §3 (column contract), §5 (reject
  handling)
- `docs/DECISION_LEDGER.md` RUL-7 (canonical header list — the enumeration below mirrors
  it)

Required header set (RUL-7, enumerated per the issuance-preflight rule): `external_id`,
`name`, `email`, `service_date`, `notes`. Rejection reasons: `MISSING_REQUIRED`,
`BAD_DATE`, `DUPLICATE_ID`, `UNKNOWN_COLUMN`.

## Required checks (exact commands and expected results)

- `npm run lint` → exit 0
- `npm run typecheck` → exit 0
- `npm test` → exit 0, including `validateRow.test.ts` (new)

## Stop conditions and routing

- Any ambiguity in the column contract → exception `SPEC_CONFLICT`, orchestrator rules or
  escalates.
- Any schema change beyond `import_rejects` → exception `HBR_DISCOVERY` (migrations are
  HBR per AGENTS.md) — owner's call.
- Harness-emitted usage-limit warning → hard stop, return exception `BLOCKER`.
