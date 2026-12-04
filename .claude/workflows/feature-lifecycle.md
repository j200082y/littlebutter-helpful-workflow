# Feature lifecycle and framework mapping

1. `kickoff-new-feature`: initialized repository; explicit Confluence yes/no; read only with known working MCP; OpenSpec proposal + specs + design + tasks; human specification review.
2. `continue-feature approve`: first approval covers specifications **only**. Agent creates TEST_STRATEGY with stable IDs mapped to business requirement IDs; human test-strategy review.
3. Second `continue-feature approve`: approved tests allow Superpowers subagent-driven (when supported) TDD implementation; pass both repository guidelines, test IDs and tasks.md to each agent. Never infer a TDD test pass from code existence.
4. Mandatory `/specialist-qe` developer choice: Agentic QE `run "bounded question"` or explicit `skip`. QE findings requiring code changes return to implementation; new QE choice follows refinement. No independent QE code patches.
5. `continue-feature verify`: fresh build/tests/static/traceability evidence from last code revision, valid QE selection; hard stop on failure.
6. `continue-feature archive`: installed OpenSpec sync/archive; preserve approved artifacts, QA/QE findings and audit trail. Never auto merge/deploy.

Use available framework skills, not a hardcoded slash command alias. The engine gates are deterministic and survive separate Claude sessions. All OpenSpec accepted specs live under `openspec/specs/`, active change state under `openspec/changes/<name>/`.
