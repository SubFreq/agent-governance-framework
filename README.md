# Agent Governance Framework

A lightweight, git-enforced workflow for running AI coding agents in defined seats —
**Advisor → Orchestrator → Implementor → Reviewer** — with deterministic phase gates, a
single append-only decision record, and a built-in **post-mortem loop** that uses session
telemetry to improve the framework itself.

It was extracted from a real production project where one person plus a handful of models
shipped a multi-package backend under deadline. Everything here survived contact with real
slices, real review rounds, and real failures; the war stories in the skill files are
anonymized but true.

---

## The problem it solves

Running agents on serious work fails in predictable ways:

- **Settled decisions get re-litigated mid-flight.** A model re-asks a question the human
  already answered three sessions ago, or quietly decides it differently.
- **Decisions get recorded nowhere, or everywhere.** Rulings live in chat scrollback,
  proposal prose, and the model's memory — then drift apart.
- **Self-certification.** A model declares its own work done, reviewed, and closed, and
  nothing checks it.
- **Scope creep by interpretation.** An implementor hits ambiguity and "helpfully" resolves
  it, building machinery nobody asked for.
- **Token waste.** Orchestration overhead — re-reading unchanged state, polling subagents,
  carrying dead review threads — quietly dominates the cost of the actual work.
- **The human becomes the process.** Every escape only the human notices is unpaid QA on
  the workflow itself.

The design answer, in four principles:

1. **Determinate over instructive.** A few mechanically checkable transitions beat pages of
   instructions a model can misread. The gate of record is a git pre-commit hook, not a
   model's claim of compliance.
2. **Decisions have one home.** An append-only decision ledger. Everything else cites it.
3. **Plain language everywhere.** Any ID or abbreviation is glossed on first use. The owner
   should never need a codebook to rule.
4. **Owner attention and tokens are first-class budget constraints**, measured by telemetry
   and tuned at post-mortems.

---

## The seats

| Seat | Who fills it | Job |
|---|---|---|
| **Owner** | You | Approves work packages, rules on escalated decisions, reviews outcomes. Interrupted only for decisions that are genuinely yours. |
| **Orchestrator** | The interactive agent session you talk to | Runs the pipeline: grills plans, issues slice contracts, dispatches implementors, answers their questions, triages review findings, closes slices. Writes no implementation code. |
| **Advisor** | A frontier model, consulted on demand | One-off technical rulings beyond the orchestrator (and beyond you). If a frontier model is already orchestrating, it absorbs this seat. |
| **Implementor** | A fresh-context subagent | Builds exactly **one slice**. Sees only the slice contract and the files it names — never the planning conversation. Returns a completion packet or a structured exception. |
| **Reviewer** | Fresh context that did not implement — ideally a different model ecosystem | Reviews the committed checkpoint against the contract. Findings only; edits nothing. |

The seat boundaries are structural, not honor-system: the implementor *cannot* reopen a
settled question because the deliberation that produced the contract is not in its context.

---

## The pipeline

```mermaid
flowchart TD
    A[Task] --> B["PLANNING — orchestrator + owner<br>grill ambiguity out, record rulings in the decision ledger<br>→ work package + slice map with risk flags"]
    B --> G1{{"OWNER GATE: approve package"}}
    G1 --> C["IMPLEMENTATION — per slice<br>orchestrator issues and commits the contract,<br>dispatches one implementor subagent,<br>answers its questions in-flight<br>→ committed code + completion packet"]
    C --> D["VALIDATION<br>independent review of the committed checkpoint,<br>orchestrator triages findings,<br>one bounded remediation pass if needed<br>→ review ledger"]
    D --> E["ACCEPTANCE<br>promote durable outcomes to canonical docs,<br>dated session note, close slice artifacts<br>→ closed slice"]
    E -->|next slice| C
    E --> G2{{"OWNER GATE: outcome review"}}
```

Work is organized as **packages** (an approvable unit of scope) broken into **slices**
(one coherent acceptance boundary each — roughly one subsystem, small enough that a
first review round is triageable in a single pass). Every phase transition is a
**committed file with YAML frontmatter**; chat-only evidence is never sufficient.

The planning → implementation boundary is always context-fresh: execution reads only
committed artifacts (proposal, contract, decision ledger), never the planning conversation.

## How you drive it

Three slash commands are yours; the orchestrator invokes the rest.

| Command | What happens |
|---|---|
| `/plan-package <id>` | Grill-first planning. The orchestrator interrogates the scope with you in compact question batches until no ambiguity survives, records rulings in the ledger, writes the proposal + slice map with risk flags, and **stops for your approval**. |
| `/implement <id>` | Orchestrator mode for an approved package. Preflights (recorded approval, clean tree, enforcement active, usage headroom), then chains `run-slice → review-slice → close-slice` across the slices. |
| `/post-mortem <target>` | Retrospective on anything — a slice, a package, a tool, an incident, or the framework itself. See below; this is where the framework earns compounding returns. |

A typical package, from your chair: one grilling conversation, one approval, then
notifications as slices close, with an interruption only when a decision is genuinely
yours. At the end, an outcome review with total cost from telemetry.

---

## Enforcement: two bins, one gate of record

Every rule lives in exactly one of two bins:

**Prose rules** (models follow, humans audit): grill before approval, contract-only scope,
stop-on-ambiguity via structured exceptions, loop caps, plain language, escalation format,
review-finding dispositions.

**Mechanical rules** (tooling enforces): everything in `scripts/slice-check.mjs`, wired
into a tracked git **pre-commit hook** — the gate of record. It runs against the *staged
index* (the exact prospective commit) and blocks, among other things:

- edits or deletions to settled decision-ledger content (**byte-level append-only**,
  verified across the ledger's whole committed history);
- any change under a **closed slice** (closed artifacts are frozen; files never move);
- contract changes without a version bump;
- unknown filenames inside slice directories (rejected, never ignored);
- and any slice-closure commit that fails the **full close gate**: the entire lifecycle
  (contract → implementation checkpoint → completion packet → review) must already be
  committed *before* the closing commit; review coverage must reach every implementation
  change; every `REQUIRED` finding must be `VERIFIED`; a dated session note must be staged
  in the same commit; and the closing commit itself may only flip statuses and add
  documentation.

Commit identity is never self-referential: the slice **baseline** is derived (the commit
that added the contract); the implementor commits code at a **checkpoint**, then names that
checkpoint in a follow-up **evidence commit**. The gates verify ancestry mechanically.

`slice-check audit` is the backstop for git paths hooks can't intercept (cherry-pick,
rebase): it re-verifies history integrity at every phase start, so a bypass surfaces at
the next boundary instead of persisting silently.

**Trust boundary — read this before evaluating the design:** the gates defend against
*error, drift, and self-certification* — a sloppy model, not a hostile one. An adversarial
agent with repo write access can edit the validator or commit with `--no-verify`; nothing
inside a repository can stop that. Adversarial assurance comes from the independent
reviewer, the owner's outcome review, the audit trail, and (if you ever need it)
server-side protected-branch checks. Scope reviews of the tooling to this boundary or
they will nitpick forever.

## The decision ledger

`docs/DECISION_LEDGER.md` is the single home for rulings. Entries are numbered `RUL-<n>`,
append-only, one ruling each, plain language, with who ruled and when.

- Contracts and proposals **cite** entries; they never restate or re-ask them.
- Re-asking the owner a ledger-answered question is a defined violation.
- Package approval is itself a ledger entry; every slice contract cites it and the gate
  verifies it exists and names the package.
- Reversal is a *new* entry citing the old one. The hook enforces append-only mechanically;
  the owner alone may authorize structural exceptions (`--no-verify`).

## The post-mortem loop

This is the part that makes the framework self-improving, and the reason it keeps getting
cheaper to run.

Because every phase transition is a commit, **telemetry is derived, not self-reported**:
`slice-check telemetry <PKG> <SLICE>` computes phase timings and counts straight from git
(contract → checkpoint → review → close timestamps, exception and commit counts). Models
self-report only what git cannot see — token counts where the harness exposes them, turns,
owner-message counts — into the completion and review frontmatter, which the close gate
requires. Every closeout note carries the numbers.

`/post-mortem <target>` then runs a disciplined retrospective:

1. **Hygiene preflight** — the target's branches are merged first; changes land on a fresh
   branch. (Post-mortem output is operative machinery for future work; it must not ride an
   already-reviewed branch.)
2. **Ground** — read what the target actually touched: closeout notes, frozen artifacts,
   telemetry, ledger entries, plus the *previous* post-mortem's open items, each of which
   must be dispositioned or explicitly carried forward.
3. **Discuss** — the owner's stated focus leads; telemetry and cross-run comparisons in
   tables; recommendations explicit, with honest counter-arguments.
4. **Land what was agreed** — as ledger rulings (bundled, lettered entries are fine) and
   *direct edits to the skill files*. The skills are repo-versioned, so a process
   improvement is a diff, and next slice runs under the improved rules automatically.
5. **Stop** — merge on the owner's go.

Real examples of what this loop produced on the source project (all now folded into the
skill files you're reading): a required **traceability screen** in review after an
implementor over-built twice; a **deviation-as-exception** rule after a deviation surfaced
in completion notes instead of at its gate; **planned implementor restarts** at round
boundaries once context passes ~500k tokens or remediation is mostly deletion; a
**checks-summary wrapper** after raw check logs bloated orchestrator context; and
**owner-confirmed usage-window checks** after a slice dispatched at 89% of the account
window on a telemetry-only estimate.

---

## Getting started

1. **Copy this repo's skeleton into your project** (or use it as a template):
   `.claude/skills/`, `.githooks/`, `scripts/slice-check.mjs`,
   `scripts/checks-summary.mjs`, `docs/DECISION_LEDGER.md`,
   `docs/work-packages/STATUS.md`, `docs/session-notes/`.
2. **Fill in `AGENTS.md`** from the template: your project description, canonical docs,
   architecture defaults, operational invariants, and — most importantly — your
   **high-blast-radius (HBR) list**: the areas where an agent must propose and get your
   approval before editing. Review tiering and per-slice approval flags key off this list.
3. **Activate enforcement:** add `"prepare": "git config core.hooksPath .githooks"` to your
   `package.json` scripts and `npm install` (or run the git config line directly). Every
   gate refuses to run until the hook path is set, so a fresh clone cannot do governed
   work ungated. `slice-check` needs Node and `js-yaml`.
4. **Define your required checks** (`lint`, `typecheck`, `test`, …) as npm scripts;
   `checks-summary.mjs` wraps them into one PASS/FAIL line each so full logs stay out of
   agent context.
5. **Set your casting defaults** in `.claude/skills/review-slice/SKILL.md` and your
   contract template. The skills ship with the source project's casting as a worked
   default: Claude Opus implementors at medium effort, Claude Code orchestrating,
   **Sol 5.6 (high effort)** reviewing HBR slices, and **Terra 5.6 (high effort)**
   reviewing ordinary code slices, launched non-interactively via the Codex CLI so the
   reviewer comes from a different model ecosystem than the implementor. Swap in your
   own models; the tiering and pinned fail-closed launches are the part to keep.
6. Run your first `/plan-package EXAMPLE-01` and let the grill begin.

Filled-in example artifacts (contract, completion packet, review, session note) live in
[docs/examples/example-slice/](docs/examples/example-slice/).

## The levers

The framework is deliberately tunable. These are the knobs that mattered in practice:

| Lever | Where | What it trades |
|---|---|---|
| **Slice size** | plan-package | Smaller slices → tighter review surfaces and mechanically bounded implementor latitude, at the cost of per-slice overhead (contract issuance, reviewer launch). Heuristic: one proposal subsystem; if the contract must enumerate more than one subsystem's vocabulary, split. |
| **Review tiering** | review-slice | HBR slices → your strongest reviewer (shipped default: Sol 5.6 high); ordinary code slices → a cheaper cross-ecosystem reviewer (shipped default: Terra 5.6 high via Codex CLI); doc-only slices → mechanical gate alone (the gate verifies the tier against the files actually changed, so mislabeling can't skip review). Escalate a tier on any P0/P1 or post-close defect. |
| **Per-slice approval flags** | plan-package → slice map | Planning recommends flags for HBR-touching slices; you accept or override at package approval. Flagged slices pause for your explicit go. |
| **Implementor casting & effort** | contract frontmatter | Exact model + effort per seat, recorded per slice, tuned against review-round counts from telemetry. |
| **Loop caps** | implement | Two failed attempts at one blocker → no third variation. One implementor restart per slice. Then stop and escalate compactly. Caps convert runaway sessions into decisions. |
| **Restart policy** | run-slice | Continue one live implementor across rounds (context intact) vs. a planned artifact-based restart when context balloons or remediation is mostly deletion. Restarts re-enter from committed artifacts only — never transcript summaries. |
| **Context-load check** | implement | Between slices, weigh what the session carries: mostly spent material → recommend a fresh session (committed artifacts guarantee nothing is lost); still-hot reference base → stay. |
| **Usage headroom** | run-slice preflight | Confirm the account usage window with the owner before dispatch; never estimate from telemetry alone — windows are account-wide and a fresh session doesn't reset them. |
| **Grill depth** | plan-package | How adversarially planning interrogates scope. Every ambiguity resolved here is a review round or an exception you don't pay for later. |
| **Post-mortem cadence** | you | The compounding lever. Run one per package early on; stretch the interval as the framework stabilizes. |

## Repo layout

```
AGENTS.md                          project memory template — fill in, auto-loads every session
docs/
  AGENT_GOVERNANCE.md              the human-readable framework reference
  DECISION_LEDGER.md               append-only rulings (starter)
  work-packages/
    STATUS.md                      status cockpit template — the first-read for any session
    <PACKAGE>/                     one folder per package (created by /plan-package)
      <PACKAGE>_PROPOSAL.md
      slices/<SLICE>/              contract.md, completion.md, review.md, exception-NN.md
  session-notes/                   dated narrative, one note per significant closure
  examples/example-slice/          filled-in example artifacts
.claude/skills/                    the six phase skills (the operative rules)
.githooks/                         pre-commit + pre-merge-commit → slice-check precommit
scripts/
  slice-check.mjs                  deterministic gates, audit, derived telemetry
  checks-summary.mjs               one-line-per-check wrapper for required checks
```

## Adapting to other harnesses

The artifact state machine and the git hooks are **provider-neutral** — they hold under
any agent that commits through git. Only the orchestration binding (skills, subagent
dispatch, wake-on-completion) is harness-specific; this repo ships the Claude Code
binding. To bind another harness, port the six skill files to its prompt-loading
mechanism and solve implementor isolation (fresh context per slice) and
wake-on-completion there. Never fork the framework per provider — a new harness gets a
new binding, not a new rulebook. Until a binding exists, a session on that harness must
refuse governed work rather than approximate it.
