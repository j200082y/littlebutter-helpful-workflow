# @littlebutter/helpful-workflow v1.0.0

**A governed Claude Code feature lifecycle** integrating *installed* OpenSpec, Superpowers and optional Agentic QE. This is a coordination/governance layer, not a fork of those frameworks. Core state and file safety are implemented in dependency-free Node.js. Claude Code is the only supported harness in v1.0.0.

> First intended public release, reconstructed from the original workflow requirements. This package is **not** an Atlassian MCP client. It does not install, configure, invoke or fetch external frameworks during npm installation. No live Confluence connection is needed for installation.

## Requirements

- Node.js **20+**, npm and a supported project root (`package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`, or `.git`).
- Claude Code; OpenSpec skills supporting **proposal** and **archive/sync**; Superpowers with **TDD** and **execution** skills. These are checked by `/init-helpful-workflow`, not installed by this npm package.
- Optional: working Atlassian MCP **with confirmed Confluence page read**, and Agentic QE. Their absence warns but never blocks init. QE *choice* is still mandatory later.

Official framework reference points (names vary by installed version): [Claude Code skills](https://code.claude.com/docs/en/skills), [OpenSpec setup](https://openspec.dev/docs/setup), [OpenSpec quickstart](https://openspec.dev/docs/quickstart), [Superpowers](https://claude.com/plugins/superpowers). Current OpenSpec uses skill names such as `/openspec-propose`; older `/opsx:` syntax is not assumed.

## Install

From the **consumer** repository:

```bash
npm install --save-dev @littlebutter/helpful-workflow
```

`postinstall` automatically copies the four Claude skills, workflow guides and a managed manifest into the consumer repo. It only uses Node's filesystem APIs; never invokes Claude, OpenSpec, QE, network requests, or arbitrary downloaded scripts. It is safe to repeat. Existing user-owned guidelines and `CLAUDE.md` remain unchanged during npm install.

**Local tarball:**

```bash
npm install --save-dev ./littlebutter-helpful-workflow-1.0.0.tgz
```

**If npm scripts were disabled:**

```bash
npm install --save-dev --ignore-scripts ./littlebutter-helpful-workflow-1.0.0.tgz
npx --no-install helpful-workflow install --harness claude
npx --no-install helpful-workflow doctor
```

For a non-Node repository, install the CLI into a small sibling/tooling npm project, but run the CLI with `--root /absolute/path/to/repo`; the package still must be locally available or invoked via an explicit executable. A root can also be set using `HELPFUL_WORKFLOW_ROOT`. In postinstall, `INIT_CWD` takes precedence over Git root and nearest project manifest. Invalid roots result in a warning and manual-install instructions rather than installing inside `node_modules`.

## CLI reference

```bash
npx helpful-workflow install [--harness claude]
npx helpful-workflow status
npx helpful-workflow doctor
npx helpful-workflow repair
npx helpful-workflow repair --force     # backs up and replaces modified managed assets
npx helpful-workflow uninstall --harness claude
```

`status` checks the manifest, checksums and managed-file drift; `doctor` checks integration prerequisites and initialization state. Uninstall removes only checksum-matching package-managed files; modified files and backups remain. Repair without `--force` does not overwrite an edited skill. All commands accept `--root /absolute/path` for explicit root selection. Codex and Kilo are **not supported** in this version.

### Claude commands

Open Claude Code from the consumer repository (restart after installing new skills if needed):

```text
/init-helpful-workflow
/init-helpful-workflow status
/init-helpful-workflow approve
/kickoff-new-feature "Add configurable session timeout"
/continue-feature add-configurable-session-timeout
/continue-feature add-configurable-session-timeout status
/continue-feature add-configurable-session-timeout approve
/continue-feature add-configurable-session-timeout revise "Handle session expiry races"
/continue-feature add-configurable-session-timeout verify
/continue-feature add-configurable-session-timeout archive
/specialist-qe add-configurable-session-timeout status
/specialist-qe add-configurable-session-timeout run "Assess timeout race conditions"
/specialist-qe add-configurable-session-timeout skip
/specialist-qe add-configurable-session-timeout skip "No specialist QE needed"
```

Exact argument parsing uses `helpful-workflow parse <skill-name> --file <text-file>`, not heuristics about command intent.

## Initialization and team guideline reconciliation

`/init-helpful-workflow` first runs mandatory preflight and **stops** if Node, workflow assets, project manifest, Claude invocation, OpenSpec or Superpowers capability is missing. It prints which requirement failed, evidence and remediation. The Claude agent discovers installed framework skills and verifies actual capability names. Installing OpenSpec skills and the Superpowers plugin is **your separate responsibility**. Unknown or failing Atlassian/Confluence checks produce **warnings**, not blockers. The agent **does not read known-failing Confluence links**. Agentic QE missing warns but does not waive the later choice of run or skip.

After mandatory prerequisites pass, initialization inventories `guidelines/testing_guideline.md` and `guidelines/coding_guideline.md`. Missing files receive clearly marked placeholders. Existing populated guidelines are not automatically rewritten. Claude examines repository tests, code and CI and writes **complete proposed guidelines** and per-rule reconciliations classified retained/revised/obsolete/conflicting/needs-team-confirmation. Unsupported standards say **Needs team confirmation**; team policy with no repository evidence stays for human review.

Review `.claude/helpful-workflow/pending/RECONCILIATION_REPORT.md` and the two draft guideline files, then explicitly invoke:

```text
/init-helpful-workflow approve
```

The helper verifies the original guideline hashes, every old rule disposition and proposed document hashes; rejects stale drafts; creates backups and records the author/time of approval. It updates only a clearly marked block in `CLAUDE.md`, preserving all other content and preventing duplicate blocks. Nothing approves itself.

## Feature lifecycle

**Kickoff:** `/kickoff-new-feature "..."` demands successful initialization and asks *exactly*:

> Are there any Confluence documents you want me to use as references for this feature? If yes, please provide the Confluence page link(s). If not, just say no.

You must answer **yes** (with HTTPS URLs) or **no**. When Confluence is unavailable, links are preserved as `unread`; the agent warns and continues with clearly identified knowledge gaps. When MCP access is verified, the agent reads pages and records actual requirements, constraints and citations. It never invents content.

**Specification:** The agent uses installed OpenSpec proposal capabilities, creates `openspec/changes/<change>/proposal.md`, `design.md`, `specs/`, `tasks.md`, `CONFLUENCE_REFERENCES.md`, and machine-managed `WORKFLOW_STATE.md`. It stops at **specification review**. `/continue-feature <change> approve` is the developer's *first* approval.

**Test strategy:** Only after specification approval, Claude reads the approved spec/design, repo testing guideline, relevant accepted specs/tests and real Confluence requirements and authors `TEST_STRATEGY.md`. Every scenario gets one stable `TEST-###` ID linked to `REQ-###`, test level, risk, input/result, fixtures, negative and boundary scenarios, regressions, nonfunctional checks, evidence, completion criteria and deferred coverage. It stops at a **separate** test-strategy review. Run `/continue-feature <change> approve` again for the *second* approval.

**Implementation:** Superpowers handles implementation using **red → green → refactor → retest → review**. Each agent receives approved specs/design/strategy/test IDs, `tasks.md`, both guidelines, relevant code/tests. The tasks file is the authoritative checklist. The engine records per-test evidence (failing test, passing test, command), checkpoint hashes and completion. It cannot approve changes to business requirements on its own.

**Interruption/safe resume:** `/continue-feature <change>` loads a durable checkpoint, compares Git/file hashes across sessions and detects added/modified/deleted files. If changed, it **stops before resuming**. Claude assesses production code/tests, approved requirements/design/strategy, task completion and retest impact, submitting a per-file reconciliation report. Compatible changes are preserved; conflicting/unreliable changes require human review. No reset, force checkout or automatic overwrite of developer edits. Any material edit invalidates stale QE/verification evidence.

**QE decision:** Once all implementation tasks are done, the workflow enters a hard developer gate. Select exactly one:

```text
/specialist-qe <change> run "Assess the highest-risk API concurrency scenarios"
/specialist-qe <change> skip "Not needed after full regression coverage"
```

Agentic QE only runs after a direct developer `run` and only when available. Findings return to Superpowers for code changes, then require another `run` or `skip` choice. A material spec issue reopens approvals. **Skip never skips tests, build, static analysis or final verification.**

**Verification:** `/continue-feature <change> verify` requires valid completed/skipped QE at the final revision. Agent executes test strategy, regressions, build, lint/typechecking, required checks and traceability; the engine validates structured observed evidence and SHA fingerprints. Re-run evidence after code changes; no stale pre-change success. Build/static checks that truly don't apply require explicit justification; required checks cannot be waived.

**Archive:** After verification, the agent reconciles accepted specs to `openspec/specs/` using installed OpenSpec and archives the change. The helper verifies archive evidence and the archived directory. This **does not authorize a merge or deployment**.

## Full worked example

1. Install with `npm install --save-dev @littlebutter/helpful-workflow`, then check `npx helpful-workflow doctor`; install missing OpenSpec/Superpowers through their official mechanisms.
2. In Claude Code, invoke `/init-helpful-workflow`; review detected repo testing/coding conventions and unresolved policy conflicts; run `/init-helpful-workflow approve` only after reviewing proposals.
3. Invoke `/kickoff-new-feature "Add configurable session timeout"`. Answer **no** to the Confluence question in a repo without MCP, or **yes** and provide verified page links. Let OpenSpec draft the change.
4. Review proposal/spec/design/tasks. Run `/continue-feature add-configurable-session-timeout approve` to approve **specifications**.
5. Review the generated `TEST_STRATEGY.md` with TEST-001 (happy path), TEST-002 (invalid value), TEST-003 (expiry boundary), TEST-004 (regression), linked to requirements. Run `/continue-feature add-configurable-session-timeout approve` to approve **tests**.
6. Superpowers implements RED/GREEN TDD tasks, updates `tasks.md` and checkpoints. If you edit code yourself, invoking `/continue-feature add-configurable-session-timeout` detects the edits and requires reconciliation before continuing.
7. After completion, choose `/specialist-qe add-configurable-session-timeout run "Review expiry concurrency"` or `/specialist-qe add-configurable-session-timeout skip "Covered by regression suite"`. On QE findings requiring implementation, repeat the explicit decision.
8. Run `/continue-feature add-configurable-session-timeout verify` only on the completed final revision; resolve any failed check. Finally invoke `/continue-feature add-configurable-session-timeout archive` after actual OpenSpec sync and archive.

## Troubleshooting, upgrades, and audit

- **Missing skills:** `npx helpful-workflow status`, `repair`; restart Claude Code. Install OpenSpec/Superpowers separately. An unsupported framework name or version is not automatically mapped to an unrelated capability.
- **No auto install with `--ignore-scripts`:** run `npx helpful-workflow install` manually.
- **Confluence not accessible:** `integration status` will show `unknown`, `unavailable` or `failed`; do not attempt reads while failing. Recheck in a new initialization when access is restored.
- **Stale guideline approval:** run initialization to collect updated inventory and re-review, not `--force` to overwrite guidelines.
- **Interrupted run or QE stale:** use `change resume` and documented reconciliation. Do not manually edit machine-owned state to bypass gates.
- **Upgrade:** `npm install --save-dev @littlebutter/helpful-workflow@<new-version>`, then `npx helpful-workflow doctor` and `repair` if needed. Managed-file drift is preserved by default; modified files can be backed up and overridden using an explicit `repair --force`. Historical backups are retained. Check `legacy-migration.json` when migrating an identifiable old `feature-workflow` manifest; unrelated files remain untouched.
- **Audit paths:** `.claude/helpful-workflow/manifest.json`, `preflight.json`, `integrations.json`, `pending/`, `checkpoints/`, `audit/`, `qe/`, `verification/`; per-change `WORKFLOW_STATE.md`.

## Security boundaries

No network or arbitrary framework execution during postinstall, no elevated privileges, no Confluence credentials in files/logs, no symlink/path traversal writes, no replacement of repo-owned guidelines without approval, no inferred human approval, and no automatic QE. The state engine **verifies evidence shape and freshness** but cannot independently attest to the truth of agent-provided command outputs or live third-party permission claims; the agent and developer must inspect actual results. Avoid running untrusted repository scripts without reviewing them.
