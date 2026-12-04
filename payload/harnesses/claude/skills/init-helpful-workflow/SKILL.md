---
name: init-helpful-workflow
description: Initialize governed helpful-workflow after verifying mandatory OpenSpec, Superpowers, Node and Claude prerequisites; reconcile existing coding and testing guidelines with explicit approval.
disable-model-invocation: true
argument-hint: '[status|approve]'
---
# Helpful Workflow initialization (Claude Code)

For a new initialization, the **very first operation** must be `npx --no-install helpful-workflow init preflight` before writing any argument file, inspecting repository code or making any Confluence request. A mandatory failure stops initialization. Treat `$ARGUMENTS` as the exact string supplied by the developer. Do not interpret a partial subcommand yourself. After preflight, write it verbatim using the editor/write tool to `.claude/helpful-workflow/pending/skill-args.txt` (never interpolate into a shell command); run `npx --no-install helpful-workflow parse init-helpful-workflow --file .claude/helpful-workflow/pending/skill-args.txt` and follow the returned `action`. See `.claude/workflows/initialization.md`.

## `prepare` (no arguments)

1. **PREREQUISITE GATE:** Use the preflight already performed as the first operation; if it failed, do not analyze code, write guidelines or try a Confluence read. Inspect errors. Mandatory failures (Node, managed assets, repository manifest, Claude harness, OpenSpec proposal+archive/sync capability, Superpowers TDD+implementation capability) are hard stops. Tell the developer precisely what failed and how to fix it. Never mark ready.
2. Validate which OpenSpec and Superpowers skill/command capabilities actually exist in this Claude environment, checking supported installed skills/tool descriptions. Do not assume legacy `/opsx:*` is available. If Claude CLI is not on PATH but the skill was invoked in Claude Code, create a JSON evidence file with `{"claude":{"invokedFromClaude":true}}`, then rerun preflight with `--evidence` (the remaining checks must still pass).
3. For optional integrations, read recorded status with `npx --no-install helpful-workflow integration status`. Warn about unknown, missing or failing Atlassian MCP/Confluence and Agentic QE. A known failure means **do not attempt any Confluence read**. If connection is unknown, determine MCP access using Claude's available connection tools; consider Confluence working only after an actual permitted page read, never merely server registration. Record verified results with `integration record --file <JSON>`. Never store page credentials or secrets. Optional failures **never block initialization**; QE run later remains a human choice.
4. Once mandatory checks have passed, run `npx --no-install helpful-workflow init prepare [--evidence <JSON>]` to inventory current team guidelines, create missing *placeholder* guidelines and update only the managed CLAUDE.md block. Never regenerate existing real guidelines silently.
5. Read the repo, CI, representative tests and implementations, existing guidelines, and `.claude/helpful-workflow/pending/INVENTORY.json`. Draft full `testing.proposed.md` and `coding.proposed.md` grounded in inspected evidence. Include real conventions: tests/levels, negative/boundary/error, regressions, TDD, fixtures, CI/commands, architecture, errors, security, build, static analysis. Mark every unsupported rule `Needs team confirmation` rather than inventing policy.
6. Build a JSON report with `testing` and `coding` arrays, one entry **per** inventory rule ID; each entry has `{ "id": "R001", "classification": "retained|revised|obsolete|conflicting|needs-team-confirmation", "reason": "...evidence and disposition..." }`. Retain exact text for every retained/unconfirmed team rule in proposed drafts. Do not discard written policy simply because it is not evident from code. Note any newly discovered conventions.
7. Run `npx --no-install helpful-workflow init propose --testing <draft.md> --coding <draft.md> --report <report.json>`; display `RECONCILIATION_REPORT.md` plus both complete proposed guidelines. **STOP**, request `/init-helpful-workflow approve` after developer review.

## `status`
Run `npx --no-install helpful-workflow init status` and `doctor`. Report which gates are satisfied and which aren't.

## `approve`
This action only occurs on an explicit human `/init-helpful-workflow approve`, never on an inferred yes. Run `npx --no-install helpful-workflow init approve`; helper checks old guideline hashes, every rule, draft/report hashes, backs up prior files, replaces approved files, and records an audit. On stale drafts or changed policy, do not override: prepare and re-review.
