---
name: specialist-qe
description: Explicit developer-only selection of optional Agentic QE run with bounded question, or skip with reason, while retaining required verification gates.
disable-model-invocation: true
argument-hint: '<change-name> status|run "bounded question"|skip ["reason"]'
---
# Specialist QE (human choice)

Write `$ARGUMENTS` verbatim to a temp text file with the write tool; run `npx --no-install helpful-workflow parse specialist-qe --file <file>`. Do not treat an agent suggestion as an explicit developer decision.

- `status` -> `npx --no-install helpful-workflow qe status <name>`.
- `run` -> run `npx --no-install helpful-workflow qe run <name> --question "<exact bounded developer question>"` **only if Agentic QE was actually verified available**. Discover available Agentic QE skill/plugin/tool capability rather than guessing commands; bring approved requirements, test strategy, changed code/tests and current verification evidence. QE analyzes and reports specialized findings; it does not own production or executable-test changes. Persist structured findings `{summary,blocking,requiresRefinement,materialSpecChange}` through `qe complete <name> --file <findings.json>`. Blocking/refinement routes back to Superpowers and **another explicit QE run/skip choice**. Material spec/design changes reopen relevant approval gates. No automatic QE runs.
- `skip` -> `npx --no-install helpful-workflow qe skip <name> [--reason "..."]` only on explicit developer selection. This records `agentic_qe.decision=skip`, `status=skipped` and permits final verification. Skipping QE does **not** waive TDD, tests, build, static analysis, regression tests or verification.

If QE is not installed, warn that `run` cannot proceed and ask for an explicit skip (do not choose for the developer).
