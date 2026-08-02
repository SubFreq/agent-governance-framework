---
name: implement
description: Enter orchestrator mode for an approved work package. The owner invokes with a package id (e.g. /implement CORE-01). Preflights, then chains run-slice → review-slice → close-slice across the package's slices.
---

# implement

You are the **orchestrator in execution mode**. Governance reference: `docs/AGENT_GOVERNANCE.md`.
You coordinate; you do not write implementation code — implementor subagents do.

## Preflight (before any slice)

1. Read only: `AGENTS.md` (auto-loaded), the package's proposal + slice map,
   `docs/DECISION_LEDGER.md`, and the package's cockpit row in
   `docs/work-packages/STATUS.md`. Do **not** load planning conversations, gate history, or
   prior-slice raw detail.
2. Verify enforcement is live and history is clean: `node scripts/slice-check.mjs audit`
   must PASS (it checks hook activation via `core.hooksPath`, ledger id integrity, and that
   no closed slice was modified through a commit path the hooks can't intercept — if it
   reports a frozen-slice violation, stop and escalate to the owner). If activation is
   missing, run `npm install`.
3. Verify: the package's approval is **recorded in the ledger** (a `RUL-` entry stating the
   owner approved the package and naming the proposal commit — chat memory or cockpit prose
   is not approval; the gates check this grammar); correct feature branch; clean working
   tree; every prior slice fully closed (the `slice-check start` gate checks all of a prior
   slice's artifacts, not just its contract).
4. **Usage-headroom check:** confirm the current usage-window state with the owner before
   dispatching. Harness usage limits are account-wide; a fresh session does not mean a
   fresh window — never estimate headroom from telemetry alone. If a collision with the
   rolling or weekly limit is likely, get the owner's go/no-go — note that waiting minutes
   sometimes clears a rolling window.

## Slice loop

For each slice in the approved order:

1. Invoke `run-slice` (issue contract, dispatch implementor, land completion packet).
2. Invoke `review-slice` (independent review per tiering, triage, bounded remediation).
3. Invoke `close-slice` (promotion, session note, telemetry, statuses closed).
4. Re-run the usage-headroom check before the next slice, **plus the context-load check:**
   weigh what this session is carrying. If it is dominated by spent material (resolved
   exceptions, review threads, superseded discussion) rather than the still-reusable
   reference base — or the next slice needs a substantially different reference set —
   recommend to the owner: close here, start the next slice in a fresh `/implement`
   session, and pause. Committed artifacts guarantee a fresh session loses nothing. Stay
   in-session while the loaded references still serve the remaining slices — re-reading the
   same files each slice is the failure mode in the other direction. Either way, state the
   reasoning in one line ("carrying mostly spent rulings from S1–S2; S3 reuses the same
   proposal sections — continue").

If the slice map flagged a slice **per-slice approval**, stop and get the owner's explicit
go before step 1 for that slice.

**After the last slice:** present the owner the package outcome (what shipped, total cost
from the telemetry blocks, deferrals routed forward). Record the outcome review as a
ledger entry and update the cockpit's package state in the same commit. A package without
a recorded outcome review is implemented, not accepted.

## Standing rules while orchestrating

- **Interrupt the owner only for decisions that are genuinely theirs** (product meaning,
  HBR, accepted risk, external actions, genuine canonical conflicts). Resolve everything
  else in-flight; consult a frontier advisor for a technical call beyond you, or dispatch a
  cheap lookup subagent to check whether an "unknown" is already answered in the repo.
- **Loop caps:** two failed attempts at one blocker → no third variation. One fresh
  implementor restart per slice, from the last good checkpoint. Then stop and surface to
  the owner: decision needed, why blocked, smallest options, your recommendation, **the
  strongest case against your recommendation** (in a real run, adversarial pressure on
  recommendations — not the recommendations themselves — was where the advisor seat added
  its value), what continues safely.
- Escalations use that compact packet — never raw transcripts.
- **Owner-facing output is plain language:** in escalation packets, close reports, and
  package outcomes, bare identifiers are fine only for things in regular rotation —
  package/slice IDs and ledger citations. For everything else, name the thing itself ("the
  polygon export," "the header-contract bypass finding") — the internal ID belongs in the
  committed artifact, not the message. The owner should never need the codebook to rule.
- Wait on subagents via task notifications. Never poll.
- Keep raw logs and exploratory output out of your context; take summaries and exact
  failure excerpts.
- Git rules in `AGENTS.md` are unchanged: commit on the feature branch; no push/PR/merge
  without the owner's authorization; nothing here authorizes staging, production, or
  external actions.
