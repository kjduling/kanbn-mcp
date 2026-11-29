---
created: 2026-11-28T18:19:23.110Z
updated: 2026-11-29T20:59:08.383Z
assigned: Qwen
progress: 1
tags:
  - spike
  - medium
started: 2026-11-29T06:28:32.879Z
completed: 2026-11-29T20:59:08.383Z
---

# Investigate why Qwen struggles to update sub-tasks via kanbn_edit_task

## Problem

Qwen repeatedly fails to update sub-tasks via `kanbn-edit-task` despite explicit schema warnings, SKILL.md guidance, and error messages. It sends only `{ completed: true }` without the required `"text"` field, causing validation rejection.

## Root Cause Analysis

The failure is due to **LLM behavior patterns**, not missing information:

1. **SKILL.md is a "skill" file, not a "system prompt"** — Cline loads it as reference material, not hard rules. Qwen treats it as background reading rather than mandatory procedure.
2. **Guidance was declarative, not procedural** — It stated the rule ("always read first") but didn't give a mechanical step-by-step procedure with code examples that LLMs respond to better.
3. **"I understand" ≠ "I'll change my behavior"** — Qwen acknowledges errors in its reasoning trace but next-token generation still follows the default pattern (partial updates).
4. **Sometimes Qwen gets it right** — Confirms this isn't a missing-information problem; when context cues point toward read-modify-write, Qwen can do it.

## Implementation: Procedural Guidance Restructure

Updated 3 files to convert declarative guidance into a mandatory step-by-step procedure:

### Files Changed

1. **`src/setup/guidance.ts`** — Source template (SUBTASKS_SECTION constant)
2. **`skills/kanbn/SKILL.md`** — Project-level SKILL.md (regenerated via `kanbn-mcp setup`)
3. **`~/.cline/skills/kanbn/SKILL.md`** — Global Cline skill (manually synced)

### What Changed

- Replaced single paragraph of guidance with a numbered 4-step procedure
- Added a complete code example showing the read-modify-write pattern
- Added explicit warning: "NEVER send only `{ completed: true }` without `"text"`"
- Split into two subsections: "Updating sub-task completion" and "Creating tasks with sub-tasks"

### Test Results

All 466 tests pass. The `repo-shipped SKILL.md matches renderer output` test validates that the committed file matches the template.

## Why This Should Help

LLMs respond much better to **procedural instructions** (numbered steps + code examples) than declarative rules. The new format:
- Gives Qwen a mechanical procedure to follow, not just a rule to remember
- Provides a concrete code example that matches exactly what needs to be sent
- Uses visual emphasis (**in order**, ⚠️, NEVER) to draw attention to the critical pattern

## Sub-tasks

- [x] Trace codebase pipeline: SKILL.md → guidance.ts → tool schema → server validation
- [x] Identify where guidance exists and why Qwen ignores it
- [x] Analyze Qwen's failure pattern (partial updates, error recovery, retries)
- [x] Evaluate implementation strategies: procedural SKILL.md vs tool-level fixes
- [x] Implement: restructure SUBTASKS_SECTION in guidance.ts with numbered procedure + code example
- [x] Sync updated SKILL.md to project and global Cline locations
- [x] Run test suite to verify no regressions

## Relations

- [depends-on kanbn-edit-task-silently-wipes-sub-task-text-when-sub-tasks-entries-omit-text](kanbn-edit-task-silently-wipes-sub-task-text-when-sub-tasks-entries-omit-text.md)

## Comments

- author: Qwen
  date: 2026-11-29T05:08:23.878Z
  Ticket reformatted (2026-11-28): renamed from "Determine why Qwen often cannot update a subtask" to match the project's spike ticket conventions. Added: Background section with context about the related fixed bug, API requirements, existing guidance audit, open questions, References with source file paths, Deliverables, 4 structured subtasks, Unit Tests Required, and Completion Criteria. Added depends-on relation to the now-Done bug fix ticket.

## History

- type: created
  date: 2026-11-28T18:19:23.110Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2026-11-29T06:28:32.879Z
  fromColumn: Backlog
  toColumn: In Progress
  author: Kevin J. Duling
- type: moved
  date: 2026-11-29T06:39:19.895Z
  fromColumn: In Progress
  toColumn: Done
  author: Kevin J. Duling
- type: moved
  date: 2026-11-29T15:10:16.552Z
  fromColumn: Done
  toColumn: In Progress
  author: Kevin J. Duling
- type: progress
  date: 2026-11-29T18:27:45.583Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2026-11-29T20:59:08.383Z
  fromColumn: In Progress
  toColumn: Done
  author: Kevin J. Duling
