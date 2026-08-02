---
name: close-slice
description: Orchestrator-invoked acceptance phase for one slice - promote durable outcomes to canonical docs, write the dated session note, record telemetry, set artifact statuses to closed. Not an owner entry point; /implement chains it.
---

# close-slice

Orchestrator phase skill. A slice closes only through a commit the git pre-commit hook
accepts — your judgment that it "looks done" is never the gate.
`node scripts/slice-check.mjs close <PACKAGE> <SLICE>` is the advisory preview of exactly
what the hook will prove; run it early and fix what it names.

## Steps

1. **Verify review is settled:** every `REQUIRED` finding `VERIFIED`, every
   `OWNER_DECISION` carrying `ruling: RUL-<n>`, `final_reviewed_sha` current — the gate
   blocks closure if any non-docs change postdates it.
2. **Promote durable outcomes** to their canonical homes, per `AGENTS.md`:
   - behavior/requirements → the package proposal;
   - rulings → `docs/DECISION_LEDGER.md`;
   - package state → `docs/work-packages/STATUS.md`;
   - finding outcomes → wherever your project routes them (a traceability matrix or
     backlog, if you keep one).
   Downstream work cites those homes — never a slice artifact (a closed review finding is
   not authority).
3. **Generate telemetry:** run `node scripts/slice-check.mjs telemetry <PACKAGE> <SLICE>`
   and paste its output, plus the self-reported fields from the completion and review
   packets, into the session note.
4. **Write the dated session note** in
   `docs/session-notes/YYYY-MM-DD-<package>-<slice>-closeout.md`: what was built, review
   outcome, remediation, exceptions, telemetry. Point-in-time Git details belong here, not
   in the cockpit. The note must be **staged in the closing commit** — the hook checks the
   staged tree, not the working directory.
5. **Close the artifacts:** set `status: closed` in the frontmatter of the slice's
   contract, completion, exceptions, and review. **The closing commit is a status flip
   plus documentation, nothing else:** every artifact must already be committed in earlier
   commits; the gate rejects content changes to artifacts at close, any staged file
   outside `docs/`, and any single-commit closure. After the closing commit the slice is
   frozen — no additions, edits, deletions, or renames under it; reopening requires the
   owner. Files do not move.
6. **Preview the gate:** `node scripts/slice-check.mjs close <PACKAGE> <SLICE>`; fix what
   it names.
7. **Commit everything in one commit** (statuses + note + cockpit together, per
   `AGENTS.md`). The pre-commit hook re-proves the full close gate against the staged
   tree; if it blocks, fix the named defect — never bypass (`--no-verify` is owner-only).
8. Report to the owner in plain language: outcome, cost (telemetry summary), anything
   routed forward. If the package's slice map flagged the next slice for per-slice
   approval, say so.
9. **Project-memory hygiene:** if the harness keeps persistent auto-memory and you update
   it at close, the update is pointer-level only — package/slice state, the next entry
   point, and the session-note path. Never duplicate telemetry, findings, rulings, or
   narrative into memory: memory does not track later reversals, so duplicated detail
   silently goes stale and poisons future sessions. The ledger, session note, and cockpit
   are the record.
