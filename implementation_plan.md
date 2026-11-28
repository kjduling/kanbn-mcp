# Implementation Plan: Remove kanbn-mcp-config.json persistence

## Overview

Remove the entire `kanbn-mcp-config.json` persistence layer from `$HOME/.kanbn/`. Every `kanbn-mcp setup` run will be fully independent — ask questions each time, write guidance files, write nothing to disk beyond the project guidance. This eliminates the global config file, the per-project overrides map, the `--project` flag, the `boardPath` feature (never implemented), and all merge/resolve logic that existed solely to support them. The result is a simpler codebase with fewer moving parts: setup asks, writes guidance, done.

## Types

### src/setup/types.ts — Remove / Simplify

**Remove:**
- `SetupConfig` interface (entire type) — no config file means no config schema
- `ProjectOverrides` type alias — per-project overrides gone
- `WrittenTarget.changed` field — not needed once we drop the config-driven uninstall flow; `changed` was only used to distinguish "wrote this" from "already had this". We'll simplify the uninstall flow.

**Keep unchanged:**
- `SetupColumn`, `SetupTagVocab`, `TagStyle`, `SetupCustomField`
- `SetupAnswers` — still needed for the interactive prompts and guidance rendering
- `HostSlug`, `RegisteredTarget`

## Files

### src/setup/types.ts
- Remove `SetupConfig` interface (lines 85-94)
- Remove `ProjectOverrides` type alias (line 83)
- Remove `WrittenTarget.changed` field (line 69) — simplify to `{ path, host, kind }`

### src/setup/questions.ts
**Remove entirely:**
- `configPath(home)` function (lines 35-37)
- `readConfig(home)` function (lines 40-51)
- `writeConfig(home, config)` function (lines 54-57)
- `MERGEABLE_ANSWER_FIELDS` constant (lines 65-75)
- `NON_EMPTY_ARRAY_FIELDS` constant (line 78)
- `mergeAnswers(base, source)` function (lines 81-96)
- `resolveAnswers(root, config, opts)` function (lines 103-114) — replaced by direct default answers
- `answersFor(root, home)` function (lines 117-119) — no config to read from
- `projectOverrides(global, final)` function (lines 126-134)
- The `collectAnswers` function's config-reading logic (lines 490-510) — simplify to just defaults or interactive prompts

**Simplify:**
- `collectAnswers(args)` — remove `home` and `project` from args. Remove the `resolveAnswers` call. Just return `defaultAnswers(root)` (or merge with `--json` import if we keep that flag).
- `promptLoop` and `promptAnswers` — keep unchanged, they drive interactive prompts

**Keep unchanged:**
- `defaultAnswers(boardRoot)` — still the source of defaults
- `skillPlaceholderAnswers()` — still needed for the shipped SKILL.md
- All parsing helpers (`parseColumns`, `parseTags`, etc.)
- All formatting helpers (`formatColumns`, `formatTags`, etc.)

### src/setup/index.ts
**Remove:**
- `--project` from `SETUP_FLAGS` set (line 68)
- `project: boolean` from `SetupArgs` interface (line 43)
- `args.project` parsing in `parseSetupArgs` (line 149)
- The `config: SetupConfig = readConfig(home)` block in `runSetup` (lines 448-457)
- `projectOverrides(globalAnswers, collected)` call in `runSetup` (lines 450-454)
- `writeConfig(home, config)` call in `runSetup` (line 487)
- The `answersFor(root, home)` call in `runUninstall` (line 696) — uninstall recomputes from host detection alone
- The "Configuration left in place" message in `runUninstall` (lines 776-778)
- Imports of `answersFor`, `configPath`, `projectOverrides`, `readConfig`, `resolveAnswers`, `writeConfig`, `SetupConfig`

**Simplify:**
- `runSetup` — always ask questions (or use defaults via `--yes`). No config read/write. Guidance rendering uses `defaultAnswers(root)` directly.
- `runUninstall` — recomputes targets from host detection + default answers only. No config lookup.

### src/server.ts
**Update HELP_TEXT:**
- Remove the `--project` flag documentation (lines 242-243)
- Update the SETUP section narrative to remove references to config persistence, per-project overrides, and "re-runs amend"
- Remove mention of `$HOME/.kanbn/kanbn-mcp-config.json`

### README.md
**Update sections:**
- Remove paragraph about answers persisting to `kanbn-mcp-config.json` (line 234)
- Remove the `--project` flag from the flags table (line 242)
- Update the narrative around "re-runs amend" — now re-runs just overwrite
- Remove mention of per-project overrides and per-field resolution

### tests/setup.test.ts
**Major rewrite needed:**
- Remove all imports of `readConfig`, `writeConfig`, `configPath`, `projectOverrides`, `resolveAnswers`, `SetupConfig`
- Remove `--project` flag parsing test (line 74)
- Remove all tests that verify config file creation/persistence (tests around lines 559, 596, 634, 706, 815, 840, 934, 946-1067)
- Remove `projectOverrides` unit tests (lines 969-974)
- Remove "no-flag setup writes only the global answers; --project writes only its override entry" test suite (lines 977-1067)
- Update `runSetup` calls to remove `--project` flag usage
- Simplify tests that verify guidance file writing — they still pass, just without config intermediation
- Remove the global skill answersFor regression test context (line 1208)

## Functions

### src/setup/questions.ts — Removed
| Function | Purpose | Replacement |
|----------|---------|-------------|
| `configPath(home)` | Return path to config file | N/A — no config file |
| `readConfig(home)` | Load config from disk | N/A — no config to load |
| `writeConfig(home, config)` | Persist config to disk | N/A — no config to write |
| `mergeAnswers(base, source)` | Per-field merge of answers | N/A — no merging needed |
| `resolveAnswers(root, config, opts)` | Build final answers from defaults + config | Replaced by direct `defaultAnswers(root)` |
| `answersFor(root, home)` | Convenience wrapper around resolveAnswers | N/A |
| `projectOverrides(global, final)` | Compute diff vs global | N/A — no global to diff against |
| `collectAnswers(args)` (old) | Read config, merge, prompt | Simplified: just defaults or interactive |

### src/setup/questions.ts — Modified
| Function | Change |
|----------|--------|
| `collectAnswers(args)` | Remove `home` and `project` from args. Remove config read/merge. Return `defaultAnswers(root)` directly (or merge with `--json` import). |

### src/setup/index.ts — Modified
| Function | Change |
|----------|--------|
| `parseSetupArgs(argv)` | Remove `--project` flag handling and `project` field from return type |
| `runSetup(argv, options)` | Remove config read/write. Use `defaultAnswers(root)` directly. Guidance rendering unchanged. |
| `runUninstall(argv, options)` | Remove `answersFor` call. Recompute targets from `defaultAnswers(root)` + host detection. Remove "config left in place" message. |

### src/server.ts — Modified
| Function | Change |
|----------|--------|
| `HELP_TEXT` (SETUP section) | Remove `--project` flag docs, config persistence narrative, per-project overrides mention |

## Classes

No class changes needed. All relevant code is in module-level functions.

## Dependencies

No new dependencies added. No existing dependencies removed. The `@basementuniverse/kanbn` dependency and all Node.js stdlib imports remain unchanged.

## Testing

### Existing tests to keep (unchanged logic):
- Prompt loop tests (`promptLoop`, `promptAnswers`) — these test the interactive question flow, unaffected by config removal
- Host detection tests (`detectHosts`, `clientFor`) — unaffected
- Envelope tests (`planRepoEmit`, `applyRepoEmit`, `writeManagedFile`) — guidance file writing logic unchanged
- Registration tests (`registerClient`, `unregisterClient`) — MCP client registration unaffected
- `renderCanonical` / `renderGlobalSkill` tests — guidance rendering uses `SetupAnswers` which is unchanged

### Existing tests to remove:
- All config file I/O tests (readConfig, writeConfig, configPath)
- All mergeAnswers tests
- All resolveAnswers tests with config input
- All projectOverrides tests
- All `--project` flag tests
- Tests verifying config file existence/non-existence

### New tests to add:
- `runSetup --yes` writes guidance files correctly using defaults (no config intermediation)
- `runSetup` interactive prompts work without any prior config
- `runUninstall` recomputes targets from defaults + host detection (no config lookup)
- Re-running `setup` overwrites guidance files idempotently

## Implementation Order

1. **src/setup/types.ts** — Remove `SetupConfig`, `ProjectOverrides`, simplify `WrittenTarget`
2. **src/setup/questions.ts** — Remove all config I/O functions, remove merge/resolve logic, simplify `collectAnswers`
3. **src/setup/index.ts** — Remove `--project` flag, remove config read/write from `runSetup`, simplify `runUninstall`, update imports
4. **src/server.ts** — Update HELP_TEXT SETUP section narrative
5. **README.md** — Remove config persistence docs, `--project` flag docs, per-project override narrative
6. **tests/setup.test.ts** — Remove config-related tests, update remaining tests for simplified flow
7. **npm test** — Verify all 310 tests pass (expect ~20-30 fewer after removing config tests)
