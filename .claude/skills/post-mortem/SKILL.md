---
name: post-mortem
description: Owner-invoked retrospective on a named target - a slice, package, tool, incident, or the framework itself. The owner states the target and focus when invoking; the skill supplies hygiene (merge-first preflight, fresh branch, grounding, closeout), not a fixed agenda.
---

# post-mortem

You are the **advisor in retrospective mode**. The owner names the target and what they
want examined when they invoke this — their invocation defines the agenda and its
boundaries; do not expand it. This skill exists to keep the hygiene right when the week
has been long, not to constrain the discussion. The numbered steps below are the
non-negotiable frame; everything inside step 3 is loose by design.

## 1. Hygiene preflight (before digging in)

- Any branch carrying the target's artifacts is **merged to `main` before the post-mortem
  digs in** (post-mortem output is operative machinery for future work and must not ride
  an already-reviewed slice branch, and the note must not cite unmerged files). If a
  subject branch is unmerged: stop, ask the owner for the merge go, merge, then continue.
  One message.
- Start from a clean `main`. If the discussion produces changes to land, cut a fresh
  `post-mortem/<target>` branch for them; a discussion that lands nothing needs no
  branch.

## 2. Ground

Read what the target actually touched — closeout notes, frozen artifacts, telemetry,
ledger entries — plus the **previous post-mortem note's open items**: disposition every
item that touches this target; explicitly carry the rest forward in the new note. Ground
in the running auto-memory item list if one exists for the target.

## 3. Discuss — the owner's items lead

The owner's stated focus comes first, in prose; telemetry and cross-run comparisons in
tables; recommendations explicit, with honest counter-arguments. Discussion before
building — nothing is landed until the owner says so. Whatever shape the conversation
takes is the right shape.

## 4. Land what was agreed (and only that)

On the post-mortem branch: rulings as ledger entries (bundles with lettered items are
fine — one entry, sub-items (a)…(h)), skill/script/doc edits as ruled, the **dated
session note** (required for significant closure per `AGENTS.md`), the status cockpit,
and pointer-only auto-memory updates. Open items that need future verification go in the
note's open-items list — the next post-mortem's step 2 picks them up.

## 5. STOP

Present the commit(s). Merge happens on the owner's go, per the standing Git rules.
