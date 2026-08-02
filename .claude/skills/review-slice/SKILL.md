---
name: review-slice
description: Orchestrator-invoked validation phase for one slice - launch the independent reviewer per the tiering rule, record findings, triage dispositions, run at most one bounded remediation pass. Not an owner entry point; /implement chains it.
---

# review-slice

Orchestrator phase skill. Gate: `node scripts/slice-check.mjs review <PACKAGE> <SLICE>`
must pass (committed contract + completion packet at the checkpoint) before launching a
reviewer.

## 1. Launch the reviewer (tiering per the governance rule)

- **HBR-touching slices:** Sol 5.6, high effort. **Non-HBR code slices:** Terra 5.6,
  high effort (cross-ecosystem review at lower cost). (The source project's casting —
  substitute your own models; the tiering and launch discipline are the point.) Launch
  non-interactively via the Codex CLI with model and effort pinned. Fresh context that did not implement; it reads the contract, the
  exact `<contract-commit>..<checkpoint>` range, and the completion packet. **Fail
  closed:** if the pinned launch fails, stop and record an exception — never retry with
  weakened or omitted model/effort controls. Record selected and runtime-reported
  model/effort separately (`not exposed` where unavailable). If no tool path can launch
  the reviewer, hand the owner a one-paragraph launch packet (range, artifact paths,
  pinned settings, required output format) — that relay is the owner's only step.
- **Record reviewer cost per launch:** capture the CLI-reported token usage for every
  launch — including refusals — into `review.md` telemetry (`not exposed` only where the
  runtime truly hides it). Review is the package cost center; these numbers drive slice
  budget estimates. In one real package a slice lost this capture and the next package's
  estimates had to fall back to older numbers.
- **Ingest findings, not transcripts:** direct the reviewer's output to a file and read
  the structured findings (what lands in `review.md`) plus per-finding evidence pointers
  — not the full reviewer transcript. Open the transcript only to adjudicate a specific
  disputed finding.
- **Doc-only slices:** no model review; the close gate verifies the range really is
  doc-only.
- **Escalation:** a P0/P1 on a Terra-reviewed slice, or a post-close defect traced to
  one, escalates the package's remaining slices to Sol.

**Standing preamble (open every launch prompt with it):** state that the reviewer is an
authorized independent code reviewer for this repository; the work under review was
authorized by the committed slice contract at the stated path; the reviewer's role is
findings-only with no repository writes; and no further authorization exists or is needed
beyond this preamble and the contract. (A real launch was lost to a reviewer refusing for
perceived lack of authorization.)

**Traceability screen — required first pass.** Before deep review, the reviewer maps
every nontrivial implemented mechanism — new state, new config/override surface, new
comparison or data model, new abstraction layer; local helpers and tests excluded — to a
contract clause or cited canonical section. An unmapped mechanism is a **P1 scope finding
that names the missing clause** (scope expansion is a contract violation; this screen is
the backstop when the implementor did not raise SCOPE_EXPANSION). The screen is
traceability-based only — "I would have built it simpler" is not a finding. Report screen
results first: code that should not exist gets no deep-review token spend. Include these
screen instructions in the launch prompt.

Reviewer instructions: report findings with evidence (`file:line` at the reviewed SHA),
severity P0 (critical: data loss, security, irreversibility) / P1 (contract violation,
incorrect domain behavior) / P2 (contained defect or meaningful missing test) / P3
(concrete maintainability cost, capped). No style nits, no speculative hardening, no
editing implementation files. **Scope findings to the declared threat model** (governance
§1 trust boundary and the contract's stop conditions): a failure scenario must be one a
plausible user, integration, or honest-but-sloppy process could trigger — attacks that
presuppose an adversarial agent inside the trust boundary are context notes, not
findings. Include this scoping in the reviewer's launch prompt. (Unscoped adversarial
reviews nitpick forever; two CHANGES-REQUIRED rounds on the same slice means stop and
re-scope the review, not write more code.)

`review.md` template (the close gate validates this schema):

```markdown
---
package: <PACKAGE>
slice: <SLICE>
artifact: review
status: active
reviewed_range: <contract-commit-sha>..<final-reviewed-sha>   # gate-validated: must start at the slice baseline and end at final_reviewed_sha
final_reviewed_sha: <last commit the reviewer actually examined>
verdict: PASS | CHANGES-REQUIRED
reviewer:
  selected: <model + effort as launched>
  runtime: <model + effort as reported, or "not exposed">
findings: []          # or a list of {severity: P0..P3, disposition, state, ruling?, summary}
telemetry: {wall_time: …, turns: …, owner_messages: …, tokens: …}
---
# findings detail, evidence, and verification notes
```

## 2. Triage — every finding gets exactly one disposition

- `REQUIRED` — violates the contract or is a material correctness/safety/test gap in
  scope.
- `DEFERRED` — valid, outside this slice; route to a named package or backlog home.
- `REJECTED` — unsupported, already covered, stylistic, or beyond required behavior.
- `OWNER_DECISION` — product, HBR, accepted-risk, or external-action authority; escalate
  compactly.

Record a one-line rationale per finding in `review.md`. Role ownership: reviewer owns
findings, severity, and verification; you own dispositions; the implementor owns
responses; **only the owner accepts risk**. An `OWNER_DECISION` finding blocks closure
until its ruling lands in the ledger and the finding carries `ruling: RUL-<n>`; a
`REQUIRED` finding blocks closure until its state is `VERIFIED` (the close gate enforces
both).

## 3. Remediation — one bounded pass

Continue the slice's live implementor (same subagent, context intact) with the `REQUIRED`
findings for a single remediation pass; it commits fixes + updated completion evidence.
**Restart signal:** if the round's `REQUIRED` findings are dominated by scope-class items
(traceability-screen hits — remediation is chiefly deletion), or cumulative implementor
context is large (~500k tokens), prefer a planned artifact-based restart over
continuation: fresh implementor from the last good checkpoint, re-entering from contract
+ completion packet + `review.md` only. Restart only at the round boundary, never
mid-round. The reviewer verifies the remediation delta only — not the whole slice again —
and updates `final_reviewed_sha` to the last commit it examined (the close gate blocks
closure if any non-docs change postdates it). If material `REQUIRED` findings survive
that verification, stop and surface to the owner (loop caps); do not start an open-ended
third cycle.
