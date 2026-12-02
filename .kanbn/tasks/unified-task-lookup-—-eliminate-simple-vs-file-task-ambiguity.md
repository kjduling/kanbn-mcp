---
progress: 1
tags:
  - 'type:improvement'
  - 'area:tooling'
  - 'priority:medium'
created: 2026-12-02T19:19:51.669Z
updated: 2026-12-02T21:07:57.971Z
completed: 2026-12-02T21:07:57.915Z
---

# Unified task lookup — eliminate simple vs file task ambiguity

## Problem

When looking up a task by name (without knowing its ID), the agent often tries `kanbn_get_simple_task` first. If the task is file-based (not simple/inline), this fails silently, and the agent then has to do a second call with `kanbn_search` or construct the file path manually. This adds 2+ unnecessary round-trips per lookup.

The root cause: kanbn has two task types — **simple tasks** (inline text in column files) and **file tasks** (`.md` files in `.kanbn/tasks/`). The lookup tools (`kanbn_get_simple_task`, `kanbn_find_simple_tasks`) only work for simple tasks, but the agent rarely knows which type a task is before calling.

## Proposed Solutions



### 1. Unified `find_task_by_name` endpoint (highest priority)

One call that searches both simple AND file tasks:
```json
{ "name": "Phase 0.12: Define GameMode enum..." }
// Returns { id, name, column, type: 'simple'|'file' } or null
```

### 2. Auto-fallback in `kanbn_get_simple_task`

If the simple task lookup fails with "not found", automatically retry as a file task search (e.g., `kanbn_search` with name filter). Return the result in the same call — no second round-trip needed.

### 3. Better error messages

Instead of just "task not found", return:
```
Task "Phase 0.12..." not found as simple task.
Hint: this task exists as a file task (phase-0-12-define-game-mode...).
Try kanbn_get_task with that ID, or use kanbn_search.
```

### 4. `kanbn_find_task_by_name` as a lightweight search

Simpler than the full `kanbn_search` with filters — just name matching across both task types, returning the best match (or error if ambiguous).

## Implementation Plan



### Types



#### `UnifiedTaskResult` (new interface)

```typescript
interface UnifiedTaskResult {
    id: string;        // task identifier (simple task text or file task id)
    name: string;      // human-readable title
    column: string;    // which column the task lives in
    type: 'simple' | 'file';  // which kind of task this is
}
```

### Files



#### New Files

| File | Purpose |
|------|---------|
| `src/tools/unifiedLookup.ts` | New tool module: `handleKanbnFindTaskByName` handler + `findTaskByNameTool` definition + auto-fallback logic for simple task lookup |

#### Modified Files

| File | Changes |
|------|---------|
| `src/tools/simpleTasks.ts` | Modify `handleKanbnGetSimpleTask` to catch "No simple task found" errors and silently retry via `kanbn_search({ name: input })`. If a file task match is found, return it as JSON. If nothing matches at all, re-throw the original error. |
| `src/tools/index.ts` | Import and register the new unified lookup tool in the `definitions` array (place after `simpleTaskTools` for logical grouping) |
| `src/server.ts` | Re-export the new module: `export * from "./tools/unifiedLookup.js";` |

### Functions



#### `handleKanbnFindTaskByName` (new, in `src/tools/unifiedLookup.ts`)

**Signature:** `(args: Record<string, any>): Promise<McpResponse>`

**Purpose:** Single-call lookup across both simple and file tasks.

**Logic:**
1. Extract `input` (name to search) from args. Validate it's a non-empty string.
2. Call `instance.findSimpleTasks(input)` — if it returns exactly one match, return it immediately as the result (`type: 'simple'`).
3. If simple tasks return zero or multiple matches, call `instance.search({ name: input })` to search file tasks.
4. If file task search returns exactly one match, return it (`type: 'file'`).
5. If both searches return nothing, throw an error with a helpful message suggesting the closest match.
6. If either search returns multiple ambiguous matches, return all candidates with their columns and types so the caller can disambiguate.

**Return format:** JSON object — `{ id, name, column, type, ...taskData }` for single matches, or `{ candidates: [...], ambiguous: true }` for multiple matches.

#### `findSimpleTaskWithFallback` (new helper, in `src/tools/unifiedLookup.ts`)

**Signature:** `(instance: any, input: string): Promise<UnifiedTaskResult | null>`

**Purpose:** Encapsulates the "try simple, then file" logic used by both the new tool and the auto-fallback.

**Logic:** Same as above — try `findSimpleTasks`, fall back to `search({ name })`. Returns a single result or null if nothing found.

#### `handleKanbnGetSimpleTask` (modified, in `src/tools/simpleTasks.ts`)

**Current behavior:** Calls `instance.getSimpleTask(input)`, returns the simple task as JSON. Throws on failure.

**New behavior:**
1. Try the existing `instance.getSimpleTask(input)` path first (fast path for simple tasks).
2. If it throws with a message containing "No simple task found", catch it and call `findSimpleTaskWithFallback(instance, input)`.
3. If the fallback finds a file task, return it as JSON (same format as `handleKanbnGetTask` would).
4. If the fallback also returns null, re-throw the original error unchanged.

**Backward compatibility:** The tool name, schema, and error behavior for truly-missing tasks are unchanged. The only difference is that file tasks now also resolve through this tool instead of requiring a separate call.

### Classes

No new classes. No class modifications.

### Dependencies

No new npm packages required. All functionality uses existing kanbn library methods:
- `instance.findSimpleTasks(input)` — already available
- `instance.search({ name: input })` — already available
- `instance.getSimpleTask(input)` — already available (unchanged)

### Testing



#### New Test File: `tests/unified-lookup.test.ts`

| Test Case | Description |
|-----------|-------------|
| Finds simple task by name | Board with only a simple task matching the input → returns `{ type: 'simple', ... }` |
| Finds file task by name | Board with only a file task matching the input → returns `{ type: 'file', ... }` |
| Returns null when nothing found | No tasks match → throws "No task found matching..." |
| Returns candidates on ambiguity | Two simple tasks or two file tasks match → returns `{ candidates: [...], ambiguous: true }` |
| Prefers simple task over file task | Same name exists as both simple and file → returns the simple task |
| Mixed board (simple + file) | Board has both types, correct one matches → returns the right one |

#### Modified Tests: `tests/simple-tasks.test.ts`

| Test Case | Description |
|-----------|-------------|
| Auto-fallback to file task | Simple task lookup fails, file task exists with matching name → returns file task JSON |
| Original error preserved when nothing found | Neither simple nor file task exists → throws original "No simple task found" error |
| Existing simple task path unchanged | Simple task exists and matches → returns same result as before (no regression) |

### Implementation Order

1. **Create `src/tools/unifiedLookup.ts`** with `findSimpleTaskWithFallback` helper and `handleKanbnFindTaskByName` handler + tool definition.
2. **Modify `src/tools/simpleTasks.ts`** — wrap `handleKanbnGetSimpleTask` with try/catch that calls the fallback helper on "No simple task found" errors.
3. **Update `src/tools/index.ts`** — import and register the new tool in the definitions array (after `simpleTaskTools`).
4. **Update `src/server.ts`** — add re-export for the new module.
5. **Create `tests/unified-lookup.test.ts`** with all test cases from the table above.
6. **Add auto-fallback tests to `tests/simple-tasks.test.ts`**.
7. **Run full test suite** (`npm run test:run`) — fix any regressions, especially the tool-listing assertion in `kanbn-mcp.test.ts`.

## Acceptance Criteria

- [ ] `find_task_by_name(name)` searches both simple and file tasks, returns matching task with ID and column
- [ ] `kanbn_get_simple_task` auto-falls back to file task search on failure
- [ ] Error messages suggest the correct next step when a task is not found as simple
- [ ] All existing tools continue to work unchanged (backward compatible)

## References

- Related to: agent workflow efficiency, kanbn tooling improvements

## Sub-tasks

- [x] Create src/tools/unifiedLookup.ts with findSimpleTaskWithFallback helper and handleKanbnFindTaskByName handler + tool definition
- [x] Modify src/tools/simpleTasks.ts — wrap handleKanbnGetSimpleTask with try/catch auto-fallback
- [x] Update src/tools/index.ts — import and register the new tool in definitions array
- [x] Update src/server.ts — add re-export for unifiedLookup module
- [x] Create tests/unified-lookup.test.ts with all test cases
- [x] Add auto-fallback tests to tests/simple-tasks.test.ts
- [x] Run full test suite and fix regressions (kanbn-mcp.test.ts tool list)

## History

- type: created
  date: 2026-12-02T19:19:51.669Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: progress
  date: 2026-12-02T21:05:07.997Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
- type: moved
  date: 2026-12-02T21:07:57.915Z
  fromColumn: Backlog
  toColumn: Done
  author: Kevin J. Duling
