---
created: 2026-10-13T20:13:53.778Z
updated: 2026-11-28T05:18:45.146Z
tags:
  - feature
  - high
column: Backlog
---

# Add a per-project board path to $HOME/.kanbn/kanbn-mcp-config.json (replaces KANBN_DEFAULT_PATH)

Give users a SAFE, explicit, per-project way to pin the board directory — replacing the ambient KANBN_DEFAULT_PATH footgun. Add a `boardPath` entry to the GLOBAL config at `$HOME/.kanbn/kanbn-mcp-config.json`, keyed per project.

Board decision (2026-10-13):
- The field lives in the GLOBAL $HOME config, keyed per project — NOT the project's own `.kanbn` file, which would be circular (that file sits inside the board it would be redirecting).
- The field sets the board PATH (the workspace directory), i.e. the replacement for KANBN_DEFAULT_PATH.
- Explicit and scoped: only the named project is affected, so it cannot silently misroute every other project the way the env var did.

Sketch:
```json
{
  "projects": {
    "/path/to/project": { "boardPath": "/path/to/board/root" }
  }
}
```

Resolution order: explicit per-call `path` argument > per-project boardPath > process.cwd(). No env var anywhere.

**References:**
- Consult `src/setup/questions.ts` for configPath(), readConfig(), writeConfig() — the global config I/O
- Consult `src/server.ts` for how the server resolves the board path (getKanbnPath / working directory)
- Consult the KANBN_DEFAULT_PATH removal ticket (`remove-kanbn-default-path...`) for context on why this is needed

**Objective:**
Implement per-project boardPath resolution in the kanbn-mcp server. The config file already exists (from the config-ticket); this ticket adds the `boardPath` key to project entries and wires it into the path resolution logic.

**Deliverables:**
- `boardPath` key supported in `projects[<root>]` entries in kanbn-mcp-config.json
- Path resolution: per-call path > per-project boardPath > process.cwd()
- Behavior when configured boardPath doesn't exist: hard error or warn + fall back (decision needed)
- Updated HELP_TEXT and README documenting the new field and resolution order

**Subtasks:**
- [ ] Define how the server matches its working directory to a project entry (exact path, nearest ancestor, macOS case normalization)
- [ ] Wire per-project boardPath into getKanbnPath with full resolution order (per-call > config > cwd)
- [ ] Decide behavior when configured boardPath doesn't exist: hard error vs warn + fall back
- [ ] Update HELP_TEXT + README with the per-project board-path field and new resolution order
- [ ] Write unit tests for project matching and the full resolution order

**Unit Tests Required:**
- **Happy paths:**
  - With a matching per-project boardPath, the server resolves to it
  - With no matching entry, the server resolves to process.cwd()
  - An explicit per-call path still wins over the config entry
- **Sad paths:**
  - Configured boardPath points to non-existent directory → handled per decision (error or warn)
  - Multiple project entries could match → resolved by longest-path-wins or exact match

**Completion Criteria:** All unit tests pass. Board resolution follows the new order: per-call path > per-project boardPath > process.cwd(). README updated.

### Dependency Note

The config ticket shipped with a revision — there is no project-level config file; everything lives in `$HOME/.kanbn/kanbn-mcp-config.json`, and per-project overrides now sit INSIDE that file under a `projects` map keyed by absolute project root. This ticket is purely additive: add the `boardPath` key to existing projects[<root>] entries (kept OUT of the answers merge since mergeAnswers only touches known SetupAnswers fields).

## Sub-tasks

- [ ] Define the schema shape: a per-project section keyed by project (e.g. projects["<root>"].boardPath); decide the key (absolute project root vs a slug/name)
- [ ] Define how the server matches its working directory to a project entry (exact path, nearest ancestor, macOS case/normalisation)
- [ ] Resolution order: per-call path > per-project boardPath > process.cwd(); wire it into getKanbnPath
- [ ] Decide behaviour when a configured boardPath does not exist or is not a board: hard error vs warn + fall back to cwd
- [ ] Keep this path field OUT of the board-convention answer merge (columns/tags) - it is a location, not a board setting
- [ ] Update HELP_TEXT + README with the per-project board-path field and the new resolution order; drop any remaining 'pin a board' env narrative
- [ ] verify that with a matching per-project boardPath the server resolves to it
- [ ] verify that with no matching entry the server resolves to process.cwd()
- [ ] verify that an explicit per-call path still wins over the config entry
- [ ] add tests for project matching + the full resolution order (path > config > cwd)

## Relations

- [depends-on move-board-config-to-home-kanbn-kanbn-mcp-config-json-with-per-field-project-override](move-board-config-to-home-kanbn-kanbn-mcp-config-json-with-per-field-project-override.md)
- [related-to remove-kanbn-default-path-resolve-the-board-from-the-project-directory-only](remove-kanbn-default-path-resolve-the-board-from-the-project-directory-only.md)

## Comments

- author: Kevin J. Duling
  date: 2026-10-18T12:05:00.000Z
  Dependency LANDED (2026-10-18): the config ticket shipped, with a revision - there is no project-level config file; everything lives in $HOME/.kanbn/kanbn-mcp-config.json, and per-project overrides now sit INSIDE that file under a `projects` map keyed by absolute project root, exactly the shape this ticket sketched for boardPath. So this ticket is now purely additive: add the `boardPath` key to the existing projects[<root>] entries (and keep it OUT of the answers merge - the merge currently only touches the known SetupAnswers fields, so a sibling `boardPath` key is already ignored by mergeAnswers/resolveAnswers). The resolution-order wiring (per-call path > per-project boardPath > process.cwd()) still needs its own implementation + tests here.

## History

- type: archived
  date: 2026-11-28T18:16:15.637Z
  fromColumn: Backlog
  author: Kevin J. Duling
