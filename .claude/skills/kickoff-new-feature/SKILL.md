---
name: kickoff-new-feature
description: Begin a feature with explicit Confluence-reference answer, current OpenSpec artifacts, and separate human specification review gate.
disable-model-invocation: true
argument-hint: '<feature-description>'
---
# Governed feature kickoff

Treat `$ARGUMENTS` as verbatim, not a guessed command. Write to a text file via the write tool and validate via `npx --no-install helpful-workflow parse kickoff-new-feature --file <text-file>`. Consult `.claude/workflows/feature-lifecycle.md`.

1. Check `npx --no-install helpful-workflow init status`. Do not proceed unless initialization is approved and ready.
2. Ask **exactly**: "Are there any Confluence documents you want me to use as references for this feature? If yes, please provide the Confluence page link(s). If not, just say no." Require a direct answer (yes with links or no); do not infer no from silence.
3. Before any Confluence read, run `npx --no-install helpful-workflow integration status`. If MCP or Confluence is already unavailable/failed/unknown, **warn immediately**, do not call a failing or unverified read tool. Accept supplied HTTPS links but mark them `unread`, state business gaps, and continue specification using available repo context. If both are `available`, attempt actual reads with the installed Atlassian MCP; cite page URLs, requirements, constraints, acceptance criteria actually obtained. If an actual read fails, stop further reads, update the integration status to `failed`, mark remaining refs `unread` and warn. Never invent Confluence content or log credentials.
4. Choose a unique lowercase kebab-case OpenSpec change name and show it to the developer. Create the change using `npx --no-install helpful-workflow change create <name> --description <description> --confluence yes|no --links <JSON-file>`; use `no` without links. If Confluence was read successfully, pass a JSON file of `{url,status:"read",summary,requirements:[]}` records through `change references <name> --file <JSON>` (all links in supplied order). For failed/unknown connections use `unread`; never call `read` and pretend success.
5. Discover and use the installed OpenSpec proposal capability to produce `openspec/changes/<name>/proposal.md`, `design.md`, `tasks.md`, and `specs/` delta files. Consult relevant accepted `openspec/specs/` where present, but they need not already exist. Preserve `CONFLUENCE_REFERENCES.md` and `WORKFLOW_STATE.md`.
6. Run `npx --no-install helpful-workflow change submit-spec <name>`. Present proposal, specifications, design, tasks and traceability; stop at **human specification approval**. Developer must explicitly run `/continue-feature <name> approve` to proceed. Do not produce test strategy or implementation until approved.
