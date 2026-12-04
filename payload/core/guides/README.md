# Helper file formats

The package maintains manifest, prereq, integrations and checkpoint JSON under `.claude/helpful-workflow/`. Audit JSONL files record transitions. Per-change `WORKFLOW_STATE.md` includes human-visible YAML frontmatter and a canonical machine JSON block. Humans should not manually edit machine-owned files. Claude skills provide the agent integration instructions; the CLI verifies transitions.
