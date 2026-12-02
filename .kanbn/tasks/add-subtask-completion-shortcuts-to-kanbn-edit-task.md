---
tags:
  - 'type:improvement'
  - 'area:tooling'
  - 'priority:medium'
progress: 0
created: 2026-12-02T17:09:13.988Z
updated: 2026-12-02T17:09:44.196Z
---

# Add subtask completion shortcuts to kanbn_edit_task

## Problem

When completing all subtasks on a task via `kanbn_edit_task`, the tool requires replacing the entire subTasks array with every entry containing BOTH `text` AND `completed`. The agent (Qwen) repeatedly forgets to include the `text` field, causing validation errors in an infinite loop:

```
MCP error -32603: Invalid subTasks entry at index 0: "text" is required.
Sub-tasks are replaced as a whole collection, so an entry with no text would blank the sub-task it replaced.
```

The JSON schema doesn't mark `text` as required (only runtime validation), so the agent can't catch this before calling the tool. This creates a frustrating UX where the agent reads the task, tries to edit, fails, re-reads, and loops.

## Proposed Solutions (in priority order)



### 1. `completeSubTasks: true` flag (highest priority)

Add a simple boolean parameter that marks ALL subtasks as complete without requiring any array:
```json
{ "taskId": "...", "completed": true, "completeSubTasks": true }
```
This covers the ~90% case where an agent finishes all subtasks and wants to move the task to Done.

### 2. Per-subtask toggle endpoint

Allow completing individual subtasks without replacing the whole collection:
```json
{ "taskId": "...", "subTaskId": "Define GameMode enum...", "completed": true }
```
Or match by index/text substring for flexibility.

### 3. Smart default: preserve existing text

If `text` is omitted from a subtask entry, auto-fill it from the current task's subtask at that position. This way the agent doesn't need to read the task first.

### 4. Schema-level fix: mark `text` as required

Update the JSON schema so `text` is in the `"required"` array. This lets agents with schema-aware tool calling catch the error before making the call instead of after.

## Acceptance Criteria

- [ ] `completeSubTasks: true` parameter works on `kanbn_edit_task` and marks all subtasks complete
- [ ] Per-subtask toggle via `subTaskId` or text match works
- [ ] Omitting `text` in a subtask entry preserves the existing text (smart default)
- [ ] JSON schema marks `text` as required for subtask entries

## References

- Related to: agent UX improvements, kanbn_edit_task tool

## History

- type: created
  date: 2026-12-02T17:09:13.988Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
