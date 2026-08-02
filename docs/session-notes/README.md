# Session notes

Dated narrative — the durable story of what happened and why, often cross-package.
One note per significant closure (slice closeout, package outcome, post-mortem,
incident). The close gate requires a note referencing `<PACKAGE>/<SLICE>` to be staged
in every closing commit.

Naming: `YYYY-MM-DD-<topic>.md`, e.g. `2026-03-14-core01-s2-closeout.md`.

A closeout note carries: what was built, review outcome and remediation, exceptions,
and the telemetry block (git-derived from `slice-check telemetry` + the self-reported
fields from the completion and review packets). Point-in-time git details (SHAs,
branches) belong here — not in the status cockpit, which stays current-state-only.

Post-mortem notes additionally carry an **open items** list; the next post-mortem's
grounding step dispositions every item or explicitly carries it forward.
