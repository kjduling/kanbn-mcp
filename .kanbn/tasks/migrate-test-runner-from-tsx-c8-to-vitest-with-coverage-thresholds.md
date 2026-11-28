---
created: 2026-11-28T07:11:21.750Z
updated: 2026-11-28T16:23:04.339Z
progress: 1
started: 2026-11-28T07:11:30.791Z
completed: 2026-11-28T07:27:24.896Z
---

# Migrate test runner from tsx+c8 to vitest with coverage thresholds

## Goal

Replace the current `tsx --test` + `c8` test harness with `vitest` + `@vitest/coverage-v8`, matching the coverage thresholds used in the ADnD/CharGen project.

## CharGen Coverage Thresholds (target)

- **Lines:** 90%
- **Branches:** 85%
- **Functions:** 90%
- **Statements:** 90%

## Tasks

- [ ] Add `vitest` and `@vitest/coverage-v8` to devDependencies
- [ ] Create `vitest.config.ts` with coverage thresholds matching CharGen
- [ ] Update `package.json` scripts:
  - `test` → `vitest`
  - `test:run` → `vitest run`
  - `test:coverage` → `vitest run --coverage`
- [ ] Verify all existing tests pass under vitest
- [ ] Verify coverage report generates correctly with thresholds
- [ ] Remove `tsx` and `c8` from devDependencies (if no longer needed)

## Notes

- Vitest runs standalone without Vite — uses esbuild for transpilation.
- Project uses TypeScript with `module: NodeNext`, `target: ES2022`.
- Current tests are in `tests/*.test.ts`.

## Sub-tasks

- [x] Add vitest and @vitest/coverage-v8 to devDependencies
- [x] Create vitest.config.ts with CharGen coverage thresholds
- [x] Update package.json scripts for vitest
- [x] Verify all existing tests pass under vitest
- [x] Verify coverage report generates correctly with thresholds
- [x] Remove tsx and c8 from devDependencies if unused

## Relations

- [relates-to test-harness-breaks-under-kanbn-2-6-0-dynamic-import-no-longer-exposes-the-kanbn-class](test-harness-breaks-under-kanbn-2-6-0-dynamic-import-no-longer-exposes-the-kanbn-class.md)

## History

- type: created
  date: 2026-11-28T07:11:21.750Z
  column: Backlog
  fromProgress: 0
  toProgress: 0
  author: Kevin J. Duling
- type: moved
  date: 2026-11-28T07:11:30.791Z
  fromColumn: Backlog
  toColumn: In Progress
  author: Kevin J. Duling
- type: moved
  date: 2026-11-28T07:27:24.896Z
  fromColumn: In Progress
  toColumn: Done
  author: Kevin J. Duling
- type: progress
  date: 2026-11-28T16:23:04.334Z
  fromProgress: 0
  toProgress: 1
  author: Kevin J. Duling
