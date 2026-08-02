---
name: run-slice
description: Orchestrator-invoked implementation phase for one slice - issue and commit the contract, dispatch one implementor subagent with contract-only context, handle exceptions, land the completion packet. Not an owner entry point; /implement chains it.
---

# run-slice

Orchestrator phase skill. One slice, one implementor, committed artifacts.
Gate: `node scripts/slice-check.mjs start <PACKAGE> <SLICE>` must pass before dispatch
(advisory — the git pre-commit hook is the gate of record and re-proves staged state on
every commit).

## 1. Issue the contract

Create `docs/work-packages/<PACKAGE>/slices/<SLICE>/contract.md` from the template below
and **commit it before dispatch**. That commit *is* the slice baseline — the gates derive
it from git; never write a SHA into the contract. Once committed, only the `status` field
may change without a `version` increment (the hook enforces this); a material change means
`version: n+1` in a new commit, acknowledged by the implementor — never edit under a
running implementor.

```markdown
---
package: <PACKAGE>
slice: <SLICE>
artifact: contract
status: active
version: 1
created: <YYYY-MM-DD>
citations: [RUL-…]            # ledger entries this slice consumes; each must exist
package_approval: RUL-<n>     # the ledger entry recording the owner's approval of this package
review_tier: code             # code | doc-only; the close gate verifies it against changed files
per_slice_approval: <true|false, from the approved slice map>
casting:
  implementor: <exact model + effort>
  reviewer: <exact model + effort, per the review-tiering rule>
budget:
  expected_burn: <estimate from telemetry, or "no comparable telemetry yet">
---
# <PACKAGE>/<SLICE> contract

## Goal and definition of done
## In scope
## Out of scope
## Canonical sources (exact sections the implementor must read)
## Required checks (exact commands and expected results)
## Stop conditions and routing
<!-- Which stops the orchestrator rules on; which go to the advisor; which are the owner's. -->
```

Rules: cite ledger entries — restating a ruling here is a violation. Name the exact
canonical sections `AGENTS.md` requires for this kind of work — a contract that omits one
is incomplete and will bounce back as an exception. Plain language; gloss IDs on first
use.

**Issuance preflight (each lesson below cost a real review round):**

- **Completeness sweep:** before committing, walk the proposal section-by-section against
  the slice boundary and list every section the slice's behavior touches under Canonical
  sources. In one real run the largest review finding traced to two omitted sections, not
  to implementor error.
- **Enumerate, don't gesture:** any load-bearing *set* the implementor must honor (header
  names, vocabularies, field lists, enum values) is either enumerated in the contract or
  pinned to an exact cited enumeration. A prose description of a set ("the address block")
  is an ambiguity that will consume a review round.
- **Baseline-green:** run the contract's Required checks at the baseline before dispatch,
  via `node scripts/checks-summary.mjs` (one summary line per check; read the full log
  only on failure). A pre-existing red is resolved (or ruled on) *before* an implementor
  is dispatched — a required check that starts red couples slice closure to repo state
  outside the slice's authority.
- **Prior-finding-class sweep:** sweep the closed slices' `REQUIRED` review findings for
  defect classes that apply to this slice's new surface — the same shape of code or
  contract mechanism, **and any new configuration or override surface (flags, env vars,
  CLI arguments, injected paths/baselines), not only existing loaders** — and encode each
  applicable class as an explicit contract clause or required regression test. In real
  runs the same bypass class recurred on three consecutive slices, each time on a
  brand-new surface the sweep had missed.
- **Usage-window check — owner-confirmed:** ask the owner for the current usage-window
  state at contract issuance and again immediately before every dispatch, and record the
  confirmation. Never estimate headroom from telemetry alone — the window is
  account-wide; a fresh session does not mean a fresh window (one real slice dispatched
  at 89% of the window on an estimate). The contract's Stop conditions must name any
  harness-emitted usage-limit warning as a hard stop.

## 2. Dispatch exactly one implementor subagent

The subagent prompt contains: the contract path, the baseline SHA, and the instruction
below — **nothing else**. No planning history, no gate narrative, no prior-slice detail.

**Dispatch once, keep it alive.** The implementor is dispatched a single time per slice
and continued via follow-up messages for everything after — exception resolutions,
remediation rounds, clarifications — so its read state survives and files are not re-read
cold each round. A fresh dispatch happens only as the one loop-cap restart (implementor
off the rails, from the last good checkpoint) or as a **planned artifact-based restart**
— taken at a round boundary when review returns scope-class findings whose remediation is
chiefly deletion (a fresh implementor has no attachment to machinery it must delete), or
when cumulative implementor context is large (~500k tokens as the guide). A planned
restart re-enters from the committed artifacts only — contract, completion packet,
`review.md` — never from a transcript summary or compaction (which carries
rationalizations forward and burns a summarization turn). Never restart mid-round.
Terminate the implementor at slice close.

> Implement `docs/work-packages/<PACKAGE>/slices/<SLICE>/contract.md` exactly. Read the
> contract and only the files it names. `AGENTS.md` (auto-loaded) remains superior: if it
> requires a canonical source the contract does not name, STOP and raise an exception —
> the contract is incomplete; do not read around it or skip it. If anything is ambiguous,
> conflicting, or blocked, STOP and return a structured exception — do not interpret,
> work around, or expand scope. Any deliberate deviation from the contract is an
> exception to raise BEFORE the checkpoint — a deviation merely documented in completion
> notes or residual risk is an exception that skipped its gate. Run every required check
> and record exact commands + results. When green: (1) commit code and tests as one
> **implementation checkpoint**; (2) commit `completion.md` naming that checkpoint's SHA
> as a follow-up **evidence commit**. Return both SHAs.

`completion.md` frontmatter: `package, slice, artifact: completion, status: active,
checkpoint_sha, telemetry: {wall_time, turns, owner_messages, tokens}` (use `not exposed`
where the harness hides a value), plus body sections: changed files; behavior delivered;
each required check with exact command and result; local mechanical decisions; residual
risk.

Exception artifact (`exception-<NN>.md`): frontmatter `package, slice, artifact:
exception, status: active, kind: SPEC_CONFLICT | MISSING_DECISION | SCOPE_EXPANSION |
HBR_DISCOVERY | BLOCKER | VERIFICATION_FAILURE | EXTERNAL_ACTION_REQUIRED`; body:
evidence, options, recommendation.

## 3. Handle exceptions in-flight

Rule within your authority (technical mechanics inside the approved design), consult the
advisor for a genuinely hard technical call, or escalate to the owner only what is
genuinely theirs (product, HBR, risk, external actions). **If the ruling resolves
ambiguity or conflict** (`SPEC_CONFLICT`, `MISSING_DECISION`, `SCOPE_EXPANSION`,
`HBR_DISCOVERY`), it is a decision: append it to the ledger and put `ruling: RUL-<n>` in
the exception frontmatter — the close gate rejects those kinds without it. Plain blockers
record their `resolution` in the exception body. Then continue the live implementor with
the resolution. Loop caps apply.

## 4. Land the checkpoint

Verify the evidence commit exists, checks are green (re-run via
`node scripts/checks-summary.mjs` — read the full log only on failure), and the
checkpoint's changed files match contract scope. **Deviation sweep:** read the completion
packet's notes, mechanical decisions, and residual risk for any deliberate deviation from
the contract that was not raised as an exception; each one found is a late exception —
resolve it (rule, or escalate per its kind) before launching review. Do not proceed to
review otherwise. Never mark your own dispatch reviewed — that is `review-slice`'s job.
