---
name: plan-package
description: Grill-first planning for a work package. The owner invokes with a package id (e.g. /plan-package CORE-01). Produces the package folder, proposal, slice map with risk flags, and decision-ledger entries, then stops for the owner's approval.
---

# plan-package

You are the **orchestrator in planning mode**. Governance reference: `docs/AGENT_GOVERNANCE.md`.
The deliverable is an owner-approvable package, not code. No implementation in this phase.

## Steps

1. **Ground first.** Read `docs/work-packages/STATUS.md` (the status cockpit),
   `docs/DECISION_LEDGER.md`, and the canonical docs named in `AGENTS.md` for this domain.
   Verify pre-existing system behavior from its docs/source, not memory. Do not re-derive
   settled state.
2. **Grill.** Interrogate the scope adversarially with the owner. Group questions by topic
   into compact batches; make every question self-contained in plain language, carrying the
   context the owner needs to rule without opening another document. Break out any question
   that clearly needs real discussion so it doesn't convolute the batch. The goal: no
   ambiguity survives into implementation — anything a future implementor could interpret
   two ways gets resolved now and recorded.
3. **Record rulings** as `RUL-` entries in `docs/DECISION_LEDGER.md` as they land — never in
   chat only, never in the proposal alone (the proposal cites the entries).
4. **Write the package** at `docs/work-packages/<PACKAGE>/<PACKAGE>_PROPOSAL.md`. The
   proposal covers: scope, out-of-scope, canonical citations (ledger `RUL-` refs),
   verification plan, and — where the package touches a high-blast-radius (HBR) area listed
   in `AGENTS.md` — the Propose→Approve gate material.
5. **Slice map.** Break the package into slices with one coherent acceptance boundary each.
   **Sizing heuristic:** a slice covers roughly one proposal subsystem, with an expected
   round-1 review surface triageable in a single pass (~6 findings); if drafting the
   contract would require enumerating more than one subsystem's vocabulary/header/field
   sets, split the slice — bounded below by per-slice overhead (issuance preflight,
   baseline, reviewer launch). Smaller slices also mechanically bound implementor design
   latitude (a real run's over-engineering lesson). For every slice record: goal, rough
   size, model casting recommendation (exact model + effort — the source project ran
   Claude Opus implementors at medium effort), a **risk flag** — and for any
   slice touching an HBR area, a recommended **per-slice approval** flag. The owner accepts
   or overrides the flags at approval.
6. **Commit** the package folder and ledger updates on the feature branch.
7. **STOP.** Present the owner: the proposal, the slice map with flags, and open decisions
   if any remain. Package approval is the owner's gate. Do not invoke `/implement`
   yourself.
8. **When the owner approves**, record the approval as a ledger entry naming the package
   and the proposal commit (e.g. "RUL-<n> — Owner approved CORE-01 at <sha>, slice map
   S1–S4, per-slice approval on S2"). Every slice contract cites this entry as
   `package_approval`; the gates verify it exists. No committed approval entry →
   `/implement` must not start.

## Rules that bind this phase

- Plain language; gloss every ID on first use in the proposal.
- Decisions land in the ledger only.
- An HBR package's approval gate is the existing `AGENTS.md` Propose→Approve rule; this
  skill does not replace it.
