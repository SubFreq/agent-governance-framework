# Decision Ledger

The single home for rulings on this project. Rules:

- Entries are numbered `RUL-<n>`, **append-only**, one ruling per entry, plain language,
  with who ruled and when. Never renumber, rewrite, or delete an entry; a reversed ruling
  gets a new entry citing the old one.
- Other documents (contracts, proposals) **cite** entries; they never restate or re-ask
  them. A model needing a settled ruling reads it here.
- Recording a ruling anywhere else, or re-asking the owner a question this ledger
  answers, is a defined violation under
  [`docs/AGENT_GOVERNANCE.md`](AGENT_GOVERNANCE.md) §6.
- Rulings that predate this ledger stay where they landed; add pointer entries to locate
  them.
- The pre-commit hook enforces append-only mechanically. Structural exceptions (a
  restructure) require the owner's ruling and an owner-run `--no-verify` commit, pinned
  in `scripts/slice-check.mjs` (`LEDGER_RESTRUCTURES`).

Entry format:

```
**RUL-<n>** — <the ruling, in plain language>. (<who ruled>, <YYYY-MM-DD>)
```

---

<!-- Entries begin below. Your first entries will typically come from your first
     /plan-package grill: scope rulings, then the package-approval entry itself. -->
