---
package: CORE-01
slice: S2
artifact: completion
status: closed
checkpoint_sha: 3f9c2a1
telemetry:
  wall_time: 41m
  turns: 23
  owner_messages: 0
  tokens: 162k input / 18k output
---
# CORE-01/S2 completion packet

## Changed files

- `src/import/validateRow.ts` (new)
- `src/import/pipeline.ts` (wire-in only, lines 80–104)
- `drizzle/0007_import_rejects.sql` (new)
- `src/import/validateRow.test.ts` (new)

## Behavior delivered

Every row is validated against the RUL-7 header set before insert; failures insert an
`import_rejects` row with `{reason, row_number, raw}`. Reasons implemented exactly as the
contract enumerates: `MISSING_REQUIRED`, `BAD_DATE`, `DUPLICATE_ID`, `UNKNOWN_COLUMN`.

## Required checks

- `npm run lint` → PASS (exit 0)
- `npm run typecheck` → PASS (exit 0)
- `npm test` → PASS (exit 0; 14 new assertions in `validateRow.test.ts`)

## Local mechanical decisions

- `notes` empty-string normalized to `NULL` per RUL-12 (exception-01).
- Date parsing uses the project's existing `parseServiceDate` helper rather than a new
  parser (named file in contract scope).

## Residual risk

- `DUPLICATE_ID` detection is per-file, not cross-import; the proposal scopes cross-import
  dedupe to CORE-02. No deviation from contract.
