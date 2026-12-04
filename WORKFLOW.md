# Helpful Workflow 1.0.0 — technical contract

## Scope and architecture

```text
npm consumer repo -> deterministic installer / CLI -> harness-neutral core
                                                  | state engine, manifest, integrity,
                                                  | prerequisites, reconciliation,
                                                  | checkpoint/audit/verification
                                                  v
                                            harness adapter registry
                                                  |
                                             Claude adapter (v1.0.0)
                                                  |
                                    .claude/skills/<name>/SKILL.md
                                                  |
                                         Installed OpenSpec / Superpowers
                                         Optional Agentic QE / Atlassian MCP
```

Only Claude is registered by `getAdapter('claude')`. Codex/Kilo directories contain documented **nonfunctional placeholders**. Adapter contract: `id`, `detect(context)`, `install(context)`, `verify(context)`, `repair(context)`, `uninstall(context)`. Core contains no Claude MCP tool calls, slash command names or agent framework execution. Claude skill payloads contain the agent instructions. The engine executes **no** framework executable or remote MCP operation; it enforces transitions using deterministic logic and persists evidence supplied by the agent. Do not interpret 'test passed' in a JSON file as cryptographic proof a test was run.

## npm install and root resolution

Install via `npm install --save-dev @littlebutter/helpful-workflow`. `postinstall` uses only Node builtins and copies static assets into the consumer root; the order is `HELPFUL_WORKFLOW_ROOT`, `INIT_CWD`, Git root, nearest valid project. `--root` on the CLI overrides the environment root. Missing or unsuitable roots fail safely with a manual command. The selected root is verified to be an absolute existing directory with a project manifest/.git, not an OS filesystem root or within `node_modules`.

`safePath` rejects `..`, dot segments, .git/node_modules destinations, absolute paths, backslash path tricks and symlink components (including the root). The installer prevalidates every managed destination, writes temp-and-rename, compares hashes, and preserves manually modified targets. Manifest is `.claude/helpful-workflow/manifest.json` with schema, v1.0.0, adapter list, SHA-256 per explicitly owned file, install/update timestamps. Repeated installation is idempotent. For upgrades, matching old hash permits updates; conflicts are preserved; retired unmodified files are removed; modified retired files remain. Force repair backs up modified managed files before replacement. Uninstall deletes **only** hash-matching managed files, never backups, guidelines, source, OpenSpec files or user content.

The installed Claude assets are the four project skills and `.claude/workflows/` guides plus a snippet reference. Project skills use `SKILL.md` YAML frontmatter and `disable-model-invocation: true` to require explicit user invocation. The user-facing slash names are the skill directory names. The CLI `parse` consumes *exact* argument text from a file and returns structured actions; it never evaluates it as shell code or tries to infer a human approval.

## Prerequisites and initialization

The first initialization operation is `init preflight`, before repo analysis. Mandatory checks: Node>=20; valid consumer manifest; managed assets and hashes; Claude CLI or an actual Claude invocation; installed discoverable OpenSpec proposal and archive/sync skills; Superpowers TDD and execution skills. Detection is version-tolerant (project `.claude/skills`, `.agents/skills`, user skill dirs and plugin cache), but deliberately requires actual skills rather than assuming an arbitrary CLI alias. A failed mandatory check persists failures but **stops initialization**. The `init prepare` implementation re-runs preflight as its first step to prevent direct-CLI bypass. In diagnostics, `claude.invokedFromClaude=true` may be supplied by the current Claude session when the executable is absent from the agent's PATH. No broad claim that plugin names imply read access. Agentic QE can be marked available only with a verified skill/tool evidence record.

Optional checks: Atlassian MCP status, an actual Confluence read result, Agentic QE availability. `integrations.json` differentiates `unknown`, `available`, `unavailable`, `failed`; a `Confluence available` record needs actual successful page-read evidence, not server registration. Agent probes are orchestrated in Claude's native tools, not during npm install or through arbitrary subprocesses. Known failures mean **zero** attempted Confluence reads. The optional status never makes mandatory preflight fail.

After preflight, the agent inspects repository architecture, test code, CI and guidelines; deterministic `init prepare` creates only missing placeholders and a managed `CLAUDE.md` block. Rule inventory is stored under `pending/INVENTORY.json`; the agent supplies two full drafts and a per-rule JSON report. Valid statuses are `retained`, `revised`, `obsolete`, `conflicting`, `needs-team-confirmation`. Each old rule must be accounted for, and retained/unresolved team policies must be present verbatim in the draft. No team policy may disappear silently. `init propose` hashes old guidelines, drafts and report; `init approve` checks them **all** before writing; backs up original files; records actor/time and resulting hashes. If edited after approval, readiness turns false. No implied approval from file existence.

## OpenSpec / Confluence / test strategy

`change create` requires approved initialization, explicit Confluence yes/no and a description. URLs must be HTTPS and free of credential-like query strings. When recorded Atlassian or Confluence status is not both `available`, links are `unread` and the agent is instructed not to call MCP. With actual verified access, Claude reads pages, extracts requirements/constraints and cites links; `change references` records truthfully read or unread status. A mocked `resolveConfluenceReferences` orchestration helper proves it ceases attempts on a live failure.

The agent uses whichever installed OpenSpec proposal/sync/archive capabilities are available; do not assume `/opsx:` is universally supported. Active artifacts use `openspec/changes/<name>/` and accepted specs use `openspec/specs/`. The accepted specs folder need not pre-exist for kickoff. `submit-spec` requires proposal, design, tasks and delta specs and records a fingerprint; spec approval is human and separate from test strategy approval. `submit-tests` validates linked REQ IDs and unique TEST IDs and freezes strategy fingerprint. Updating `tasks.md` completion checkboxes does not invalidate approved design/spec hashes; substantive task edits do.

The test strategy governs **what** must be tested; `guidelines/testing_guideline.md` governs **how** tests are written. Tests cover happy path, boundaries, failures, negative, regressions and nonfunctional concerns. Agent receives approved spec/design/current relevant OpenSpec specs/guidelines/Confluence-derived context, then waits for an independent developer approval. Every implementation subagent receives the approved strategy and stable test IDs and both coding/testing guidelines.

## Deterministic state and transition gates

Per-change `WORKFLOW_STATE.md` contains human-readable YAML frontmatter and a canonical fenced JSON block (strict parser), mirrored into `state-cache` for archive. The state tracks workflow version, phase, approvals/revision hashes/actor/time, implementation executor/harness/checkpoint, QE decision and review round, verification code revision, archive path and audit sequence. Every transition appends to `.claude/helpful-workflow/audit/<change>.jsonl`.

```text
 draft_spec --submit-spec--> spec_review --human approve spec--> test_strategy_draft
 test_strategy_draft --submit-tests--> test_strategy_review
 test_strategy_review --human approve tests--> implementation
 implementation --tasks and TDD evidence done--> qe_decision
 qe_decision --human run--> qe_running --findings clean--> verification
            --human skip-------------------------------> verification
 qe_running --refinement needed--> implementation --> qe_decision (new human decision)
 qe_running --material spec change--> spec_review (re-approval required)
 verification --fresh pass--> reconciliation --OpenSpec sync/archive--> archived
 ANY ACTIVE IMPLEMENTATION/POST-IMPLEMENTATION + changed files --> resume_review
 resume_review --compatible assessment--> implementation
 resume_review --conflicting/unknown--> spec_review
```

Any stale approved spec/strategy checksum blocks implementation. `tasks.md` must have checked items and no unchecked items before `change done`. Recorded RED and GREEN test evidence is mandatory. State transitions cannot be driven by mere artifact presence. QE requires developer's bounded question (`run`) or explicit `skip`. `run` rejects unavailable QE; `skip` is recorded with optional reason. Blocking QE findings route to implementation; material spec change reopens reviews. Implementation refinement must re-enter QE decision. Neither QE nor archive is allowed to merge/deploy.

## Checkpoints and safe resume

At implementation start, and via `change checkpoint`, store a persistent `SHA-256` inventory of Git tracked/untracked (nonignored) files; on non-Git repos use bounded recursive scanning. Include Git HEAD and timestamp, exclude node_modules/.git, machine state/artifacts, and large files. Ensure all meaningful code and test files are within scan scope; ignored files, >20 MiB files and more than 5000 files are intentionally unsupported to avoid unsafe resource use. A corrupt/missing checkpoint is a hard stop. A resume compares old/new inventories for added, modified and deleted paths (without claiming authorship) and moves to `resume_review`. Claude must assess **every** path and its effect on approved spec/design, tests, tasks and retest requirements; deterministic `change reconcile` validates exact path coverage and review flags, then either preserves/accepts compatible changes or sends conflicts back to spec review. Never forcibly reset or delete developer code. Material edits invalidate stale QE/verification. Verification/archiving checks final revision fingerprints.

## Final verification and archive

Final `change verify` accepts only QE `{run,completed}` or `{skip,skipped}` at current checkpoint. Evidence JSON must carry matching final code, approved specification and approved test-strategy fingerprints; all required categories must report passed with actual observed detail; blocking issues must be zero. Each category corresponds to test IDs, regressions, build, static checks, repo checks, traceability, tasks, design consistency and QE findings. The agent must *actually execute checks* and report genuine evidence; JSON fields alone are not proof. A code edit after verification blocks archive or causes resume invalidation. Archive finalization requires real OpenSpec sync/archive attestations, accepted-spec directory and actual archive folder. It supports OpenSpec moving active changes to a dated archive folder by keeping a separate state cache and checking production-code file hashes excluding the expected OpenSpec artifact relocation.

## File-by-file responsibilities

| Path | Responsibility |
| --- | --- |
| `bin/helpful-workflow.js` | Cross-platform Node CLI, explicit argument/file dispatch |
| `scripts/postinstall.js` | Deterministic safe copy with fallback message |
| `src/core/paths.js` | Root selection and symlink/traversal protection |
| `src/core/io.js` | SHA-256, atomic writes, JSON validation, backups |
| `src/core/manifest.js` | Manifest schema, checksums, drift inspection |
| `src/core/file-manager.js` | Ownership-aware install, repair, retired cleanup, uninstall |
| `src/core/installer.js` | Adapter-compatible install/status methods |
| `src/core/adapters.js` | Harness registry, rejects unsupported adapters |
| `src/core/prerequisites.js` | Mandatory checks, optional integrations and evidence |
| `src/core/reconciliation.js` | Guideline rule inventory, report/draft validation, approval/backups |
| `src/core/dispatch.js` | Deterministic slash-argument parser |
| `src/core/state-machine.js` | Change state, approvals, safe resume, QE, verification, archive |
| `src/adapters/claude/index.js` | Claude adapter implementation |
| `src/adapters/codex/`, `src/adapters/kilo/` | Future adapter design placeholders only |
| `payload/harnesses/claude/skills/` | Four user-facing Claude skills |
| `payload/harnesses/claude/workflows/` | Agent instructions and quality rules |
| `payload/core/templates/`, `placeholders/`, `guides/` | Reviewed artifact examples and helper references |
| `test/` | Disposable fixture, prerequisite, install, state, QE and smoke tests |

## Security, recovery and known constraints

No installation network calls, elevated privileges, arbitrary downloaded code, user-guideline overwrites, unapproved QE execution, or implicit approvals. MCP and third-party framework execution occur only in the Claude session with their normal permissions. Prevent secrets in Confluence URLs, and do not store access tokens. Safe failures include root/symlink errors, malformed manifests/state, stale proposals, missing checkpoints, unknown integration status, conflicting code changes, failed verification and missing archive evidence. Preserve backup history.

**Limits:** The Node CLI cannot independently authenticate to Claude, OpenSpec, Atlassian or QE, and cannot verify actual command outputs from a model-generated log; it depends on the agent's honest inspected results and deterministic consistency/freshness checks. Detecting real installed framework capabilities may require a current Claude session and inspected plugin skills. Archives only represent workflow records; they do not authorize merging/deploying code. Files changed outside Git detection or ignored/oversized files may require manual reconciliation.
