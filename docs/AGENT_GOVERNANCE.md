# Agent Governance Framework

This document is the **human-readable reference** — for the owner, reviewers, and any
model needing the system map. No agent carries it as standing runtime context: the
operative rules load just-in-time through the phase skills (§4). It coordinates execution
only: it never overrides `AGENTS.md` authority rules, a high-blast-radius (HBR — the
sensitive areas listed in `AGENTS.md`) approval gate, a product ruling, or
Git/staging/production authorization.

---

## 1. Problem being governed

One person (the owner) plus a handful of models. Observed failures this framework
prevents, all seen in real runs before it existed: settled decisions re-adjudicated
mid-flight; rulings recorded outside the decision record; opaque jargon that costs the
owner deciphering time; process escapes only the owner detected (e.g. a slice declared
closed without its required documentation lifecycle); and heavy token waste from
orchestration overhead (an early orchestrator consumed ~80% of a slice's input tokens,
much of it re-entering a large context to poll unchanged status).

Design principles: **determinate over instructive** (few checkable transitions beat
instruction volume); **one home for decisions**; **plain language everywhere** (any ID or
abbreviation is glossed on first use in a document); **owner-attention and token cost are
first-class constraints**.

**Trust boundary.** The mechanical gates defend against **error, drift, and
self-certification** — a sloppy model, not a hostile one. They cannot defend against an
adversarial agent with repository write access, and nothing inside the repository can:
such an agent can edit the validator, edit the hooks, or commit with `--no-verify`.
Adversarial assurance comes from the independent reviewer, the owner's outcome review,
and the audit trail — and, if a project ever needs to resist genuine hostility,
server-side protected-branch checks (deferred, §12). Reviews of the governance tooling
itself are judged against this boundary: an attack that presupposes an adversarial agent
is recorded as accepted-residual context, not a blocking finding.

## 2. Roles

| Role | Who | Job |
|---|---|---|
| **Owner** | The human | Approves work packages, rules on escalated decisions, reviews outcomes |
| **Orchestrator** | The session the owner talks to (any capable model) | Runs the pipeline: grills plans, issues slice contracts, dispatches implementors, answers their questions, triages review findings, closes slices |
| **Advisor** | Frontier model, consulted only when needed | If the orchestrator is a lower-tier model (or hits a question beyond both it and the owner), it consults the advisor for that one technical ruling. If a frontier model is orchestrating, this role is handled by that model. |
| **Implementor** | Subagent, fresh context | Builds exactly one slice. Sees only the slice contract and the files it names. Returns a completion packet or a structured exception. |
| **Reviewer** | Fresh context that didn't implement, ideally from a different model ecosystem | Reviews the committed checkpoint against the contract. Reports findings; edits no implementation files. |

## 3. Pipeline

```mermaid
flowchart TD
    A[Task] --> B["PLANNING — orchestrator + owner<br>grill ambiguity out, record rulings in the decision ledger<br>→ work package + slice map with risk flags"]
    B --> G1{{"OWNER GATE: approve package"}}
    G1 --> C["IMPLEMENTATION — per slice<br>orchestrator issues and commits the contract,<br>dispatches one implementor subagent,<br>answers its questions in-flight<br>→ committed code + completion packet"]
    C --> D["VALIDATION<br>independent review of the committed checkpoint,<br>orchestrator triages findings,<br>one bounded remediation pass if needed<br>→ review ledger"]
    D --> E["ACCEPTANCE<br>promote durable outcomes to canonical docs,<br>dated session note, close slice artifacts<br>→ closed slice"]
    E -->|next slice| C
    E --> G2{{"OWNER GATE: outcome review<br>(package level, or per-slice where flagged)"}}
```

The planning → implementation boundary is always context-fresh: execution reads only
**committed artifacts** (package, contract, decision ledger), never the planning
conversation.

## 4. Skills — how phases start

Phase rules live as repo-versioned skills under `.claude/skills/`. Invoking a phase loads
exactly that phase's rules; nothing else about the framework sits in standing context.
The owner types only the first three; the orchestrator invokes the rest.

| Skill | Invoked by | Does |
|---|---|---|
| `/plan-package <id>` | Owner | Grill-first planning; produces the package folder, proposal, slice map with per-slice approval recommendations, and ledger entries. Stops for the owner's approval. |
| `/implement <id>` | Owner | Enters orchestrator mode for an approved package: preflight (approval, clean tree, usage headroom), then chains the three phase skills across slices. |
| `/post-mortem <target>` | Owner | Retrospective on a named target (slice, package, tool, incident, the framework itself). The owner's invocation sets the agenda; the skill enforces hygiene only — target merged to `main` first, changes on a fresh branch, prior open items dispositioned, ledger/note/cockpit closeout. |
| `run-slice` | Orchestrator | Issue + commit the contract, dispatch one implementor subagent, handle exceptions, land the completion packet. |
| `review-slice` | Orchestrator | Launch the reviewer per the tiering rule, record findings, triage, run at most one bounded remediation pass. |
| `close-slice` | Orchestrator | Promotion, session note, telemetry, statuses → closed. Blocked by `slice-check` until complete. |

Artifact templates are embedded in the skills — there are no separate template files to
drift.

## 5. Artifacts and folders

One folder per package; one folder per slice; **files never move — state lives in YAML
frontmatter** (`status: active | closed`). Closed artifacts are frozen; `slice-check`
detects edits to them.

```
docs/work-packages/<PACKAGE>/          e.g. docs/work-packages/CORE-01/
  <PACKAGE>_PROPOSAL.md                the owner-approved package document
  slices/<SLICE>/                      e.g. slices/S2/
    contract.md                        immutable once committed; new version for material change
    completion.md                      implementor's exact checks, results, and telemetry
    exception-<NN>.md                  structured stop conditions, if any
    review.md                          findings, dispositions, verification
docs/DECISION_LEDGER.md                rulings (see §6)
docs/session-notes/YYYY-MM-DD-*.md     dated narrative — the durable story, often cross-package
docs/archive/                          genuinely superseded work only
```

Every artifact's frontmatter carries `package`, `slice`, `artifact`, and `status`, plus
artifact-specific fields (the contract: version, ledger citations, `package_approval`,
`review_tier`, casting, budget; the completion packet: `checkpoint_sha` and telemetry;
the review: range, final SHA, reviewer identity, structured findings, telemetry). Strict
YAML on top for `slice-check`; readable markdown below for humans.

Commit identity is never self-referential: the slice **baseline** is derived — it is the
commit that added the contract; the implementor commits code and tests at an
**implementation checkpoint**, then commits `completion.md` naming that checkpoint in a
follow-up **evidence commit**. The gates verify ancestry (baseline → checkpoint →
reviewed SHA → close) and that nothing outside `docs/` changed after the last reviewed
commit — including in the closing commit itself.

**Closure is a status flip, not an event with content:** every slice artifact must
already be committed before the closing commit; the closing commit may only flip artifact
statuses to `closed`, add documentation (the session note, canonical updates), and stage
nothing outside `docs/`. Slice directories accept only the four artifact filenames —
unknown files are rejected, never ignored.

Handoffs are committed files. Chat-only evidence is insufficient for any phase
transition.

## 6. Decision ledger

`docs/DECISION_LEDGER.md` is the single home for rulings. Entries are numbered `RUL-<n>`,
append-only, one ruling each, in plain language, with who ruled and when.

- Contracts, proposals, and downstream docs **cite** entries (`RUL-12`); they never
  restate or re-ask them.
- A model needing a settled ruling reads the ledger; re-asking the owner a
  ledger-answered question is a defined violation.
- Recording a ruling anywhere else is a defined violation. Mechanically, `slice-check`
  verifies that every cited entry exists; detecting a contract body that *restates or
  contradicts* a ruling is prose-bin work — the reviewer checks contracts against their
  cited entries (§11).
- Rulings that predate the ledger stay where they landed; the ledger holds pointer
  entries to them. Nothing is renumbered or rewritten.
- The ledger is **mechanically append-only**: the pre-commit hook blocks edits or
  removals of existing content. An owner ruling is reversed only by a new owner ruling;
  orchestrator technical rulings by the orchestrator or above — always as a new entry
  citing the old. Justified structural edits are proposed to the owner, who alone commits
  them with `--no-verify`.
- Package approval is itself a ledger entry: when the owner approves a package, the entry
  names the package; every slice contract carries `package_approval: RUL-<n>` and the
  gates verify the entry exists and mentions the package.
- An exception that resolves ambiguity (`SPEC_CONFLICT`, `MISSING_DECISION`,
  `SCOPE_EXPANSION`, `HBR_DISCOVERY`) must carry `ruling: RUL-<n>` — the ruling lives
  here; the exception cites it.

## 7. Rules

1. **Decisions have one home** (§6).
2. **The gate of record is a git hook pair.** `.githooks/pre-commit` and
   `.githooks/pre-merge-commit` run `slice-check precommit` against the **staged index**
   — the exact prospective commit. Coverage, stated precisely: every `git commit` form
   (`-a`, pathspecs, aliases, GUIs that use commit machinery) and non-conflicted merges.
   Git provides **no hook** for plain `cherry-pick`, `revert`, or rebase — those are
   prohibited on governed artifacts by prose (`AGENTS.md` bars history rewrites) and are
   **detected by `slice-check audit`**, which runs standalone and inside every `start`
   gate, so a bypass surfaces at the next phase boundary instead of silently persisting.
   The hooks are inert until activated: `npm install` (via the `prepare` script) sets
   `core.hooksPath`; every advisory gate and the audit **refuse to run** when it is
   unset, so governed work cannot proceed ungated in a fresh clone.
   The gate blocks: ledger changes that aren't pure appends with unique, strictly
   increasing ids; any change under a closed slice; deletion of slice artifacts;
   unrecognized filenames in slice directories; contract changes beyond the status field
   without a version bump; malformed artifact frontmatter; and any `active → closed`
   transition that fails the full close gate — which requires the whole lifecycle to
   **predate** the closing commit (contract, completion, review committed earlier; the
   closing commit may only flip statuses, add documentation, and stage nothing outside
   `docs/`), valid schemas, existing cited ledger entries, a real package-approval entry,
   review coverage of every implementation change from the contract commit through the
   prospective tree, settled findings, and a session note **in the staged tree**. The
   skill-run `slice-check start|review|close` commands are **advisory** — they let a
   phase fix problems before committing; the hook re-proves everything. Bypass
   (`--no-verify`) is owner-only. A model's claim of compliance is never the gate.
3. **Implementors cannot reopen settled questions** — structurally: their context
   contains the contract and named files only, never the deliberation that produced them.
4. **The owner is interrupted only for decisions that are genuinely theirs.** The
   orchestrator resolves everything else in-flight — consulting the advisor or a cheap
   lookup agent when needed. Loop caps: after **two failed attempts** at the same
   blocker, no third variation; the orchestrator may restart **one** fresh implementor
   from the last good checkpoint per slice; past that it stops and surfaces the issue to
   the owner with a recommendation.
5. **Every handoff is a committed file** with YAML frontmatter (§5).
6. **Phase rules load just-in-time** via skills (§4); no long protocol doc in standing
   context.
7. **Review effort matches risk.** The source project's casting, kept as a worked
   default (substitute your own models — the tiering is the point): HBR-touching slices →
   Sol 5.6 high effort; non-HBR code slices → Terra 5.6 high effort (cross-ecosystem
   review at lower cost); doc-only slices → `slice-check` alone, and the gate verifies
   the declared tier against the actual changed files — a slice that touches code cannot
   close without independent review regardless of its label. All reviewer launches are
   pinned and fail-closed: a failed pinned launch stops and records an exception, never
   retries with weakened controls. Escalation: a P0/P1 on a Terra-reviewed slice, or a
   post-close defect traced to one, escalates the package's remaining slices to Sol.
8. **Usage-headroom preflight.** Before dispatching a slice, the orchestrator confirms
   the current usage-window state with the owner (harness usage limits are account-wide;
   a fresh session does not mean a fresh window — never estimate headroom from telemetry
   alone). Likely collision → owner go/no-go before dispatch.

## 8. The owner's interaction contract

The owner participates at: **package approval** (after the grill), **escalated
decisions** (product, HBR, accepted risk, external actions, genuine canonical conflicts),
**per-slice approval where flagged** (planning recommends the flag for HBR-touching
slices; the owner accepts or overrides at package approval), and **outcome review**.
Anything else reaching the owner — or any process escape the owner must detect themselves
— is by definition a framework failure, recorded as such.

Escalations are compact: the decision needed, why it blocks, smallest viable options, a
recommendation, and what proceeds safely meanwhile.

## 9. Telemetry

Derived, not dictated: `slice-check telemetry <PKG> <SLICE>` computes phase timings and
counts from git itself (contract, checkpoint, evidence, review, and close commit
timestamps; exception and commit counts). Models self-report only what git cannot see —
token counts where the harness exposes them (else `not exposed`), turns, and
owner-message counts — as a small `telemetry` block in the completion and review
frontmatter, which the close gate requires. `close-slice` pastes the derived block plus
self-reports into the session note. Deep analysis belongs in a `/post-mortem` session,
not inline.

## 10. Provider-binding register

The artifact state machine and the git pre-commit gates are provider-neutral — they hold
under any harness that commits through git — but the orchestration binding (skills,
subagents, wake-on-completion) ships here for Claude Code only. A session on an unbound
harness encountering governed work must not run it: stop and tell the owner the binding
isn't built. The source project's register, kept as a worked example (its second column
was the Codex CLI):

| Concern | Claude Code (shipped) | Codex CLI (blocked until bound) |
|---|---|---|
| Orchestrator | The interactive session | Not bound — do not run governed slices |
| Implementor isolation | Task subagent (own context) or worktree session | Fresh `codex exec` session (planned) |
| Waking on completion | Native task notification — no polling | Needs wrapper; solve at binding time |
| Phase rules | Skills (`.claude/skills/`) | Prompt files / AGENTS.md include (planned) |
| Mechanical gates | Git pre-commit hook → `slice-check precommit` | **Same hook — already provider-neutral** |
| Reviewer launch | Codex CLI (`codex exec`), pinned + fail-closed | Native when Sol orchestrates |
| Usage limits | Owner-confirmed at dispatch | CLI-reported usage |

Never fork per-provider frameworks; a new provider gets a new column, not a new document.

## 11. Enforcement bins

**Bin (a) — prose rules models follow:** grill before approval (topic-grouped batches);
contract-only scope with `AGENTS.md` supremacy (a contract that omits an
`AGENTS.md`-required canonical source is *incomplete* — the implementor stops with an
exception rather than reading around it or skipping it); reviewer check that contract
bodies do not restate or contradict their cited ledger entries; stop-on-ambiguity via
structured exception; plain language; loop caps; escalation format; per-slice-approval
flags; reviewer launch discipline; canonical promotion at closure (proposal/cockpit
updates — verified by outcome review, not by the gate); the prohibition on
`cherry-pick`/`revert`/rebase over governed artifacts (audit-detected, §7 rule 2); review
finding dispositions (`REQUIRED` / `DEFERRED` / `REJECTED` / `OWNER_DECISION` —
orchestrator-owned); the advisory `slice-check start|review` commands.

**Bin (b) — mechanisms tooling enforces:** the git pre-commit gate of record (§7 rule 2 —
ledger append-only, frozen slices, contract versioning, schema validation, closure
lifecycle, review coverage of the implementation range); implementor context isolation
(native subagents); event-driven waking (native — the polling failure class is
structurally absent); derived telemetry (`slice-check telemetry`).

## 12. Deferred, with activation triggers

- **Parallel-slice coordination rules** — when two implementors first run concurrently.
- **Telemetry aggregation tooling** — when ≥3 slices of boundary telemetry exist.
- **Automated phase kickoff / scheduling** — when manual kickoff demonstrably delays
  work.
- **Contract linter beyond `slice-check`** — when a malformed contract first slips past
  approval.
- **Additional harness bindings** (wake wrapper, phase-rule loading) — when another
  harness next orchestrates or implements; the git gates already hold there (§10).
- **Harness session-log parsing for exact token telemetry** — when derived-plus-
  self-reported telemetry proves insufficient for a real decision.
- **Server-side protected-branch checks** — when the trust boundary (§1) must extend to
  adversarial agents.
- **Further review-tier scale-back** — when review telemetry shows cost without findings
  on low-risk slices.
