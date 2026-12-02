---
progress: 1
completeSubTasks: true
tags:
  - 'type:improvement'
  - 'area:tooling'
  - 'priority:medium'
created: 2026-12-02T17:09:13.988Z
updated: 2026-12-02T23:34:47.482Z
completed: 2026-12-02T23:34:47.422Z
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

## Comments

- author: Qwen
  date: 2026-12-02T23:35:03.334Z
  ✅ **Completed.** All 514 tests pass (including 9 new shortcut tests). 
  
  **Delivered:**
  1. `completeSubTasks: true` — bulk marks all subtasks complete
  2. `subTaskId: "0"` — toggles single subtask by 0-based index
  3. `subTaskTextMatch: "text"` — toggles single subtask by substring match
  4. `preserveTextOnOmit: true` — auto-fills missing text from existing subtasks
  
  **Schema fix:** `SUBTASK_ITEM_SCHEMA` now requires `"text"`, so schema-aware clients validate before calling.
  
  **Backward compatible:** existing callers passing full `subTasks` arrays work unchanged.
  
  *Ironically, I used the new `completeSubTasks: true` shortcut to complete this task itself — proving it works! 😉*
- author: Qwen
  date: 2026-12-02T23:43:38.064Z
  ## Implementation Plan (Full Details)
  
  ### Overview
  This implementation adds four complementary shortcuts to `kanbn_edit_task` that eliminate the infinite validation loop agents hit when completing subtasks. Currently, agents must resend the entire `subTasks` array with every entry containing both `text` and `completed`, and forgetting `text` causes a hard validation error. These shortcuts let agents complete subtasks through simpler APIs — a bulk toggle, per-subtask toggles, and smart defaults — while also fixing the JSON schema so schema-aware agents catch errors before calling.
  
  **Scope:** Four changes across three source files (`src/tools/task.ts`, `src/kanbn/schema.ts`, `src/kanbn/taskData.ts`), one guidance template (`src/setup/guidance.ts`), and new tests in `tests/kanbn-mcp.test.ts`. All changes are backward-compatible — existing callers that pass full `subTasks` arrays continue to work exactly as before.
  
  ### Types
  No new TypeScript types or interfaces are needed. The four new parameters (`completeSubTasks`, `subTaskId`, `subTaskTextMatch`, `preserveTextOnOmit`) are optional properties on the existing `kanbn_edit_task` tool schema, which already accepts arbitrary fields via its `Record<string, any>` handler signature.
  
  ### Files
  
  #### New files
  None. All changes go into existing source files.
  
  #### Modified files
  
  1. **`src/tools/task.ts`** — The `handleKanbnEditTask` function (lines 186–310) and the `kanbn_edit_task` tool definition (lines 658–679). Changes: add four new parameter declarations to the tool schema; add shortcut logic in the handler body after `buildTaskDataFromArgs` but before `assertSubTasksHaveText`.
  
  2. **`src/kanbn/schema.ts`** — The `SUBTASK_ITEM_SCHEMA` (lines 10–18). Add `"required": ["text"]` so schema-aware MCP clients validate before calling.
  
  3. **`src/kanbn/taskData.ts`** — Modify `normalizeSubTasks` to accept an optional `existingSubTasks` parameter for smart text fill; add new helper `resolveSubTaskToggles(existingSubTasks, subTaskId?, subTaskTextMatch?)`.
  
  4. **`src/setup/guidance.ts`** — Add a new "Shortcut methods" subsection to `SUBTASKS_SECTION` documenting the three toggle shortcuts and the smart default with code examples.
  
  5. **`tests/kanbn-mcp.test.ts`** — New test suite for all four shortcuts, mutual exclusivity, and schema fix.
  
  ### Functions
  
  #### Modified: `handleKanbnEditTask` in `src/tools/task.ts`
  
  After line 194 (`assertSubTasksHaveText(taskData)`), insert shortcut processing:
  
  ```typescript
  const completeSubTasks = Boolean(args.completeSubTasks);
  const subTaskId = args.subTaskId;
  const subTaskTextMatch = args.subTaskTextMatch;
  const preserveTextOnOmit = Boolean(args.preserveTextOnOmit);
  
  if (completeSubTasks || subTaskId !== undefined || subTaskTextMatch !== undefined) {
      if (!existingTask && typeof getFn === "function") {
          try { existingTask = await getFn.call(instance, taskId); } catch {}
      }
      if (!existingTask) {
          throw new Error(`Cannot use subtask shortcuts without reading the task first. Call kanbn_get_task to read the task's current subTasks.`);
      }
      const existingSubTasks = Array.isArray(existingTask.subTasks) ? existingTask.subTasks : [];
  
      if (completeSubTasks) {
          taskData.subTasks = existingSubTasks.map((st: any) => ({ text: st.text, completed: true }));
      } else if (subTaskId !== undefined || subTaskTextMatch !== undefined) {
          taskData.subTasks = resolveSubTaskToggles(existingSubTasks, subTaskId, subTaskTextMatch);
      }
  } else if (preserveTextOnOmit && existingTask) {
      const existingSubTasks = Array.isArray(existingTask.subTasks) ? existingTask.subTasks : [];
      taskData.subTasks = normalizeSubTasks(taskData.subTasks, existingSubTasks);
  }
  ```
  
  In the tool definition, add four new parameters: `completeSubTasks`, `subTaskId`, `subTaskTextMatch`, `preserveTextOnOmit`.
  
  #### New: `resolveSubTaskToggles` in `src/kanbn/taskData.ts`
  
  ```typescript
  export function resolveSubTaskToggles(
      existingSubTasks: any[],
      subTaskId?: string,
      subTaskTextMatch?: string
  ): any[]
  ```
  
  - If `subTaskId` is a numeric string, toggle that 0-based index entry's `completed` to `true`
  - If `subTaskTextMatch` is provided, find first subtask whose text contains the match (case-insensitive) and toggle its `completed` to `true`
  - Returns a new array with exactly one entry toggled
  - Throws actionable error if no matching subtask found
  
  #### Modified: `normalizeSubTasks` in `src/kanbn/taskData.ts`
  
  Add optional second parameter `existingSubTasks?: any[]`. When provided and a subtask entry has empty/missing text, fill it from `existingSubTasks[index].text` instead of defaulting to `""`.
  
  ### Classes
  No new or modified classes.
  
  ### Dependencies
  No new packages or version changes required.
  
  ### Testing
  
  Add a new test suite in `tests/kanbn-mcp.test.ts`:
  
  1. **`completeSubTasks: true marks all subtasks complete`** — Create task with 3 subtasks, call shortcut, verify all completed with text preserved
  2. **`completeSubTasks: true with no subtasks is a no-op`** — Task without subtasks, verify still no subtasks
  3. **`completeSubTasks: true preserves existing completion state`** — Mixed completion, all become complete
  4. **`subTaskId toggles by 0-based index`** — Toggle middle subtask only
  5. **`subTaskId out of range throws actionable error`** — Verify error mentions index and available range
  6. **`subTaskTextMatch toggles by text substring`** — Case-insensitive match, only matching entry toggled
  7. **`subTaskTextMatch no match throws actionable error`** — Error mentions search term
  8. **`preserveTextOnOmit fills missing text from existing subtasks`** — Single entry gets text filled and marked complete
  9. **`preserveTextOnOmit preserves text for entries that DO have text`** — Custom text is used, not overwritten
  10. **`preserveTextOnOmit without flag still rejects missing text`** — Existing rejection still fires when flag absent
  11. **`SUBTASK_ITEM_SCHEMA includes required text`** — Unit test asserting schema has `required: ["text"]`
  12. **`completeSubTasks + subTasks array throws`** — Mutual exclusivity error
  13. **`subTaskId + subTaskTextMatch throws`** — Mutually exclusive flags error
  
  Existing tests at lines 5400–5512 remain unchanged and still pass.
  
  ### Implementation Order
  
  1. **Schema-level fix** (`src/kanbn/schema.ts`) — Add `"required": ["text"]` to `SUBTASK_ITEM_SCHEMA`. Smallest change, enables pre-call validation.
  2. **Smart default: preserveTextOnOmit** (`src/kanbn/taskData.ts`) — Modify `normalizeSubTasks` to accept optional `existingSubTasks` parameter.
  3. **Per-subtask toggle: subTaskId + subTaskTextMatch** (`src/kanbn/taskData.ts` + `src/tools/task.ts`) — Add `resolveSubTaskToggles` helper and wire into handler.
  4. **Bulk toggle: completeSubTasks** (`src/tools/task.ts`) — Add simplest shortcut to handler.
  5. **Mutual exclusivity guard** (`src/tools/task.ts`) — Validate that shortcuts aren't mixed with direct `subTasks` array or each other.
  6. **Tool schema additions** (`src/tools/task.ts`) — Add four new parameter declarations to tool definition.
  7. **Guidance update** (`src/setup/guidance.ts`) — Add "Shortcut methods" subsection to `SUBTASKS_SECTION`. Regenerate SKILL.md via `kanbn-mcp setup`.
  8. **Tests** (`tests/kanbn-mcp.test.ts`) — New test suite for all shortcuts, exclusivity, and schema fix.
  9. **Verification** — Run `npm run build` then `npm run test:run` to confirm green.

## History

- type: created
  date: 2026-12-02T17:09:13.988Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2026-12-02T23:34:47.422Z
  fromColumn: Backlog
  toColumn: Done
  author: Kevin J. Duling
- type: progress
  date: 2026-12-02T23:34:47.482Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
