---
assigned: 'Kevin J. Duling'
progress: 0
created: 2026-11-28T04:12:31.295Z
---

# Make tag searching exact-match with optional wildcard support

Tag matching in kanbn-mcp search is currently too loose. Searching for tag `phase:1` also returns tasks tagged with `phase:15`, `phase:100`, etc. This breaks precision — agents can't reliably filter by a specific phase or area.

The fix requires two changes:
1. **Exact-match default:** Tag filters must match the full tag value, not just substring. `tag:phase:1` should only match tasks with exactly `phase:1`, not `phase:15`.
2. **Wildcard support:** Allow explicit wildcards (e.g., `phase:1*` or `phase:*`) for range queries when users want the old loose behavior.

**References:**
- Consult `src/tools/search.ts` (or equivalent) for the current tag filter implementation
- Consult `kanbn.d.ts` for the Kanbn library's search interface to understand what filter types are supported
- Review existing tests in `tests/` for tag-search related test coverage

**Objective:**
Change tag filter matching from substring-based to exact-match by default, and add wildcard support (`*`) for prefix/suffix/glob patterns. This makes tag filtering precise enough for agents to reliably construct queries.

**Deliverables:**
- Tag filter matcher updated to exact-match by default
- Wildcard syntax supported: `tag:value*` (prefix), `tag:*value` (suffix), `tag:*value*` (contains)
- Backward-compatible: existing queries that relied on substring matching get a warning or must opt into wildcards
- Updated README documenting the new tag search behavior

**Subtasks:**
- [ ] Locate and read the current tag filter implementation in the search tool handler
- [ ] Audit existing tests for tag-search coverage — what passes today that would break?
- [ ] Implement exact-match logic: compare full tag string, case-insensitive
- [ ] Implement wildcard support: `*` as glob character (prefix/suffix/both)
- [ ] Add deprecation warning or migration path for substring-based queries
- [ ] Update README to document exact-match default and wildcard syntax
- [ ] Write unit tests for exact-match, wildcards, and edge cases

**Unit Tests Required (≥90% coverage):**
- **Happy paths:**
  - Exact match: tag `phase:1` returns only tasks with exactly `phase:1`
  - Case insensitive: tag `Phase:1` matches `phase:1`
  - Prefix wildcard: `phase:1*` matches `phase:1`, `phase:10`, `phase:15`
  - Suffix wildcard: `phase:*1` matches `phase:1`, `phase:11`, `phase:21`
  - Full wildcard: `phase:*` matches all phase tags
- **Sad paths:**
  - Malformed wildcard: `phase:1**` handled gracefully (error or treated as literal)
  - Empty tag value after wildcard stripped
  - Special regex characters in tag values escaped (no unintended regex behavior)

**Completion Criteria:** All unit tests pass with ≥90% coverage. Tag searches are exact-match by default; wildcards work for prefix/suffix/glob patterns.

### Notes
- Case-insensitive matching is required (per original ticket)
- The wildcard character should be `*` (glob-style, not regex) to keep it simple for AI agents
- Consider whether this change affects the `kanbn_search` tool's filters parameter or the MCP tool schema

## Sub-tasks

- [ ] Locate and read the current tag filter implementation in the search tool handler
- [ ] Audit existing tests for tag-search coverage — what passes today that would break?
- [ ] Implement exact-match logic: compare full tag string, case-insensitive
- [ ] Implement wildcard support: * as glob character (prefix/suffix/both)
- [ ] Add deprecation warning or migration path for substring-based queries
- [ ] Update README to document exact-match default and wildcard syntax
- [ ] Write unit tests for exact-match, wildcards, and edge cases

## History

- type: created
  date: 2026-11-28T04:12:31.295Z
  column: Todo
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
