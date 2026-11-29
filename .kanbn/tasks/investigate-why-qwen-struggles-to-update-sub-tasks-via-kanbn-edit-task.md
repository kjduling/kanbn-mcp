---
created: 2026-11-28T18:19:23.110Z
updated: 2026-11-29T15:26:08.857Z
assigned: Qwen
tags:
  - spike
  - medium
started: 2026-11-29T06:28:32.879Z
---

# Investigate why Qwen struggles to update sub-tasks via kanbn_edit_task

## Background

Qwen (and other LLM agents) frequently fail to correctly update sub-tasks through `kanbn_edit_task`. The root cause was identified and fixed in ticket `kanbn-edit-task-silently-wipes-sub-task-text-when-sub-tasks-entries-omit-text` (now **Done**): the API now rejects any `subTasks` entry with empty/whitespace-only text, throwing an actionable error.

**EXAMPLE**
```json
{
  "taskId": "investigate-why-qwen-struggles-to-update-sub-tasks-via-kanbn-edit-task",
  "path": "/Users/kevin/Dev/kanbn-mcp",
  "subTasks": [
    {
      "completed": true
    },
    {
      "completed": true
    },
    {
      "completed": true
    },
    {
      "completed": true
    }
  ]
}
```
**Error:**
```json
{"error":"MCP error -32603: Invalid subTasks entry at index 0: \"text\" is required. Sub-tasks are replaced as a whole collection, so an entry with no text would blank the sub-task it replaced. To change completion, resend the full subTasks array with every entry's \"text\" and \"completed\"."}
```

**RESULT**
```
Cline ran into 6 errors in a row and stopped the task.

Latest: tool_execution_failed: Detected 5 consecutive identical calls to `kanbn__kanbn_edit_task`; stopping to avoid a loop.
```

However, the underlying workflow gap may still exist: **how does Qwen know to resend the FULL subTasks array when editing?**

### What the API requires

- `kanbn_edit_task` replaces `subTasks` as a **whole collection** (same as `relations` and `comments`)
- Each entry must have a non-empty `text` field plus an optional `completed` flag
- An entry with no text is rejected: `Invalid subTasks entry at index N: "text" is required. Sub-tasks are replaced as a whole collection, so an entry with no text would blank the sub-task it replaced. To change completion, resend the full subTasks array with every entry's "text" and "completed".`

### What guidance exists today

- **SKILL.md** (lines 57-60): states that sub-tasks replace as a whole collection and the full array must be resent
- **Tool schema**: `SUBTASKS_PROPERTY` in `src/kanbn/schema.ts` describes each entry's fields but does NOT include a description warning about replace semantics (unlike `RELATIONS_PROPERTY` which has an explicit WARNING note)
- **SKILL.md** says "verify after every create/edit" but doesn't explicitly instruct Qwen to **read the current task first** before editing sub-tasks

### Open questions

1. Does the SKILL.md guidance sufficiently tell Qwen to call `kanbn_get_task` before editing sub-tasks?
2. Is the tool schema for `subTasks` missing a replace-all warning (like `RELATIONS_PROPERTY` has)?
3. Are there other gaps in the guidance that cause Qwen to attempt partial updates?

## References

- Fixed ticket: `kanbn-edit-task-silently-wipes-sub-task-text-when-sub-tasks-entries-omit-text` (Done, progress=1)
- Source: `src/kanbn/taskData.ts` — `assertSubTasksHaveText()`, `buildTaskDataFromArgs()`
- Source: `src/kanbn/schema.ts` — `SUBTASKS_PROPERTY`, `SUBTASK_ITEM_SCHEMA`
- Source: `src/tools/task.ts` — `kanbn_edit_task` tool definition (line 654)
- Guidance: `skills/kanbn/SKILL.md` — sub-task section (lines 57-60)

## Deliverables

- Decision on whether additional guidance/schema changes are needed
- Concrete diff for any SKILL.md updates
- Concrete diff for any tool schema updates (e.g., adding a replace-all warning to `SUBTASKS_PROPERTY`)

## Subtasks

- [ ] Audit the current SKILL.md sub-task section: does it explicitly instruct Qwen to call kanbn_get_task before editing sub-tasks? Compare with how relations are handled (SKILL.md says "read the current task first via kanbn_get_task before re-supplying relations")
- [ ] Audit the SUBTASKS_PROPERTY tool schema: does it include a replace-all warning like RELATIONS_PROPERTY does? Draft the wording if missing.
- [ ] Compare sub-task guidance vs relation guidance in SKILL.md — is there an asymmetry in how explicit the instructions are?
- [ ] Decide on needed changes (SKILL.md only, schema only, or both) with rationale and document on this ticket

## Unit Tests Required: N/A (spike task — output is a decision document on this ticket)



## Completion Criteria

Decision documented on this ticket with rationale. Implementation diffs written if the decision requires code changes.

### Status

## Sub-tasks

- [ ] Audit the current SKILL.md sub-task section: does it explicitly instruct Qwen to call kanbn_get_task before editing sub-tasks? Compare with how relations are handled (SKILL.md says "read the current task first via kanbn_get_task before re-supplying relations")
- [ ] Audit the SUBTASKS_PROPERTY tool schema: does it include a replace-all warning like RELATIONS_PROPERTY does? Draft the wording if missing.
- [ ] Compare sub-task guidance vs relation guidance in SKILL.md — is there an asymmetry in how explicit the instructions are?
- [ ] Decide on needed changes (SKILL.md only, schema only, or both) with rationale and document on this ticket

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
