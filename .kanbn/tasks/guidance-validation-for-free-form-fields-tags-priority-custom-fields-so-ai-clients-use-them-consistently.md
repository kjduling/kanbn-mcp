---
created: 2026-09-18T20:04:39.742Z
updated: 2026-11-28T05:18:32.644Z
tags:
  - spike
  - medium
---

# Guidance/validation for free-form fields (tags, priority, custom fields) so AI clients use them consistently

Observation from dogfooding kanbn-mcp on the April project: fields like `tags`, `priority`, and any configured custom fields are completely free-form — no set values, no schema. Works when the AI remembers ("hmm, what did we decide the priority tag naming was?"), but there is nothing in the tool surface that GUIDES or RESTRICTS the values an agent can write. Relationships and sub-tasks already get semantic descriptions in the tool schema (per AGENTS.md: "a field agents can't discover is a field they'll misuse"); free-form value fields have no equivalent guard rail.

**References:**
- Consult `src/setup/types.ts` for SetupTagVocab, SetupCustomField, TagStyle types
- Consult `src/setup/questions.ts` for the prompt loop that collects tag/priority/custom field values
- Consult AGENTS.md for the canonical guidance body that renders tag conventions to agents
- Review kanbn MCP tool schemas (kanbn_create_task, kanbn_edit_task) for how tags/priority are exposed to clients

**Objective:**
Decide on a strategy for handling free-form value fields (tags, priority, custom fields): guidance-only, validation/enum surfacing, or a combination. Evaluate what kanbn itself does on out-of-schema values, compare implementation options, and document the decision with concrete proposals.

**Deliverables:**
- Decision document: guidance-only, validation-only, or guidance + enum surfacing — with rationale
- If guidance-only: concrete wording for schema descriptions + AGENTS.md examples (tag conventions like typ:/pri: prefixing)
- If validation/enum: design spec for kanbn customField types surfacing as schema enums, priority vocabulary enforcement

**Subtasks:**
- [ ] Audit the tool schema: which free-form value fields (tags, priority, custom fields) currently lack semantic guidance in their descriptions, and is schema description text automatically visible to MCP clients?
- [ ] Survey what kanbn itself does on out-of-schema values (priority 'urgent', malformed tag, bad custom-field type): silently accepted, rejected, or mis-rendered?
- [ ] Propose guidance-only answer: example tag conventions (typ:/pri: prefixing, taxonomy) and where they live (schema description, AGENTS.md, README) — with concrete wording
- [ ] Compare validation/enum options: kanbn customField types surfacing as schema enums, priority vocabulary enforcement, tag normalization — cost/benefit each
- [ ] Decide (guidance and/or validation) with rationale and document the decision on this ticket

**Unit Tests Required:** N/A (spike task — output is a decision document on this ticket)

**Completion Criteria:** Decision documented on this ticket with rationale. Concrete wording provided for guidance-only path, or design spec written if validation/enum surfacing is chosen.

### Status

Ownership moved (2026-09-25): the setup command now surfaces this ticket's decisions as answers with defaults — tag style (prefixed typ:/pri: vs plain), enforce vs guide-only (default guide-only → guidance wording differs), custom fields (name:type[:required]). The canonical guidance body derives the wording. Kanbn-side schema/tag enforcement (actual validation) is NOT implemented — ticket stays open for that tooling piece.

## Sub-tasks

- [ ] Audit the tool schema: which free-form value fields (tags, priority, custom fields) currently lack semantic guidance in their descriptions, and is schema description text automatically visible to MCP clients?
- [ ] Survey what kanbn itself does on out-of-schema values (priority 'urgent', malformed tag, bad custom-field type): silently accepted, rejected, or mis-rendered?
- [ ] Propose guidance-only answer: example tag conventions (typ:/pri: prefixing, taxonomy) and where they live (schema description, AGENTS.md, README) - with a concrete wording diff
- [ ] Compare validation/enum options: kanbn customField types surfacing as schema enums, priority vocabulary enforcement, tag normalization - cost/benefit each
- [ ] Decide (guidance and/or validation) with rationale and document the decision on this ticket; no code changes in this scope unless the decision demands a spike

## Relations

- [related-to author-a-kanbn-skill-md-agent-facing-usage-guidance-tags-sub-tasks-relation-mirroring](author-a-kanbn-skill-md-agent-facing-usage-guidance-tags-sub-tasks-relation-mirroring.md)

## Comments

- author: Kevin J. Duling
  date: 2026-09-25T18:11:02.725Z
  Ownership moved (2026-09-25): the setup command now surfaces this ticket's decisions as answers with defaults - tag style (prefixed typ:/pri: vs plain), enforce vs guide-only (default guide-only -> guidance wording differs), custom fields (name:type[:required]). The canonical guidance body derives the wording. Kanbn-side schema/tag enforcement (actual validation) is NOT implemented - ticket stays open for that tooling piece.
