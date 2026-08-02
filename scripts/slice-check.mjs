#!/usr/bin/env node
/**
 * slice-check — deterministic phase-transition gates for the agent governance framework.
 * See docs/AGENT_GOVERNANCE.md §7. Enforcement is authoritative in `precommit` mode, which a
 * tracked git pre-commit hook (.githooks/pre-commit) runs against the STAGED INDEX — the exact
 * prospective commit — covering every commit vector (-a, pathspec, alias, merge, GUI).
 *
 * Usage:
 *   node scripts/slice-check.mjs start  <PACKAGE> <SLICE>   advisory gate before implementor dispatch
 *   node scripts/slice-check.mjs review <PACKAGE> <SLICE>   advisory gate before reviewer launch
 *   node scripts/slice-check.mjs close  <PACKAGE> <SLICE>   advisory gate before the closing commit
 *   node scripts/slice-check.mjs telemetry <PACKAGE> <SLICE>  emit git-derived telemetry block
 *   node scripts/slice-check.mjs audit                      history-integrity backstop
 *   node scripts/slice-check.mjs precommit                  authoritative; run by .githooks/pre-commit
 *
 * Advisory modes read the working tree so a skill can fix problems before committing; `precommit`
 * re-proves everything against staged content and is the gate of record. Bypassing it
 * (`git commit --no-verify`) is reserved for the owner.
 *
 * Exit codes: 0 pass; 1 usage/internal error; 2 gate failure (blocks the commit in precommit mode).
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import yaml from "js-yaml";

let ROOT;
try {
  ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  }).trim();
} catch {
  console.error("slice-check: not inside a git repository");
  process.exit(1);
}
const WP_REL = "docs/work-packages";
const NOTES_REL = "docs/session-notes";
const LEDGER_REL = "docs/DECISION_LEDGER.md";

/**
 * Owner-acknowledged ledger restructures. The ledger is append-only at the byte level;
 * the one sanctioned exception is a restructure the owner has ruled on, pinned here
 * cryptographically: the chain must arrive at the exact pre-restructure bytes (`before`),
 * and resumes only from the exact post-restructure bytes (`after`, `afterLength` in string
 * code units). Any other rewrite — including a different edit at the same commit — still
 * fails the audit. Entries are added only with a ledger ruling authorizing the restructure.
 *
 * Example entry:
 *   { before: "<sha256 of pre-restructure file>", after: "<sha256 of post-restructure prefix>",
 *     afterLength: 12345, ruling: "RUL-<n>" }
 */
const LEDGER_RESTRUCTURES = [];
const sha256 = (text) => createHash("sha256").update(text ?? "", "utf8").digest("hex");
/** True when prev→next is exactly an owner-acknowledged restructure seam (next may extend `after`). */
function acknowledgedRestructure(prev, next) {
  if (typeof prev !== "string" || typeof next !== "string") return false;
  return LEDGER_RESTRUCTURES.some(
    (r) => sha256(prev) === r.before && next.length >= r.afterLength && sha256(next.slice(0, r.afterLength)) === r.after,
  );
}
const SLICE_PATH_RE = /^docs\/work-packages\/([^/]+)\/slices\/([^/]+)\/(.+)$/;

function git(args, allowFail = false) {
  try {
    return execFileSync("git", args, {
      encoding: "utf8",
      cwd: ROOT ?? process.cwd(),
      stdio: ["pipe", "pipe", "pipe"],
      maxBuffer: 32 * 1024 * 1024,
    }).replace(/\n$/, "");
  } catch (err) {
    if (allowFail) return null;
    throw err; // fail closed: an unexpected git failure must not read as "no result"
  }
}

/**
 * Raw `git show` — exact blob bytes with NO trailing-newline normalization. The ledger
 * byte-level append-only checks must see every byte, including the terminal newline
 * (`git()` strips one, which would let a final-newline edit pass silently).
 */
function gitShowRaw(spec) {
  try {
    return execFileSync("git", ["show", spec], {
      encoding: "utf8",
      cwd: ROOT ?? process.cwd(),
      stdio: ["pipe", "pipe", "pipe"],
      maxBuffer: 32 * 1024 * 1024,
    });
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Tree access: 'worktree' (advisory modes), 'index' (precommit), plus HEAD.
// ---------------------------------------------------------------------------

const Tree = {
  read(source, rel) {
    if (source === "worktree") {
      try {
        return readFileSync(join(ROOT, rel), "utf8");
      } catch {
        return null;
      }
    }
    if (source === "index") return git(["show", `:0:${rel}`], true);
    if (source === "head") return git(["show", `HEAD:${rel}`], true);
    throw new Error(`bad source ${source}`);
  },
  /** List files under a directory prefix (relative paths). */
  list(source, relDir) {
    if (source === "worktree") {
      const abs = join(ROOT, relDir);
      if (!existsSync(abs)) return [];
      return readdirSync(abs, { recursive: true })
        .map(String)
        .filter((f) => {
          try {
            return statSync(join(abs, f)).isFile();
          } catch {
            return false;
          }
        })
        .map((f) => `${relDir}/${f}`);
    }
    const args =
      source === "index"
        ? ["ls-files", "--cached", "--", relDir]
        : ["ls-tree", "-r", "--name-only", "HEAD", "--", relDir];
    const out = git(args, true);
    return out ? out.split("\n").filter(Boolean) : [];
  },
};

// ---------------------------------------------------------------------------
// Frontmatter: strict YAML block, fail-closed on malformed/duplicate keys.
// ---------------------------------------------------------------------------

function frontmatter(text, label, errors) {
  if (text === null || text === undefined) return null;
  if (!text.startsWith("---\n")) {
    errors.push(`${label}: missing YAML frontmatter opening delimiter`);
    return null;
  }
  const m = text.slice(4).match(/\n---[ \t]*(\n|$)/);
  if (!m) {
    errors.push(`${label}: missing YAML frontmatter closing delimiter`);
    return null;
  }
  const block = text.slice(4, 4 + m.index);
  let doc;
  try {
    doc = yaml.load(block); // js-yaml throws on duplicate keys — fail closed
  } catch (e) {
    errors.push(`${label}: invalid YAML frontmatter (${e.message.split("\n")[0]})`);
    return null;
  }
  if (typeof doc !== "object" || doc === null || Array.isArray(doc)) {
    errors.push(`${label}: frontmatter must be a YAML mapping`);
    return null;
  }
  return doc;
}

const RUL_RE = /^RUL-\d+$/;
const SHA_RE = /^[0-9a-f]{7,40}$/;

function requireFields(fm, label, fields, errors) {
  for (const f of fields) {
    const v = f.split(".").reduce((o, k) => (o == null ? o : o[k]), fm);
    if (v === undefined || v === null || v === "") errors.push(`${label}: missing required field '${f}'`);
  }
}

// ---------------------------------------------------------------------------
// Ledger helpers.
// ---------------------------------------------------------------------------

function ledgerText(source) {
  return Tree.read(source, LEDGER_REL) ?? Tree.read("head", LEDGER_REL);
}

function ledgerEntry(source, id) {
  const text = ledgerText(source);
  if (!text) return null;
  const re = new RegExp(`^\\*\\*${id}\\*\\*([\\s\\S]*?)(?=^\\*\\*RUL-\\d+\\*\\*|(?![\\s\\S]))`, "m");
  return text.match(re)?.[0] ?? null;
}

function checkCitations(fm, label, source, errors) {
  const cites = Array.isArray(fm.citations) ? fm.citations : [];
  if (!cites.some((c) => RUL_RE.test(String(c)))) {
    errors.push(`${label}: citations must include at least one decision-ledger entry (RUL-<n>)`);
  }
  for (const c of cites) {
    if (!RUL_RE.test(String(c)))
      errors.push(`${label}: citation ${c} is not a RUL-<n> ledger id — every citation must validate`);
    else if (!ledgerEntry(source, c))
      errors.push(`${label}: cited ${c} does not exist in ${LEDGER_REL}`);
  }
}

// ---------------------------------------------------------------------------
// Artifact schemas.
// ---------------------------------------------------------------------------

function sliceRel(pkg, slice, file) {
  return `${WP_REL}/${pkg}/slices/${slice}/${file}`;
}

function loadArtifact(source, pkg, slice, file, errors) {
  const rel = sliceRel(pkg, slice, file);
  const text = Tree.read(source, rel);
  if (text === null) return null;
  const fm = frontmatter(text, rel, errors);
  if (!fm) return null;
  if (fm.package !== pkg || fm.slice !== slice)
    errors.push(`${rel}: frontmatter package/slice does not match ${pkg}/${slice}`);
  return { rel, text, fm };
}

function checkContract(source, pkg, slice, errors) {
  const a = loadArtifact(source, pkg, slice, "contract.md", errors);
  if (!a) {
    errors.push(`missing contract: ${sliceRel(pkg, slice, "contract.md")}`);
    return null;
  }
  const { fm, rel } = a;
  requireFields(
    fm,
    rel,
    ["artifact", "status", "version", "created", "citations", "package_approval", "review_tier", "casting.implementor", "casting.reviewer"],
    errors,
  );
  if (fm.artifact !== "contract") errors.push(`${rel}: artifact must be "contract"`);
  if (!["active", "closed"].includes(fm.status)) errors.push(`${rel}: status must be active|closed`);
  if (!["code", "doc-only"].includes(fm.review_tier)) errors.push(`${rel}: review_tier must be code|doc-only`);
  if (!Number.isInteger(fm.version) || fm.version < 1) errors.push(`${rel}: version must be a positive integer`);
  checkCitations(fm, rel, source, errors);
  if (typeof fm.package_approval === "string" && RUL_RE.test(fm.package_approval)) {
    const entry = ledgerEntry(source, fm.package_approval);
    if (!entry) {
      errors.push(`${rel}: package_approval ${fm.package_approval} does not exist in the ledger`);
    } else {
      // The entry must be an actual approval record: "<owner> approved <PKG> ... <proposal sha>",
      // and the named proposal commit must actually exist in this repository.
      const approvalRe = new RegExp(`\\bapproved\\b[\\s\\S]{0,200}?\\b${pkg}\\b`, "i");
      const tokens = [...entry.matchAll(/\b[0-9a-f]{7,40}\b/g)].map((m) => m[0]);
      if (!approvalRe.test(entry) || !tokens.some((t) => resolveCommit(t)))
        errors.push(
          `${rel}: ledger entry ${fm.package_approval} is not a package-approval record for ${pkg} ` +
          `(it must state that the owner approved ${pkg} and name a proposal commit that resolves in this repository; see plan-package §8)`,
        );
    }
  } else {
    errors.push(`${rel}: package_approval must be a RUL-<n> ledger entry recording the owner's approval of ${pkg}`);
  }
  return a;
}

/** The contract's baseline is derived, never self-referenced: the commit that first added it. */
function contractBaseline(pkg, slice) {
  const rel = sliceRel(pkg, slice, "contract.md");
  const out = git(["log", "--diff-filter=A", "--format=%H", "--", rel], true);
  if (!out) return null;
  const lines = out.split("\n").filter(Boolean);
  return lines[lines.length - 1] ?? null;
}

function resolveCommit(sha) {
  if (typeof sha !== "string" || !SHA_RE.test(sha)) return null;
  return git(["rev-parse", "--verify", `${sha}^{commit}`], true);
}

function isAncestor(a, b) {
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", a, b], { cwd: ROOT, stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

function diffNames(a, b) {
  const out = git(["diff", "--name-only", `${a}..${b}`], true);
  return out ? out.split("\n").filter(Boolean) : [];
}

const isDocPath = (p) => p.startsWith("docs/");

function checkCompletion(source, pkg, slice, errors) {
  const a = loadArtifact(source, pkg, slice, "completion.md", errors);
  if (!a) {
    errors.push(`missing completion packet: ${sliceRel(pkg, slice, "completion.md")}`);
    return null;
  }
  const { fm, rel } = a;
  requireFields(fm, rel, ["artifact", "status", "checkpoint_sha", "telemetry"], errors);
  if (fm.artifact !== "completion") errors.push(`${rel}: artifact must be "completion"`);
  checkTelemetry(fm, rel, errors);
  const checkpoint = resolveCommit(fm.checkpoint_sha);
  if (!checkpoint) {
    errors.push(`${rel}: checkpoint_sha does not name a commit in this repository`);
    return { ...a, checkpoint: null };
  }
  const head = git(["rev-parse", "HEAD"], true);
  if (head && !isAncestor(checkpoint, head))
    errors.push(`${rel}: checkpoint ${fm.checkpoint_sha} is not an ancestor of HEAD`);
  const baseline = contractBaseline(pkg, slice);
  if (!baseline)
    errors.push(
      `${rel}: no committed contract history — the contract must be committed (creating the slice ` +
      `baseline) before implementation, in an earlier commit than the one being checked`,
    );
  else if (!isAncestor(baseline, checkpoint))
    errors.push(`${rel}: checkpoint does not descend from the contract commit ${baseline.slice(0, 7)} (the slice baseline)`);
  return { ...a, checkpoint, baseline };
}

const DISPOSITIONS = ["REQUIRED", "DEFERRED", "REJECTED", "OWNER_DECISION"];

function checkReview(source, pkg, slice, errors) {
  const a = loadArtifact(source, pkg, slice, "review.md", errors);
  if (!a) return null;
  const { fm, rel } = a;
  requireFields(
    fm,
    rel,
    ["artifact", "status", "reviewed_range", "final_reviewed_sha", "verdict", "reviewer.selected", "reviewer.runtime", "findings", "telemetry"],
    errors,
  );
  if (fm.artifact !== "review") errors.push(`${rel}: artifact must be "review"`);
  checkTelemetry(fm, rel, errors);
  if (!Array.isArray(fm.findings)) {
    errors.push(`${rel}: findings must be a YAML array (empty [] when none)`);
  } else {
    fm.findings.forEach((f, i) => {
      const tag = `${rel}: findings[${i}]`;
      if (!f || typeof f !== "object") return errors.push(`${tag}: must be a mapping`);
      if (!["P0", "P1", "P2", "P3"].includes(f.severity)) errors.push(`${tag}: severity must be P0..P3`);
      if (!DISPOSITIONS.includes(f.disposition)) errors.push(`${tag}: disposition must be one of ${DISPOSITIONS.join("|")}`);
      if (f.disposition === "REQUIRED" && f.state !== "VERIFIED")
        errors.push(`${tag}: REQUIRED finding must reach state VERIFIED before closure (state is '${f.state}')`);
      if (f.disposition === "OWNER_DECISION" && !(typeof f.ruling === "string" && RUL_RE.test(f.ruling)))
        errors.push(`${tag}: OWNER_DECISION finding must carry ruling: RUL-<n>`);
      else if (f.disposition === "OWNER_DECISION" && !ledgerEntry(source, f.ruling))
        errors.push(`${tag}: ruling ${f.ruling} does not exist in the ledger`);
      if (f.state === "DISPUTED") errors.push(`${tag}: DISPUTED findings block closure`);
    });
  }
  const finalSha = resolveCommit(fm.final_reviewed_sha);
  if (!finalSha) errors.push(`${rel}: final_reviewed_sha does not name a commit`);
  // reviewed_range must be a real range: <baseline>..<final_reviewed_sha>.
  const rangeMatch = typeof fm.reviewed_range === "string" && fm.reviewed_range.match(/^([0-9a-f]{7,40})\.\.([0-9a-f]{7,40})$/);
  if (!rangeMatch) {
    errors.push(`${rel}: reviewed_range must be "<baseline-sha>..<final-reviewed-sha>"`);
  } else {
    const left = resolveCommit(rangeMatch[1]);
    const right = resolveCommit(rangeMatch[2]);
    const baseline = contractBaseline(pkg, slice);
    if (!left || (baseline && left !== baseline))
      errors.push(`${rel}: reviewed_range must start at the contract commit ${baseline?.slice(0, 7) ?? "(unknown)"} (the slice baseline)`);
    if (!right || (finalSha && right !== finalSha))
      errors.push(`${rel}: reviewed_range must end at final_reviewed_sha`);
  }
  return { ...a, finalSha };
}

function checkTelemetry(fm, rel, errors) {
  const t = fm.telemetry;
  if (!t || typeof t !== "object") return; // requireFields already reported absence
  for (const k of ["wall_time", "turns", "owner_messages", "tokens"]) {
    if (t[k] === undefined || t[k] === null || t[k] === "")
      errors.push(`${rel}: telemetry.${k} required (use "not exposed" when the harness hides it)`);
  }
}

const EXCEPTION_KINDS = [
  "SPEC_CONFLICT", "MISSING_DECISION", "SCOPE_EXPANSION", "HBR_DISCOVERY",
  "BLOCKER", "VERIFICATION_FAILURE", "EXTERNAL_ACTION_REQUIRED",
];
const RULING_KINDS = ["SPEC_CONFLICT", "MISSING_DECISION", "SCOPE_EXPANSION", "HBR_DISCOVERY"];

function checkExceptions(source, pkg, slice, errors) {
  const dir = `${WP_REL}/${pkg}/slices/${slice}`;
  for (const rel of Tree.list(source, dir)) {
    const file = rel.slice(dir.length + 1);
    if (!/^exception-\d+\.md$/.test(file)) continue;
    const a = loadArtifact(source, pkg, slice, file, errors);
    if (!a) continue;
    if (a.fm.artifact !== "exception") errors.push(`${rel}: artifact must be "exception"`);
    if (!EXCEPTION_KINDS.includes(a.fm.kind)) errors.push(`${rel}: kind must be one of ${EXCEPTION_KINDS.join("|")}`);
    if (RULING_KINDS.includes(a.fm.kind)) {
      if (!(typeof a.fm.ruling === "string" && RUL_RE.test(a.fm.ruling)))
        errors.push(`${rel}: ${a.fm.kind} resolves ambiguity — it must carry ruling: RUL-<n> (rulings live only in the ledger)`);
      else if (!ledgerEntry(source, a.fm.ruling))
        errors.push(`${rel}: ruling ${a.fm.ruling} does not exist in the ledger`);
    }
  }
}

// ---------------------------------------------------------------------------
// Gates.
// ---------------------------------------------------------------------------

/** A tracked hook file is inert until core.hooksPath activates it. Governed work refuses to run ungated. */
function checkHookActive(errors) {
  const hp = git(["config", "core.hooksPath"], true);
  if (hp !== ".githooks")
    errors.push(
      `enforcement is not active: core.hooksPath is ${hp ? `"${hp}"` : "unset"} — run \`npm install\` ` +
      `(or \`git config core.hooksPath .githooks\`) before any governed work`,
    );
}

/** Extract RUL ids in order of appearance, tolerant of leading whitespace (indent look-alikes count). */
function decIds(text) {
  return [...(text ?? "").matchAll(/^[ \t]*\*\*RUL-(\d+)\*\*/gm)].map((m) => Number(m[1]));
}

/**
 * audit — history-integrity backstop for commit vectors the pre-commit hook cannot intercept
 * (cherry-pick, revert, rebase; barred by AGENTS.md prose). Runs standalone and inside `start`,
 * so a bypass is caught at the next phase boundary.
 */
function auditErrors() {
  const errors = [];
  checkHookActive(errors);
  // Ledger: entry ids must be unique and strictly increasing in order of appearance.
  const ids = decIds(Tree.read("worktree", LEDGER_REL));
  for (let i = 1; i < ids.length; i++) {
    if (ids[i] <= ids[i - 1])
      errors.push(`${LEDGER_REL}: entry RUL-${ids[i]} appears after RUL-${ids[i - 1]} — ids must be unique and strictly increasing`);
  }
  // Ledger: settled bytes must be append-only across its whole committed history, so a rewrite that
  // arrived through a sequencer path (cherry-pick, rebase) is detected after the fact.
  const ledgerCommits = (git(["log", "--reverse", "--format=%H", "--", LEDGER_REL], true) ?? "")
    .split("\n").filter(Boolean);
  let prevLedger = "";
  for (const c of ledgerCommits) {
    const txt = gitShowRaw(`${c}:${LEDGER_REL}`) ?? "";
    if (!txt.startsWith(prevLedger) && !acknowledgedRestructure(prevLedger, txt)) {
      errors.push(
        `${LEDGER_REL}: history rewrite at commit ${c.slice(0, 7)} — settled ledger content changed. ` +
        `Only an owner-authorized restructure may do this; escalate to the owner for acknowledgment.`,
      );
      break;
    }
    prevLedger = txt;
  }
  const worktreeLedger = Tree.read("worktree", LEDGER_REL) ?? "";
  if (prevLedger && !worktreeLedger.startsWith(prevLedger) && !acknowledgedRestructure(prevLedger, worktreeLedger))
    errors.push(`${LEDGER_REL}: working-tree ledger edits existing committed content`);

  // Closed slices: the closing commit is the FIRST commit whose contract says closed. The slice
  // must have existed before it (no slice invented closed in one commit), and nothing may touch
  // the slice after it.
  const pkgsDir = join(ROOT, WP_REL);
  if (existsSync(pkgsDir)) {
    for (const pkg of readdirSync(pkgsDir)) {
      const slicesDir = join(pkgsDir, pkg, "slices");
      if (!existsSync(slicesDir)) continue;
      for (const slice of readdirSync(slicesDir)) {
        const contractRel = sliceRel(pkg, slice, "contract.md");
        const fm = frontmatter(Tree.read("worktree", contractRel), contractRel, []);
        if (fm?.status !== "closed") continue;
        const history = (git(["log", "--reverse", "--format=%H", "--", contractRel], true) ?? "")
          .split("\n").filter(Boolean);
        let closingCommit = null;
        for (const c of history) {
          const cfm = frontmatter(git(["show", `${c}:${contractRel}`], true), contractRel, []);
          if (cfm?.status === "closed") {
            closingCommit = c;
            break;
          }
        }
        if (!closingCommit) {
          errors.push(`${contractRel}: closed contract has no committed closing transition — closure bypassed the hook`);
          continue;
        }
        // The lifecycle must predate the closing commit: contract, completion (and review when
        // present) must exist in the closing commit's parent.
        for (const artifact of ["contract.md", "completion.md"]) {
          const rel = sliceRel(pkg, slice, artifact);
          if (git(["show", `${closingCommit}^:${rel}`], true) === null)
            errors.push(
              `closed slice ${pkg}/${slice}: ${artifact} did not exist before the closing commit ` +
              `${closingCommit.slice(0, 7)} — the closure arrived whole through a path the hook does not cover; escalate to the owner`,
            );
        }
        const later = git(["rev-list", `${closingCommit}..HEAD`, "--", `${WP_REL}/${pkg}/slices/${slice}`], true);
        if (later)
          errors.push(
            `closed slice ${pkg}/${slice} was modified after its closing commit (commits ${later.split("\n").map((s) => s.slice(0, 7)).join(", ")}) — ` +
            `a frozen slice changed through a path the hook does not cover; escalate to the owner`,
          );
      }
    }
  }
  return errors;
}

function startErrors(source, pkg, slice) {
  const errors = [];
  checkHookActive(errors);
  errors.push(...auditErrors().filter((e) => !e.startsWith("enforcement is not active")));
  const contract = checkContract(source, pkg, slice, errors);
  if (contract) {
    if (contract.fm.status !== "active") errors.push(`${contract.rel}: status must be "active" to start`);
    const staged = git(["status", "--porcelain", "--", contract.rel], true);
    const tracked = git(["ls-files", "--error-unmatch", contract.rel], true) !== null;
    if (!tracked || staged !== "") errors.push(`${contract.rel}: must be committed and unmodified before dispatch`);
    if (contract.fm.per_slice_approval === true)
      console.error(`slice-check: NOTICE — ${pkg}/${slice} is flagged per-slice approval; the owner's explicit go is required before dispatch (prose gate).`);
  }
  const branch = git(["branch", "--show-current"], true);
  if (branch === "main") errors.push(`refusing to start a slice on main; use a feature branch`);
  // Every other slice in the package must be fully closed (contracts AND all artifacts).
  const slicesDir = `${WP_REL}/${pkg}/slices`;
  const others = new Set(
    Tree.list(source, slicesDir).map((r) => r.slice(slicesDir.length + 1).split("/")[0]).filter((s) => s && s !== slice),
  );
  for (const other of others) {
    for (const rel of Tree.list(source, `${slicesDir}/${other}`)) {
      if (!rel.endsWith(".md")) continue;
      const e = [];
      const fm = frontmatter(Tree.read(source, rel), rel, e);
      if (e.length || !fm || fm.status !== "closed")
        errors.push(`prior slice ${other} has a non-closed or invalid artifact: ${rel}`);
    }
  }
  return errors;
}

function reviewErrors(source, pkg, slice) {
  const errors = [];
  checkHookActive(errors);
  checkContract(source, pkg, slice, errors);
  const completion = checkCompletion(source, pkg, slice, errors);
  if (completion?.checkpoint) {
    const head = git(["rev-parse", "HEAD"], true);
    const escaped = diffNames(completion.checkpoint, head).filter((p) => !isDocPath(p));
    if (escaped.length)
      errors.push(`implementation changes exist after the checkpoint and would escape review: ${escaped.join(", ")}`);
  }
  return errors;
}

/** Only these files may live in a slice directory; anything else is rejected, never ignored. */
const ALLOWED_ARTIFACT_RE = /^(contract|completion|review)\.md$|^exception-\d+\.md$/;

/** Strip the status line for change comparison. */
const withoutStatus = (t) => (t ?? "").replace(/^status:.*$/m, "").trim();

function closeErrors(source, pkg, slice) {
  const errors = [];
  checkHookActive(errors);
  const contract = checkContract(source, pkg, slice, errors);
  const completion = checkCompletion(source, pkg, slice, errors);
  checkExceptions(source, pkg, slice, errors);
  const head = git(["rev-parse", "HEAD"], true);

  // The lifecycle must PREDATE closure: contract, completion (and review when required) must exist
  // in HEAD, and the closing change to any slice artifact may only be its status flip. Content
  // fixes belong in earlier commits — a closure invented in one commit is rejected.
  const dir = `${WP_REL}/${pkg}/slices/${slice}`;
  const files = Tree.list(source, dir);
  if (files.length === 0) errors.push(`no slice artifacts found under ${dir}`);
  for (const rel of files) {
    const base = rel.slice(dir.length + 1);
    if (!ALLOWED_ARTIFACT_RE.test(base)) {
      errors.push(`${rel}: not a recognized slice artifact (allowed: contract.md, completion.md, review.md, exception-<NN>.md) — unknown files are rejected, not ignored`);
      continue;
    }
    const current = Tree.read(source, rel);
    const inHead = Tree.read("head", rel);
    if (inHead === null) {
      errors.push(`${rel}: does not exist in HEAD — every slice artifact must be committed before the closing commit (no single-commit closures)`);
    } else if (withoutStatus(current) !== withoutStatus(inHead)) {
      errors.push(`${rel}: the closing commit may only flip its status to "closed"; content changes must land in earlier commits`);
    }
    const e = [];
    const fm = frontmatter(current, rel, e);
    errors.push(...e);
    if (fm && fm.status !== "closed") errors.push(`${rel}: status must be "closed" (is "${fm.status}")`);
  }

  let review = null;
  if (contract) {
    const tier = contract.fm.review_tier;
    // A declared doc-only tier must hold for the WHOLE accepted range, baseline through HEAD.
    if (tier === "doc-only" && completion?.baseline && head) {
      const code = diffNames(completion.baseline, head).filter((p) => !isDocPath(p));
      if (code.length)
        errors.push(`review_tier is doc-only but code changed between the contract commit and HEAD: ${code.join(", ")} — independent review is required`);
    }
    if (tier !== "doc-only" || (completion?.baseline && head &&
        diffNames(completion.baseline, head).some((p) => !isDocPath(p)))) {
      review = checkReview(source, pkg, slice, errors);
      if (!review) errors.push(`missing review.md (required for review_tier: code)`);
    } else {
      review = checkReview(source, pkg, slice, []); // optional for doc-only; validate only if present
    }
  }

  // Final reviewed state must cover every implementation change that closure accepts.
  if (review?.finalSha && completion?.checkpoint) {
    if (!isAncestor(completion.checkpoint, review.finalSha))
      errors.push(`review.md: final_reviewed_sha does not contain the implementation checkpoint`);
    const escaped = diffNames(review.finalSha, head).filter((p) => !isDocPath(p));
    if (escaped.length)
      errors.push(`implementation changes after the final reviewed commit escaped review: ${escaped.join(", ")}`);
  }

  // The prospective closing tree itself must not smuggle code past review: nothing outside docs/
  // may be part of the closing change — and for renames/deletions BOTH the old and new path count,
  // so a source file cannot leave the reviewed tree by being renamed into docs/.
  const pendingLines =
    source === "index"
      ? (git(["diff", "--cached", "--name-status", "-M"], true) ?? "")
          .split("\n").filter(Boolean)
          .flatMap((l) => l.split("\t").slice(1))
      : (git(["status", "--porcelain"], true) ?? "")
          .split("\n").filter(Boolean)
          .flatMap((l) => l.slice(3).split(" -> "));
  const pendingCode = pendingLines.map((l) => l.trim()).filter((l) => l && !isDocPath(l));
  if (pendingCode.length)
    errors.push(`the closing commit may only contain documentation: non-docs changes present: ${pendingCode.join(", ")}`);

  // A dated session note referencing PKG/SLICE must exist in the SAME tree being committed.
  const needle = `${pkg}/${slice}`;
  const notes = Tree.list(source, NOTES_REL).filter((r) => r.endsWith(".md"));
  if (!notes.some((rel) => (Tree.read(source, rel) ?? "").includes(needle)))
    errors.push(`no session note under ${NOTES_REL} in the ${source} tree references ${needle} (the note must be part of the closing commit)`);

  return errors;
}

// ---------------------------------------------------------------------------
// precommit (authoritative): staged-tree evaluation, ledger append-only,
// frozen-slice protection, contract mutation rules, closure gating.
// ---------------------------------------------------------------------------

function precommit() {
  const errors = [];
  const hasHead = git(["rev-parse", "--verify", "HEAD"], true) !== null;
  const stagedRaw = hasHead
    ? git(["diff", "--cached", "--name-status", "-M", "HEAD"], true)
    : git(["diff", "--cached", "--name-status"], true);
  const staged = (stagedRaw ?? "").split("\n").filter(Boolean).map((l) => {
    const [st, ...paths] = l.split("\t");
    return { st: st[0], path: paths[paths.length - 1], oldPath: paths[0] };
  });
  if (staged.length === 0) process.exit(0);

  // 1. Decision ledger is append-only with unique, strictly increasing ids.
  //    The owner authorizes exceptions via --no-verify.
  if (staged.some((s) => s.path === LEDGER_REL || s.oldPath === LEDGER_REL)) {
    // Raw reads: the append-only guarantee is byte-level, terminal newline included.
    const head = gitShowRaw(`HEAD:${LEDGER_REL}`);
    const idx = gitShowRaw(`:0:${LEDGER_REL}`);
    if (head !== null && idx !== null && idx.startsWith(head)) {
      const headIds = decIds(head);
      const maxHead = headIds.length ? Math.max(...headIds) : 0;
      const appended = decIds(idx.slice(head.length));
      const seen = new Set(headIds);
      let last = maxHead;
      for (const id of appended) {
        if (seen.has(id)) errors.push(`${LEDGER_REL}: appended RUL-${id} duplicates an existing entry id`);
        else if (id <= last) errors.push(`${LEDGER_REL}: appended RUL-${id} is not greater than RUL-${last} — ids must be strictly increasing`);
        seen.add(id);
        last = Math.max(last, id);
      }
    }
    if (head !== null && idx !== null && !idx.startsWith(head) && acknowledgedRestructure(head, idx)) {
      // Owner-acknowledged restructure seam: the staged ledger is the exact ruled
      // restructure output. Still require ids unique + strictly increasing across the whole file.
      const ids = decIds(idx);
      for (let i = 1; i < ids.length; i++) {
        if (ids[i] <= ids[i - 1])
          errors.push(`${LEDGER_REL}: restructured ledger has entry RUL-${ids[i]} after RUL-${ids[i - 1]} — ids must be unique and strictly increasing`);
      }
    } else if (head !== null && (idx === null || !idx.startsWith(head)))
      errors.push(
        `${LEDGER_REL}: settled ledger content may only be appended to, never edited or removed. ` +
        `If a change to an existing entry is genuinely justified, propose it to the owner — only the owner ` +
        `may authorize it (git commit --no-verify).`,
      );
  }

  // 2. Slice-artifact protections. Renames are examined on BOTH ends: leaving a slice directory is
  //    a deletion, entering one is an addition — an artifact cannot escape by being renamed.
  const closingSlices = new Set();
  for (const s of staged) {
    const oldM = s.st === "R" && s.oldPath ? s.oldPath.match(SLICE_PATH_RE) : null;
    const m = s.path.match(SLICE_PATH_RE) ?? oldM;
    if (!m) continue;
    if (s.st === "R" && oldM) {
      errors.push(`${s.oldPath} -> ${s.path}: slice artifacts must not be renamed (files do not move)`);
      continue;
    }
    const [, pkg, slice, file] = m;
    const contractRel = sliceRel(pkg, slice, "contract.md");
    const headContractFm = frontmatter(Tree.read("head", contractRel), contractRel, []);
    const sliceClosedInHead = headContractFm?.status === "closed";

    if (sliceClosedInHead) {
      errors.push(
        `${s.path}: slice ${pkg}/${slice} is closed — no additions, modifications, deletions, or renames ` +
        `under a closed slice. Reopening requires the owner (governance §5).`,
      );
      continue;
    }
    if (s.st === "D") {
      errors.push(`${s.path}: slice artifacts must not be deleted (AGENTS.md no-deletion rule)`);
      continue;
    }

    // Only recognized artifact filenames may enter a slice directory — unknown files are
    // rejected outright, never downgraded to status-only checking.
    if (!ALLOWED_ARTIFACT_RE.test(file)) {
      errors.push(`${s.path}: not a recognized slice artifact (allowed: contract.md, completion.md, review.md, exception-<NN>.md)`);
      continue;
    }

    // Every staged slice artifact must have parseable frontmatter — malformed YAML fails closed.
    const idxErrors = [];
    const idxFm = frontmatter(Tree.read("index", s.path), s.path, idxErrors);
    errors.push(...idxErrors);
    if (!idxFm && idxErrors.length === 0)
      errors.push(`${s.path}: staged slice artifact is unreadable from the index`);

    // Contract mutation rules: while active, only status may change without a version bump.
    if (file === "contract.md" && s.st === "M") {
      const e = [];
      const headFm = frontmatter(Tree.read("head", s.path), s.path, e);
      errors.push(...e);
      if (headFm && idxFm) {
        const strip = (t) => t.replace(/^status:.*$/m, "").trim();
        const headBody = Tree.read("head", s.path) ?? "";
        const idxBody = Tree.read("index", s.path) ?? "";
        const changedBeyondStatus = strip(headBody) !== strip(idxBody);
        if (changedBeyondStatus && idxFm.version !== (headFm.version ?? 0) + 1)
          errors.push(
            `${s.path}: contract changed beyond its status field without a version increment ` +
            `(${headFm.version} → ${idxFm.version ?? "?"}); a material change requires a new version (run-slice §1)`,
          );
        if (headFm.status !== "closed" && idxFm.status === "closed") closingSlices.add(`${pkg} ${slice}`);
      }
    }
    if (file === "contract.md" && s.st === "A" && idxFm?.status === "closed")
      closingSlices.add(`${pkg} ${slice}`);
  }

  // 3. A closure transition must pass the full close gate against the STAGED tree.
  for (const key of closingSlices) {
    const [pkg, slice] = key.split(" ");
    for (const e of closeErrors("index", pkg, slice)) errors.push(`closing ${pkg}/${slice}: ${e}`);
    const ws = git(["diff", "--cached", "--check"], true);
    if (ws === null) errors.push(`closing ${pkg}/${slice}: staged diff has whitespace errors (git diff --cached --check)`);
  }

  if (errors.length) {
    for (const e of errors) console.error(`slice-check: BLOCKED — ${e}`);
    process.exit(2);
  }
  process.exit(0);
}

// ---------------------------------------------------------------------------
// telemetry: derive phase timing/counts from git so the model doesn't have to.
// ---------------------------------------------------------------------------

function telemetry(pkg, slice) {
  const first = (rel) => {
    const out = git(["log", "--diff-filter=A", "--format=%H %cI", "--", rel], true);
    const lines = (out ?? "").split("\n").filter(Boolean);
    return lines.length ? lines[lines.length - 1].split(" ") : [null, null];
  };
  const [contractSha, contractAt] = first(sliceRel(pkg, slice, "contract.md"));
  const [, completionAt] = first(sliceRel(pkg, slice, "completion.md"));
  const [, reviewAt] = first(sliceRel(pkg, slice, "review.md"));
  const fmErrors = [];
  const comp = frontmatter(Tree.read("worktree", sliceRel(pkg, slice, "completion.md")), "completion", fmErrors);
  const checkpoint = comp?.checkpoint_sha ? resolveCommit(comp.checkpoint_sha) : null;
  const checkpointAt = checkpoint ? git(["show", "-s", "--format=%cI", checkpoint], true) : null;
  const exceptions = Tree.list("worktree", `${WP_REL}/${pkg}/slices/${slice}`).filter((r) => /exception-\d+\.md$/.test(r)).length;
  const commits = contractSha ? (git(["rev-list", "--count", `${contractSha}..HEAD`], true) ?? "?") : "?";
  const dur = (a, b) => (a && b ? `${Math.round((new Date(b) - new Date(a)) / 60000)}m` : "unknown");
  console.log(
    [
      `telemetry (git-derived) for ${pkg}/${slice}:`,
      `  contract_committed: ${contractAt ?? "unknown"}`,
      `  implementation_checkpoint: ${checkpointAt ?? "unknown"} (contract → checkpoint: ${dur(contractAt, checkpointAt)})`,
      `  completion_committed: ${completionAt ?? "unknown"}`,
      `  review_committed: ${reviewAt ?? "unknown"} (checkpoint → review: ${dur(checkpointAt, reviewAt)})`,
      `  commits_since_contract: ${commits}`,
      `  exceptions: ${exceptions}`,
      `  self-reported (model adds): tokens (or "not exposed"), owner_messages, turns`,
    ].join("\n"),
  );
}

// ---------------------------------------------------------------------------
// Entry.
// ---------------------------------------------------------------------------

const [, , cmd, pkg, slice] = process.argv;
const gates = { start: startErrors, review: reviewErrors, close: closeErrors };

if (cmd === "precommit") {
  precommit();
} else if (cmd === "audit") {
  const errors = auditErrors();
  if (errors.length) {
    for (const e of errors) console.error(`slice-check: FAIL — ${e}`);
    process.exit(2);
  }
  console.log("slice-check: PASS — history integrity audit clean (ledger ids, closed-slice freeze, hook activation)");
} else if (cmd === "telemetry" && pkg && slice) {
  telemetry(pkg, slice);
} else if (gates[cmd] && pkg && slice) {
  const errors = gates[cmd]("worktree", pkg, slice);
  if (errors.length) {
    for (const e of errors) console.error(`slice-check: FAIL — ${e}`);
    process.exit(2);
  }
  console.log(`slice-check: PASS — ${pkg}/${slice} may ${cmd} (advisory; the pre-commit hook re-proves staged state)`);
} else {
  console.error("usage: slice-check.mjs <start|review|close|telemetry> <PACKAGE> <SLICE> | audit | precommit");
  process.exit(1);
}
