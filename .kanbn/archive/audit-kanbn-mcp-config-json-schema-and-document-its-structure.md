---
created: 2026-11-28T04:11:13.943Z
updated: 2026-11-29T05:22:31.212Z
column: Todo
---

# Audit kanbn-mcp-config.json schema and document its structure

The kanbn-mcp-config.json file at $HOME/.kanbn/kanbn-mcp-config.json is the single source of truth for board configuration. It carries global default answers plus per-project overrides. The setup command reads/writes it, but no ticket documents what it actually contains or how it works.

This spike audits the config schema, maps out all fields and their defaults, and documents the resolution order (defaults ← global answers ← per-project overrides).

**References:**
- Consult `src/setup/types.ts` for SetupConfig, SetupAnswers, ProjectOverrides interfaces
- Consult `src/setup/questions.ts` for readConfig/writeConfig/resolveAnswers functions
- Consult README.md sections on setup/install for user-facing narrative

**Objective:**
Produce a clear, self-contained description of the kanbn-mcp-config.json schema: top-level shape, every field in SetupAnswers with its default, the per-project overrides map, and the per-field resolution order. This becomes the reference for any future work that touches config structure.

**Deliverables:**
- Updated description on this ticket documenting the full config schema
- List of all SetupAnswers fields with their defaults (from defaultAnswers())
- Resolution order diagram: defaults → global answers → project overrides
- Identification of any undocumented fields or inconsistencies between code and README

**Unit Tests Required:** N/A (spike task — output is documentation on this ticket)

**Completion Criteria:** Description updated with full schema documentation, all defaults listed, resolution order documented, and any code/README inconsistencies flagged.

### Notes

- The config lives in the user's home directory, NOT in the project — a board holds only board files (index.md, tasks/, archive/)
- Resolution is per-field: each field present in source wins over base (mergeAnswers)
- boardRoot always resolves to the project root, never inherited

## Sub-tasks

- [ ] Read SetupConfig/SetupAnswers/ProjectOverrides types from src/setup/types.ts
- [ ] Trace readConfig/writeConfig/resolveAnswers in src/setup/questions.ts to understand the full lifecycle
- [ ] List every SetupAnswers field with its default value from defaultAnswers()
- [ ] Document the per-field merge resolution order (defaults ← global answers ← project overrides)
- [ ] Compare code reality vs README narrative — flag any inconsistencies
- [ ] Write findings into this ticket's description

## History

- type: created
  date: 2026-11-28T04:11:13.943Z
  column: Todo
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: archived
  date: 2026-11-29T05:22:44.684Z
  fromColumn: Todo
  author: Kevin J. Duling
