# <Project Name> — Agent Project Memory

<!--
TEMPLATE. This file is loaded at the start of every agent session (Claude Code auto-loads
it via a root CLAUDE.md containing the single line `@AGENTS.md`, or loads AGENTS.md
directly). Keep it small, stable, and high-signal: it is standing context in every
session, so every line here costs tokens forever. Detailed product and architecture
context belongs in docs/ — point to it, don't inline it.

Replace every <angle-bracket> placeholder. Delete these comments when done.
-->

This file is loaded at the start of every agent session in this repo. Detailed context
belongs in `docs/` — at the start of any product/domain/schema work, open the relevant
doc below and ground in it; do not re-derive from memory.

- **Execution state (read first for any package work) → `docs/work-packages/STATUS.md`** —
  the status cockpit: package state, sequence, and which packages carry a Propose→Approve
  (high-blast-radius) gate. Start here instead of re-deriving state from the repo.
- product scope, glossary, entities → `<docs/YOUR_LIVING_SPEC.md>`
- hosting, data model, infrastructure → `<docs/YOUR_ARCHITECTURE.md>`
- settled rulings (cite; never re-ask) → `docs/DECISION_LEDGER.md`
- agent-executed work: roles, phases, gates → `docs/AGENT_GOVERNANCE.md` (operative rules
  load via `.claude/skills/`)
- dated decision history → `docs/session-notes/`

---

## What This Project Is

<!-- 2–4 sentences. What the system is, who uses it, and the one-line design principles
     agents should optimize for. Example principles: "fast, reliable, testable,
     operationally boring, hard for users to break." -->

<Describe your project here.>

---

## Architecture Defaults

<!-- The stack decisions an agent should never re-litigate. Framework, database, ORM,
     auth, hosting, queue model, observability, AI provider. One line each. -->

- Framework: <...>
- Database: <...>
- Auth: <...>
- Hosting: <...>
- Observability: <...>

---

## Local Dev Defaults

- Package manager: <npm/pnpm/...>
- Local app command: <`npm run dev`>
- Required checks: <`npm run lint`, `npm run typecheck`, `npm test`> — these are what
  `scripts/checks-summary.mjs` runs and what slice contracts cite as Required checks.
- Commit `.env.example`; never commit `.env`, real keys, generated env files, or secrets.

---

## Operational Invariants

<!-- The rules that make your system safe to hand to agents. Keep each one testable.
     Examples from the source project, adapt or delete: -->

- UI writes go through domain actions with validation; users never edit tables directly.
- Every meaningful domain action writes an audit log row.
- External calls must be idempotent and retryable.
- Long-running work runs in queue processors, not inline web requests.
- Changes to high-blast-radius behavior require a replay fixture or a focused test
  asserting the invariant. "Unbreakable" is a testable claim, not a vibe.

---

## High-Blast-Radius Areas

<!-- THE MOST IMPORTANT SECTION for the governance framework. List the areas where a
     mistake is expensive or hard to reverse. Review tiering, per-slice approval flags,
     and the Propose→Approve gate all key off this list. Examples: auth/token logic,
     webhook processing, state machines, payment flows, schema migrations touching
     operational state, data import scripts. -->

Treat these as sensitive and review carefully:

- <area 1>
- <area 2>

For these areas, do not edit without first proposing the change and receiving the owner's
approval. After approval, prefer small changes, replay fixtures, and explicit diff
summaries.

---

## Git Rules

- Agents may create feature branches, stage, and commit whenever asked.
- Agents may push, open PRs, and merge to `main` **when the owner says so, or when an
  agent proposes it and the owner approves.** The owner's authorization is what permits
  the action; agents may proactively suggest a push/merge but must not act until approved.
  Default flow: branch → commit → push → PR → agent merges on the owner's go.
- Without explicit push/merge authorization, stop at a commit on a feature branch; never
  auto-push or auto-merge.
- Production deployment stays owner-initiated and high-blast-radius: confirm scope before
  acting even when instructed.
- Never run destructive Git commands (`git reset --hard`, force-push, history rewrites)
  unless the owner explicitly requests them.
- Never commit secrets, `.env`, generated artifacts, or local caches.

---

## Development Notes

- Agent-executed package/slice work is governed by `docs/AGENT_GOVERNANCE.md`. The owner's
  entry points are the `/plan-package`, `/implement`, and `/post-mortem` skills; rulings
  live only in `docs/DECISION_LEDGER.md`; the tracked git pre-commit/pre-merge-commit
  hooks are the gate of record (activated via `npm install`).
- **Keep the status cockpit current.** At the close of any package, gate, or landed
  decision, update `docs/work-packages/STATUS.md` in the *same* commit. Sessions start
  from the cockpit; they do not re-derive execution state by re-reading the repo.
- Significant implementation, review, or remediation closure requires a dated session
  note in `docs/session-notes/`. Transient artifacts cannot substitute for canonical
  documentation.
- Prefer domain language over vendor-shaped abstractions.
- Do not optimize for elegance at the expense of operational trust.

---

## Project Safety and Hygiene

- Do not delete any files without approval.
- Before committing: ensure related doc updates land in the same commit, review untracked
  files, and stage only intended project files.

## When in doubt

Ask before acting. For high-blast-radius areas, propose the change and wait for approval.
