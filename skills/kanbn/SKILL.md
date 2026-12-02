---
name: kanbn
description: Work with a Kanbn board through the kanbn-mcp tools - file, edit, move, and track tickets using the board's tag vocabulary, sub-task structure, and bidirectional relation links. Use when planning, filing, editing, moving, or searching tickets on a Kanbn board.
version: 1
---

# Kanbn board guidance

This board is worked through the kanbn-mcp MCP tools (kanbn_create_task,
kanbn_edit_task, kanbn_get_task, kanbn_move_task, kanbn_add_relation,
kanbn_search, ...). Follow the conventions below for every interaction.

## Board and columns

Project: Kanbn
Board root: the project root containing the .kanbn directory

Columns (do not move a task to a column not listed here):

- Backlog — queued but not started
- Todo — up next, defined and ready to pick up
- In Progress — actively being worked
- Done — complete and verified
- Blocked — waiting on something outside this board

## Tags - classify every ticket

Every ticket carries two tags: one type and one priority.

Type (exactly one: typ:bug, typ:feature, typ:documentation, typ:spike):

- typ:bug — incorrect behavior
- typ:feature — new capability
- typ:documentation — docs, examples, and typo-level edits
- typ:spike — research or prototype

Priority (pri:critical, pri:high, pri:medium, pri:low):

- pri:critical — blocks the release
- pri:high — important, do next
- pri:medium — normal priority
- pri:low — nice to have

When unsure which tag is closest, prefer the best match and ask the board owner rather than inventing a new tag. Reuse existing tags; never invent a new family or format.

## Filing tickets

Create tickets with kanbn_create_task. Always:

- set the ticket's type and priority tags at creation
- put the breakdown in the subTasks array, never as bullet lists in description:
  - the work items
  - acceptance test items ("verify that ...")
  - unit test requirements ("add a test for ...")
- set assigned, due, started, and progress whenever you know them

Bullets in description are invisible to the board: they don't render, aren't
tracked, and don't count in kanbn_search.

A description must not contain an unfenced level-2 heading that names a
reserved section - "## Metadata", "## Sub-tasks", "## Relations", "## Comments"
or "## History". Kanbn treats such a heading as the real section wherever it
appears, silently truncating the description and re-parsing what follows. The
write is rejected; show a heading like that demoted ("### Sub-tasks") or inside
a fenced code block instead.

## Sub-tasks

Put sub-task breakdowns in the `subTasks` array when creating or editing tasks — never as bullet lists in description. Bullets in description are invisible to the board.

### Updating sub-task completion — REQUIRED procedure

When you need to change the `completed` flag on any sub-task, follow these steps **in order**:

1. Call `kanbn_get_task` with the task's ID
2. Extract the full `subTasks` array from the response
3. Build a new `subTasks` array with **every** entry, including both `"text"` and `"completed"`
4. Call `kanbn_edit_task` with the complete `subTasks` array

**Example:**

```
// Step 1: Read the current task
kanbn_get_task({ taskId: "my-task" })
// → returns { subTasks: [{ text: "Do A", completed: false }, ...] }

// Step 2-3: Build full array (EVERY entry needs text + completed)
const newSubTasks = [
  { text: "Do A", completed: true },   // changed
  { text: "Do B", completed: false },  // unchanged
];

// Step 4: Write the complete array
kanbn_edit_task({ taskId: "my-task", subTasks: newSubTasks });
```

⚠️ **NEVER send only `{ completed: true }` without `"text"`. The edit will be rejected.**

### Shortcut methods (simpler alternatives)

For common completion patterns, you can use shortcut parameters instead of
resending the full `subTasks` array:

- **`completeSubTasks: true`** — Marks ALL subtasks as complete in one call.
  Use this when finishing all work on a task before moving it to Done.
  ```
  kanbn_edit_task({ taskId: "my-task", completeSubTasks: true })
  ```

- **`subTaskId: "0"`** — Completes the subtask at that 0-based index position.
  ```
  kanbn_edit_task({ taskId: "my-task", subTaskId: "0" })
  ```

- **`subTaskTextMatch: "write tests"`** — Completes the first subtask whose
  text contains the match string (case-insensitive).
  ```
  kanbn_edit_task({ taskId: "my-task", subTaskTextMatch: "write tests" })
  ```

- **`preserveTextOnOmit: true`** — When sending partial `subTasks` entries that
  omit `text`, auto-fill from the existing task's subtask at that position.
  ```
  kanbn_edit_task({ taskId: "my-task", preserveTextOnOmit: true, subTasks: [{ completed: true }] })
  ```

⚠️ Shortcut parameters are mutually exclusive with a direct `subTasks` array.

### Creating tasks with sub-tasks

When creating a task with sub-tasks, include the full `subTasks` array in the creation call. Each entry must have a `"text"` field (required) and an optional `"completed"` flag (defaults to `false`).

Sub-tasks replace as a whole collection on every edit. To tick one off (or reopen it), resend the FULL `subTasks` array — every entry with its `"text"` and its `"completed"` flag.
An entry with no text is rejected, because it would blank the sub-task it replaced.

## Relations - link tickets

Wire tickets with relations:

- A depends-on B  =>  also add B blocks A
- X duplicate-of Y  =>  also add Y duplicated-by X
- related-to is symmetric - record it once on either ticket

Create BOTH ends of a directed pair when the relationship is mutual: A depends-on B implies B blocks A; X duplicate-of Y implies Y duplicated-by X.

Prefer kanbn_add_relation for edges. kanbn_edit_task and kanbn_set_relations
replace the whole relations array, so read the current task first
(kanbn_get_task) before re-supplying relations.

## Progress and completion

Progress is derived from the work, not typed in: a ticket with sub-tasks is
complete to the fraction of sub-tasks ticked, and a ticket with no sub-tasks is
0% while open and 100% once it sits in a completed column. The tools recompute
it on every create, edit and move, so never set it by hand.

A ticket is only Done when it is genuinely finished: progress is 100% AND its
tests pass. Moving an incomplete ticket into a completed column still goes
through but now reports a warning - treat that warning as a stop sign, not a
formality, and move the ticket back out until the work (and its tests) are
complete.

## Verify after every create/edit

Follow kanbn_create_task or kanbn_edit_task with kanbn_get_task (or
kanbn_status) and confirm name, tags, subTasks, relations, and column.
Stale or abbreviated arguments silently drop data.

<!-- generated by kanbn-mcp setup; re-run `kanbn-mcp setup` to regenerate, `kanbn-mcp uninstall` to remove -->
