---
created: 2026-09-18T20:13:42.238Z
updated: 2026-11-28T05:18:12.996Z
tags:
  - spike
  - medium
---

# Directed relation hygiene - depends-on/blocks edges should mirror on both tasks (guidance and/or audit/mirroring)

Observed while dogfooding on the April project: directed relations (depends-on / blocks) are written in ONE direction only. When an agent files "A depends-on B" it almost never also writes the mirror edge "B blocks A" on the blocker's task — leaving the blocking task with an empty or misleading relation list. On April, four tickets depended-on the coupling spike while the coupling spike itself declared zero relations until it was audited and the reverse edges were hand-added.

The gap is behavioural, not just cosmetic:
- Anyone (human or AI) reading the blocker task sees nothing about what it unblocks; the dependency graph is only half-authored.
- Board tooling that renders relations per-task (kanbn's task view, the MCP get_task surface) shows asymmetric graphs.
- A single convention — "directed relation pairs are bidirectional: every depends-on edge implies a blocks edge on the target" — read and enforced by whichever agent files the edge, fixes the asymmetry with one rule.

**References:**
- Consult `src/setup/questions.ts` for the existing mirrorRelations setup question (default: on)
- Consult AGENTS.md for the canonical guidance body that instructs both-direction edges
- Review kanbn MCP tool descriptions (kanbn_add_relation / kanbn_create_task / kanbn_set_relations) for current relation direction guidance

**Objective:**
Decide on a strategy for handling directed relation mirroring (depends-on ↔ blocks, duplicate-of ↔ duplicated-by): guidance-only, audit/report tool, or automatic bidirectional mirroring. Evaluate what kanbn upstream already offers, compare implementation options, and document the decision with rationale.

**Deliverables:**
- Decision document on this ticket: guidance-only, audit tool, or auto-mirroring — with rationale
- If guidance-only: concrete wording diff for the canonical guidance body
- If audit tool: design spec for a read-only detect-and-report tool (like contributor_warnings)
- If auto-mirroring: implementation plan with idempotency guarantee

**Subtasks:**
- [ ] Check what kanbn upstream already does for directed relations: does it document, validate, or render relations per-task asymmetrically?
- [ ] Audit the MCP tool descriptions — what do they currently tell agents about direction and mirroring? Draft guidance wording + worked example (A depends-on B → also write B blocks A)
- [ ] Compare validation options: (a) read-only audit/report tool for asymmetric directed pairs, (b) automatic reverse-edge mirroring on add_relation with opt-out + idempotency, (c) validation warning on asymmetric writes, (d) guidance-only
- [ ] Caution check: mirroring must apply ONLY to directed types (depends-on/blocks), never symmetric related-to; ensure no duplicates on re-write
- [ ] Decide with rationale and document on this ticket; no code changes in this scope unless the decision demands it

**Unit Tests Required:** N/A (spike task — output is a decision document on this ticket)

**Completion Criteria:** Decision documented on this ticket with rationale. Implementation plan written if the decision requires code changes.

### Status

Guidance half-delivered (2026-09-25): setup asks mirrorRelations (default on) and the canonical body instructs both-direction edges. No audit/mirror MCP tool implemented — ticket stays open for that piece.

## Sub-tasks

- [ ] Check what kanbn upstream already does for directed relations: does it document/documentation or validate that depends-on implies a reverse blocks edge, or render relations per-task asymmetrically?
- [ ] Audit the MCP tool descriptions (add_relation / create_task / set_relations) - what do they currently tell agents about direction and mirroring? Draft the guidance wording + a worked example (A depends-on B => also write B blocks A)
- [ ] Compare validation options: (a) read-only audit/report tool for asymmetric directed pairs (like contributor_warnings), (b) automatic reverse-edge mirroring on add_relation with opt-out + idempotency, (c) validation warning on asymmetric writes, (d) guidance-only
- [ ] Caution check: mirroring must apply ONLY to directed types (depends-on/blocks), never symmetric related-to; ensure no duplicates on re-write
- [ ] Decide with rationale and document on this ticket; no code changes in this scope unless the decision demands it

## Relations

- [related-to guidance-validation-for-free-form-fields-tags-priority-custom-fields-so-ai-clients-use-them-consistently](guidance-validation-for-free-form-fields-tags-priority-custom-fields-so-ai-clients-use-them-consistently.md)
- [related-to author-a-kanbn-skill-md-agent-facing-usage-guidance-tags-sub-tasks-relation-mirroring](author-a-kanbn-skill-md-agent-facing-usage-guidance-tags-sub-tasks-relation-mirroring.md)

## Comments

- author: Kevin J. Duling
  date: 2026-09-25T18:11:02.758Z
  Guidance half delivered (2026-09-25): setup asks mirrorRelations (default on) and the canonical body instructs both-direction edges (depends-on <-> blocks, duplicate-of <-> duplicated-by, related-to once), plus the read-before-write note for kanbn_edit_task/kanbn_set_relations which replace the relations array wholesale. No audit/mirror MCP tool implemented - ticket stays open for that piece.
