# Status Cockpit

**Purpose:** the single source of current truth for execution — package state, sequence,
and which packages carry a Propose→Approve (high-blast-radius) gate. Keep it current;
keep everything else derivable.

> **Fresh session? Read this file first**, then open the named proposal/note for the
> *active* package. Do **not** re-derive execution state by re-reading the whole repo —
> this cockpit + the active package's doc is the intended entry path. Depth lives in
> `docs/session-notes/` (dated narrative) and the package proposals. This cockpit
> summarizes **state**; those carry the detail.

**Last updated:** <YYYY-MM-DD>.

---

## 1. Sequence & gates

<!-- A dependency diagram of your packages. Shape encodes the gate: use {{double-brace}}
     nodes for packages carrying an HBR Propose→Approve gate, [plain] nodes otherwise. -->

```mermaid
flowchart TD
  P1{{"PKG-01 · <name — HBR gated>"}}
  P2["PKG-02 · <name>"]
  P1 --> P2
```

## 2. Package state

| Package | State | Gate | Notes |
|---|---|---|---|
| PKG-01 | `PLANNED / APPROVED / BUILDING / DONE` | HBR / — | approval: RUL-<n>; active slice; next step |

## 3. Decisions landed (pointers only)

<!-- One line per landed decision cluster: date, RUL range, one-phrase summary.
     The ledger holds the content; this table is the map. -->

| Date | Rulings | What |
|---|---|---|
| <YYYY-MM-DD> | RUL-<a>–RUL-<b> | <one phrase> |
