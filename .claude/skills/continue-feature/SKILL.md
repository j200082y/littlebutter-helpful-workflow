---
name: continue-feature
description: Continue an OpenSpec feature with distinct specification and test-strategy approvals, Superpowers TDD, safe resume, QE decision, verification and archive checks.
disable-model-invocation: true
argument-hint: '<change-name> [status|approve|revise "feedback"|verify|archive]'
---
# Feature governance / execution

Write exact `$ARGUMENTS` to a temp text file with Claude's file-write tool, never shell-interpolate the developer text. Run `npx --no-install helpful-workflow parse continue-feature --file <text-file>`, execute only the returned verb. Read `.claude/workflows/feature-lifecycle.md`, `safe-resume.md`, and `verification.md`. Never infer approvals, QE decisions, or safe resume outcomes.

## Status and approvals

- `status`: `npx --no-install helpful-workflow change status <name>`; report recorded phase, approvals, QE status, outstanding work.
- `approve`: explicit human invocation only. In `spec_review`, run `change approve <name> spec`, then analyze approved spec/design, relevant accepted OpenSpec specs, repository testing guideline, existing tests and verified Confluence requirements, and generate a full `TEST_STRATEGY.md` with **unique TEST-### IDs** and linked REQ-### IDs. Include levels, risk, fixtures, inputs, expected results, failures/boundaries, regressions, nonfunctional checks, completion criteria/deferred coverage. Run `change submit-tests <name>` and STOP for separate review. In `test_strategy_review`, run `change approve <name> tests`; the implementation gate is now open. Never treat the first approval as both.
- `revise`: share the exact feedback and propose changes in the current review phase only; after edits run appropriate `change submit-spec` or `change submit-tests` to recompute the review revision. If approved business requirements need material changes, explicitly return to specification review rather than silently editing.

## Resume/implementation

**First check when resuming after any interruption**: `npx --no-install helpful-workflow change resume <name>`. It compares persistent file hashes/Git evidence. If no differences, continue at the recorded task. If there are modifications, deletions or additions, **do not resume execution**: inspect every diff and repository tests and compare with approved spec, design, test strategy and `tasks.md`. Submit JSON with every affected file `{path,classification:"compatible|conflicting|unknown",reason}`, `specReviewed`, `designReviewed`, `tasksReviewed`, `testsReviewed` all true and `retest` array. Run `change reconcile <name> --file <assessment.json>`. Compatible changes are preserved and incorporated, affected tests must rerun; conflicts reroute to approval review. Never reset, overwrite or attribute the changes to a human/agent without evidence.

For implementation, discover/use installed Superpowers (`subagent-driven-development` if available, otherwise installed execution skill), with `test-driven-development`. Feed each implementation agent **approved spec, design, test strategy and IDs, tasks.md, both guideline files, relevant code and tests**. `tasks.md` remains the task authority. For each test record failing RED, passing GREEN and refactor/retest evidence with `change tdd <name> --file <JSON>` (`{testId:"TEST-001",result:"fail|pass|refactor-pass",command:"..."}`); ensure actual command output supports claims. Run `change checkpoint <name>` after reviewed code changes and completed tasks. Never change approved business requirements silently. When all tasks are checked and verified, run `change done <name>` to enter the mandatory QE decision gate.

At QE decision STOP and ask developer to run `/specialist-qe <name> run "<bounded-question>"` or `/specialist-qe <name> skip ["reason"]`. No automatic QE run or skip.

## Verification and archive

- `verify`: only after valid QE run/completed or skip/skipped. Actually run tests, regression, build, static analysis, repo checks and traceability checks *on the final revision*. Create structured evidence with final `codeRevision`, approved `specRevision`/`testRevision`, `blockingIssues:0`, and passing `{passed:true,details:"actual commands/results"}` for `approvedTests`, `regressions`, `build`, `staticAnalysis`, `requiredChecks`, `traceability`, `tasks`, `specConsistency`, `qeFindings`. Use `change resume <name>` before verifying if edits occurred. Run `change verify <name> --file <evidence.json>`. Failed checks route back to implementation, and material edits require a fresh QE decision.
- `archive`: only after verified. Discover/use installed OpenSpec spec sync and archive capabilities; reconcile the approved requirements, test strategy, QE history and verification evidence into the archive, and accepted current specs into `openspec/specs/`. Supply a JSON archive result to `change archive <name> --file <evidence.json>` containing `openspecSynced:true`, `openspecArchived:true`, `archiveName:"<actual OpenSpec archive folder name>"`. Never claim archived without a real archive directory. Archiving does not merge or deploy.
