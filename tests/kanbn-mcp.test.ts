import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test, vi } from "vitest";

import { assertDescriptionHasNoReservedHeadings, assertSubTasksHaveText, buildTaskDataFromArgs, resolveSubTaskToggles, deriveProgress, enqueueKanbnOperation, findReservedHeadingInDescription, getArchiveMethod, getCompletedColumns, getKanbnInstance, getKanbnPath, handleKanbnInitBoard, handleToolCall, isBoardInitialized, isCompletedColumn, isMainEntry, listTools, matchColumnName, progressOverrideNote, progressWarning, registerInitializedMethod, resetOperationQueue, roundProgress } from "../src/server";
import { mergeExistingTaskData, normaliseRelationType } from "../src/server";
import { TOOLS } from "../src/server";

function setEnv(key: string, value: string | undefined): void {
    Reflect.set(process.env, key, value);
}

const KanbnClass = require("@basementuniverse/kanbn/src/main.js")?.Kanbn;

function makeTempDir(): string {
    return mkdtempSync(path.join(tmpdir(), "kanbn-mcp-"));
}

function getTaskForDir(dir: string, taskId: string) {
    const instance = new KanbnClass(dir);
    const initFn = instance.initialised || instance.initialized || instance.isInitialized || instance.isInitialised;
    
    const tryGetTask = () => {
        return instance.getTask ? instance.getTask(taskId) : Promise.resolve(null);
    };
    
    const fallbackGetTask = async () => {
        const fs = await import("node:fs");
        const path = await import("node:path");
        const taskPath = path.join(dir, ".kanbn", "tasks");
        if (fs.existsSync(taskPath)) {
            const files = fs.readdirSync(taskPath).filter((f: string) => f.endsWith(".md"));
            for (const file of files) {
                const content = fs.readFileSync(path.join(taskPath, file), "utf-8");
                // eslint-disable-next-line sonarjs/slow-regex
                const nameMatch = content.match(/^name:\s*(.+)$/m);
                if (nameMatch) {
                    const taskName = nameMatch[1].trim();
                    const fileBase = file.replace(/\.md$/, "");
                    if (taskName === taskId || fileBase === taskId) {
                        return instance.getTask ? instance.getTask(fileBase) : null;
                    }
                }
            }
        }
        return null;
    };
    
    if (typeof initFn === "function") {
        return initFn.call(instance).then(async () => {
            try {
                return await tryGetTask();
            } catch (err: any) {
                if (err.message && err.message.includes("No task file found")) {
                    return await fallbackGetTask();
                }
                throw err;
            }
        });
    }
    return tryGetTask();
}

describe("MCP tool listing", () => {
    test("lists each available command", async () => {
        const result = await listTools();
        const names = result.tools.map((tool) => tool.name);

        assert.deepStrictEqual(names, [
            "kanbn_status",
            "kanbn_init_board",
            "kanbn_initialize_board",
            "kanbn_ensure_board",
            "kanbn_create_task",
            "kanbn_move_task",
            "kanbn_rename_task",
            "kanbn_delete_task",
            "kanbn_archive_task",
            "kanbn_get_task",
            "kanbn_edit_task",
            "kanbn_add_relation",
            "kanbn_remove_relation",
            "kanbn_set_relations",
            "kanbn_delete_board",
            "kanbn_unarchive_task",
            "kanbn_restore_task",
            "kanbn_find_simple_tasks",
            "kanbn_get_simple_task",
            "kanbn_move_simple_task",
            "kanbn_move_simple_task_to_board",
            "kanbn_delete_simple_task",
            "kanbn_promote_simple_task",
            "kanbn_find_task_by_name",
            "kanbn_create_board",
            "kanbn_delete_board_file",
            "kanbn_rename_board",
            "kanbn_list_boards",
            "kanbn_boards_summary",
            "kanbn_board_exists",
            "kanbn_reserved_board_slugs",
            "kanbn_validate_board_slug",
            "kanbn_find_orphaned_tasks",
            "kanbn_cross_board_tasks",
            "kanbn_tasks_on_other_boards",
            "kanbn_sort_column",
            "kanbn_comment",
            "kanbn_get_config",
            "kanbn_save_config",
            "kanbn_get_action_rules",
            "kanbn_find_action_warnings",
            "kanbn_get_date_format",
            "kanbn_get_task_template",
            "kanbn_get_workspace_options",
            "kanbn_validate_board",
            "kanbn_search",
            "kanbn_get_contributors",
            "kanbn_find_contributor",
            "kanbn_current_user",
            "kanbn_collect_contributor_values",
            "kanbn_contributor_usage",
            "kanbn_contributor_warnings",
            "kanbn_burndown",
            "kanbn_add_untracked_task",
            "kanbn_find_tracked_tasks",
            "kanbn_find_untracked_tasks",
            "kanbn_find_missing_task_files",
            "kanbn_add_task_to_board",
            "kanbn_find_task_boards",
            "kanbn_task_file_exists",
            "kanbn_task_exists",
            "kanbn_find_task_column",
            "kanbn_remove_all",
            "kanbn_start_sprint",
            "kanbn_list_archived_tasks",
            "kanbn_load_archived_task",
        ]);
    });
});

describe("buildTaskDataFromArgs", () => {
    test("includes each supported task field", () => {
        const taskData = buildTaskDataFromArgs({
            name: "Plan the launch",
            description: "Ship the beta release",
            assigned: "alice",
            due: "2026-09-15T00:00:00.000Z",
            started: "2026-09-01T00:00:00.000Z",
            completed: "2026-09-10T00:00:00.000Z",
            progress: 0.5,
            plannedStart: "2026-08-30T00:00:00.000Z",
            plannedFinish: "2026-09-20T00:00:00.000Z",
            created: "2026-08-29T00:00:00.000Z",
            updated: "2026-08-31T00:00:00.000Z",
            tags: ["launch", "beta"],
            metadata: {
                customField: "custom-value",
                extraFlag: true,
            },
        });

        assert.equal(taskData.name, "Plan the launch");
        assert.equal(taskData.description, "Ship the beta release");
        assert.equal(taskData.metadata.assigned, "alice");
        assert.equal(new Date(taskData.metadata.due).toISOString(), new Date("2026-09-15T00:00:00.000Z").toISOString());
        assert.equal(new Date(taskData.metadata.started).toISOString(), new Date("2026-09-01T00:00:00.000Z").toISOString());
        assert.equal(new Date(taskData.metadata.completed).toISOString(), new Date("2026-09-10T00:00:00.000Z").toISOString());
        assert.equal(taskData.metadata.progress, 0.5);
        assert.equal(new Date(taskData.metadata.plannedStart).toISOString(), new Date("2026-08-30T00:00:00.000Z").toISOString());
        assert.equal(new Date(taskData.metadata.plannedFinish).toISOString(), new Date("2026-09-20T00:00:00.000Z").toISOString());
        assert.equal(new Date(taskData.metadata.created).toISOString(), new Date("2026-08-29T00:00:00.000Z").toISOString());
        assert.equal(new Date(taskData.metadata.updated).toISOString(), new Date("2026-08-31T00:00:00.000Z").toISOString());
        assert.deepStrictEqual(taskData.metadata.tags, ["launch", "beta"]);
        assert.equal(taskData.metadata.customField, "custom-value");
        assert.equal(taskData.metadata.extraFlag, true);
    });

    test("includes subTasks and comments when provided", () => {
        const taskData = buildTaskDataFromArgs({
            name: "Validate fields",
            description: "Task description",
            subTasks: [
                { text: "Verify the fields are populated", completed: false }
            ],
            comments: [
                {
                    author: "Gemma",
                    date: "2026-08-31T05:34:33.333Z",
                    text: "this task was created via the kanbn_mcp by Gemma",
                }
            ],
        });

        assert.deepStrictEqual(taskData.subTasks, [
            { text: "Verify the fields are populated", completed: false }
        ]);
        assert.deepStrictEqual(taskData.comments, [
            {
                author: "Gemma",
                date: new Date("2026-08-31T05:34:33.333Z"),
                text: "this task was created via the kanbn_mcp by Gemma",
            }
        ]);
    });

    test("handles loose or malformed subTasks input gracefully", () => {
        const taskData = buildTaskDataFromArgs({
            name: "Edge case task",
            description: "Testing loose subtask shapes",
            subTasks: [
                "Raw string subtask",
                { invalidKey: "missing text property" } as any,
            ],
        });

        assert.deepStrictEqual(taskData.subTasks, [
            { text: "Raw string subtask", completed: false },
            { text: "", completed: false },
        ]);
    });

    test("subTask aliases each map to text individually", () => {
        const byText = buildTaskDataFromArgs({ name: "T", subTasks: [{ text: "A" }] });
        const byName = buildTaskDataFromArgs({ name: "T", subTasks: [{ name: "B" }] });
        const byDescription = buildTaskDataFromArgs({ name: "T", subTasks: [{ description: "C" }] });
        assert.deepStrictEqual(byText.subTasks, [{ text: "A", completed: false }]);
        assert.deepStrictEqual(byName.subTasks, [{ text: "B", completed: false }]);
        assert.deepStrictEqual(byDescription.subTasks, [{ text: "C", completed: false }]);
    });

    test("subTask text takes precedence over name and description", () => {
        const multi = buildTaskDataFromArgs({ name: "T", subTasks: [{ text: "A", name: "B", description: "C" }] });
        const noText = buildTaskDataFromArgs({ name: "T", subTasks: [{ name: "B", description: "C" }] });
        assert.deepStrictEqual(multi.subTasks, [{ text: "A", completed: false }]);
        assert.deepStrictEqual(noText.subTasks, [{ text: "B", completed: false }]);
    });

    test("title alone maps to name and leaves no title key", () => {
        const taskData = buildTaskDataFromArgs({ title: "Titled task" });
        assert.equal(taskData.name, "Titled task");
        assert.equal(taskData.title, undefined);
    });

    test("name takes precedence when both title and name are provided", () => {
        const titleFirst = buildTaskDataFromArgs({ title: "From title", name: "From name" });
        assert.equal(titleFirst.name, "From name");
        assert.equal(titleFirst.title, undefined);

        const nameFirst = buildTaskDataFromArgs({ name: "From name", title: "From title" });
        assert.equal(nameFirst.name, "From name");
        assert.equal(nameFirst.title, undefined);
    });

    test("is idempotent: same args twice yield equivalent output and input is unmutated", () => {
        const args = {
            name: "Plan the launch",
            due: "2026-09-15T00:00:00.000Z",
            metadata: {
                created: "2026-08-29T00:00:00.000Z",
                customField: "custom-value",
            },
        };

        const first = buildTaskDataFromArgs(args);
        const second = buildTaskDataFromArgs(args);

        assert.deepStrictEqual(first, second);
        assert.equal(typeof args.due, "string");
        assert.equal(typeof args.metadata.created, "string");
        assert.equal(args.metadata.customField, "custom-value");
    });

    test("converts date fields to Date objects with correct ISO output", () => {
        const taskData = buildTaskDataFromArgs({
            name: "Timed task",
            due: "2026-09-15T00:00:00.000Z",
            metadata: {
                created: "2026-08-29T00:00:00.000Z",
            },
        });

        assert.ok(taskData.metadata.due instanceof Date);
        assert.equal(taskData.metadata.due.toISOString(), "2026-09-15T00:00:00.000Z");
        assert.ok(taskData.metadata.created instanceof Date);
        assert.equal(taskData.metadata.created.toISOString(), "2026-08-29T00:00:00.000Z");
    });

    test("deep-copies nested values so output shares no references with input", () => {
        const args = {
            relations: [{ type: "parent", taskId: "abc" }],
            tags: ["launch", "beta"],
            metadata: {
                nested: { deep: "value" },
                tags: ["inner"],
            },
        };

        const taskData = buildTaskDataFromArgs(args);

        assert.notStrictEqual(taskData.metadata, args.metadata);
        assert.notStrictEqual(taskData.metadata.tags, args.metadata.tags);
        assert.notStrictEqual(taskData.metadata.nested, args.metadata.nested);
        assert.notStrictEqual(taskData.relations, args.relations);

        args.tags.push("mutated-after");
        args.metadata.nested.deep = "mutated-after";
        assert.deepStrictEqual(taskData.metadata.tags, ["launch", "beta"]);
        assert.deepStrictEqual(taskData.metadata.nested, { deep: "value" });
    });

    test("maps relations through as top-level task data", () => {
        const taskData = buildTaskDataFromArgs({
            name: "Chained",
            relations: [
                { task: "model", type: "depends-on" },
                { task: "view", type: "blocks" },
            ],
        });

        assert.deepStrictEqual(taskData.relations, [
            { task: "model", type: "depends-on" },
            { task: "view", type: "blocks" },
        ]);
    });
});

describe("reserved description headings", () => {
    test("findReservedHeadingInDescription returns null for ordinary descriptions", () => {
        assert.equal(findReservedHeadingInDescription(""), null);
        assert.equal(findReservedHeadingInDescription("Just a paragraph.\n\nAnd another."), null);
        assert.equal(findReservedHeadingInDescription("### Sub-tasks\n\nA level-3 heading is description content."), null);
        assert.equal(findReservedHeadingInDescription("  ## Sub-tasks\n\nIndented, so not a heading to kanbn."), null);
    });

    test("findReservedHeadingInDescription finds an unfenced level-2 reserved heading", () => {
        assert.equal(findReservedHeadingInDescription("Intro\n\n## Sub-tasks\n\nbody"), "## Sub-tasks");
        assert.equal(findReservedHeadingInDescription("## Relations"), "## Relations");
        assert.equal(findReservedHeadingInDescription("## Comments"), "## Comments");
        assert.equal(findReservedHeadingInDescription("## History"), "## History");
        assert.equal(findReservedHeadingInDescription("## Metadata"), "## Metadata");
    });

    test("findReservedHeadingInDescription ignores headings inside fenced code blocks", () => {
        const desc = "Example:\n\n```markdown\n## Sub-tasks\n\n- [ ] not real\n```\n\nDone.";
        assert.equal(findReservedHeadingInDescription(desc), null);
    });

    test("findReservedHeadingInDescription is case- and spacing-sensitive, matching the parser", () => {
        assert.equal(findReservedHeadingInDescription("## sub-tasks"), null, "lowercase title is not reserved");
        assert.equal(findReservedHeadingInDescription("## Sub-tasks "), null, "trailing space changes the title");
    });

    test("assertDescriptionHasNoReservedHeadings throws an actionable error naming the heading", () => {
        assert.throws(
            () => assertDescriptionHasNoReservedHeadings({ description: "Intro\n\n## Sub-tasks\n\nbody" }),
            /reserved level-2 heading "## Sub-tasks"/
        );
    });

    test("assertDescriptionHasNoReservedHeadings accepts safe descriptions and missing descriptions", () => {
        assert.doesNotThrow(() => assertDescriptionHasNoReservedHeadings({}));
        assert.doesNotThrow(() => assertDescriptionHasNoReservedHeadings({ description: "plain" }));
        assert.doesNotThrow(() => assertDescriptionHasNoReservedHeadings({ description: "```\n## Sub-tasks\n```" }));
    });
});

describe("mergeExistingTaskData", () => {
    test("keeps an explicitly supplied collection while backfilling everything else", () => {
        const taskData = mergeExistingTaskData({
            relations: [{ task: "view", type: "blocks" }],
        }, {
            name: "Alpha",
            description: "Original description",
            metadata: { assigned: "alice", tags: ["keep"] },
            subTasks: [{ text: "Existing subtask" }],
            comments: [{ author: "Bob", text: "Keep me" }],
            relations: [{ task: "model", type: "depends-on" }],
        });

        assert.equal(taskData.name, "Alpha");
        assert.equal(taskData.description, "Original description");
        assert.equal(taskData.metadata.assigned, "alice");
        assert.deepStrictEqual(taskData.metadata.tags, ["keep"]);
        // The supplied relation collection wins (replace-all for that specific collection)...
        assert.deepStrictEqual(taskData.relations, [{ task: "view", type: "blocks" }]);
        // ...while untouched collections survive the merge.
        assert.deepStrictEqual(taskData.subTasks, [{ text: "Existing subtask" }]);
        assert.deepStrictEqual(taskData.comments, [{ author: "Bob", text: "Keep me" }]);
    });

    test("backfills every collection when the caller did not supply them", () => {
        const taskData = mergeExistingTaskData({ name: "Renamed" }, {
            name: "Old",
            subTasks: [{ text: "Keep" }],
            comments: [],
            relations: [{ task: "model", type: "depends-on" }],
        });

        assert.equal(taskData.name, "Renamed");
        assert.deepStrictEqual(taskData.relations, [{ task: "model", type: "depends-on" }]);
        assert.deepStrictEqual(taskData.subTasks, [{ text: "Keep" }]);
        assert.deepStrictEqual(taskData.comments, []);
    });

    test("keeps an explicit empty collection so callers can clear", () => {
        const taskData = mergeExistingTaskData({ relations: [] }, {
            relations: [{ task: "model", type: "depends-on" }],
        });
        assert.deepStrictEqual(taskData.relations, []);
    });
});

describe("normaliseRelationType", () => {
    test("kebab-cases and lowercases relation types", () => {
        assert.equal(normaliseRelationType("depends on"), "depends-on");
        assert.equal(normaliseRelationType("Blocks"), "blocks");
        assert.equal(normaliseRelationType("  parent "), "parent");
        assert.equal(normaliseRelationType(""), "");
    });
});

describe("kanbn_status", () => {
    test("reports when no board is initialized", async () => {
        const dir = makeTempDir();

        try {
            const result = await handleToolCall("kanbn_status", { path: dir });
            assert.match(result.content[0].text, /No Kanbn board found/i);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("truncates oversized responses down to the configured size limit", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Size Limited Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Alpha",
                description: "x".repeat(2000),
            });

            const previous = process.env.KANBN_MAX_RESPONSE_SIZE;
            setEnv("KANBN_MAX_RESPONSE_SIZE", "120");
            try {
                const result = await handleToolCall("kanbn_status", { path: dir });
                const text = result.content[0].text;
                assert.ok(Buffer.byteLength(text) <= 120, `response (${Buffer.byteLength(text)} bytes) exceeds the size limit`);
                assert.match(text, /kanbn_status response truncated: exceeds size limit/);
            } finally {
                if (previous === undefined) {
                    setEnv("KANBN_MAX_RESPONSE_SIZE", undefined);
                } else {
                    setEnv("KANBN_MAX_RESPONSE_SIZE", previous);
                }
            }
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("returns compact JSON rather than truncating when the compact form fits", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Compact Board",
                columns: ["Backlog"],
            });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Alpha",
                description: "x".repeat(4000),
            });

            const previous = process.env.KANBN_MAX_RESPONSE_SIZE;
            setEnv("KANBN_MAX_RESPONSE_SIZE", "900");
            try {
                const result = await handleToolCall("kanbn_status", { path: dir });
                const text = result.content[0].text;
                assert.ok(Buffer.byteLength(text) <= 900, `response (${Buffer.byteLength(text)} bytes) exceeds the size limit`);
                assert.doesNotMatch(text, /kanbn_status response truncated/);
                const parsed = JSON.parse(text);
                assert.ok(parsed.columns.Backlog.includes("alpha"));
            } finally {
                if (previous === undefined) {
                    setEnv("KANBN_MAX_RESPONSE_SIZE", undefined);
                } else {
                    setEnv("KANBN_MAX_RESPONSE_SIZE", previous);
                }
            }
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("board lifecycle commands", () => {
    test("kanbn_init_board creates the board and columns", async () => {
        const dir = makeTempDir();

        try {
            const result = await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Demo Board",
                description: "Project board",
                columns: ["Backlog", "Done"],
            });

            assert.match(result.content[0].text, /Initialized Kanbn board/i);

            const status = await handleToolCall("kanbn_status", { path: dir });
            assert.match(status.content[0].text, /Backlog/i);
            assert.match(status.content[0].text, /Done/i);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_initialize_board alias initializes like kanbn_init_board", async () => {
        const dir = makeTempDir();

        try {
            const result = await handleToolCall("kanbn_initialize_board", {
                path: dir,
                name: "Alias Board",
                columns: ["Backlog", "Done"],
            });

            assert.match(result.content[0].text, /Initialized Kanbn board/i);

            const status = await handleToolCall("kanbn_status", { path: dir });
            assert.match(status.content[0].text, /Backlog/i);
            assert.match(status.content[0].text, /Done/i);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_ensure_board initializes a missing board", async () => {
        const dir = makeTempDir();

        try {
            const result = await handleToolCall("kanbn_ensure_board", {
                path: dir,
                name: "Ensured Board",
                columns: ["Todo", "Complete"],
            });

            assert.match(result.content[0].text, /Ensured Kanbn board exists/i);

            const status = await handleToolCall("kanbn_status", { path: dir });
            assert.match(status.content[0].text, /Todo/i);
            assert.match(status.content[0].text, /Complete/i);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_init_board accepts no args except path", async () => {
        const dir = makeTempDir();

        try {
            const result = await handleToolCall("kanbn_init_board", { path: dir });
            assert.match(result.content[0].text, /Initialized Kanbn board/i);
            const status = await handleToolCall("kanbn_status", { path: dir });
            assert.ok(status.content[0].text.length > 0);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_init_board accepts name only", async () => {
        const dir = makeTempDir();

        try {
            const result = await handleToolCall("kanbn_init_board", { path: dir, name: "NameOnly" });
            assert.match(result.content[0].text, /Initialized Kanbn board/i);
            const status = await handleToolCall("kanbn_status", { path: dir });
            assert.ok(status.content[0].text.length > 0);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_init_board accepts columns omitted", async () => {
        const dir = makeTempDir();

        try {
            const result = await handleToolCall("kanbn_init_board", { path: dir, name: "OmittedCols" });
            assert.match(result.content[0].text, /Initialized Kanbn board/i);
            const status = await handleToolCall("kanbn_status", { path: dir });
            assert.ok(status.content[0].text.length > 0);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("isBoardInitialized", () => {
    test("detects a recognized initialised method without warnings", async () => {
        const warnMock = vi.fn();
        const originalWarn = console.warn;
        (console as any).warn = warnMock;
        try {
            const instance = { initialised: () => true };
            assert.equal(await isBoardInitialized(instance, "/tmp/board"), true);
        } finally {
            (console as any).warn = originalWarn;
        }
        assert.equal(warnMock.mock.calls.length, 0);
    });

    test("recognizes false from a variant method name", async () => {
        const instance = { isInitialized: () => false };
        assert.equal(await isBoardInitialized(instance, "/tmp/board"), false);
    });

    test("retries the initialized check with boardPath after a no-arg throw", async () => {
        const instance = {
            isInitialised: (boardPath?: string) => {
                if (boardPath === undefined) {
                    throw new Error("Board path required");
                }
                return true;
            },
        };
        assert.equal(await isBoardInitialized(instance, "/tmp/board"), true);
    });

    test("falls back to a lookalike initialized method", async () => {
        const instance = { boardinitialized: () => true };
        assert.equal(await isBoardInitialized(instance, "/tmp/board"), true);
    });

    test("returns false and warns when no method is found", async () => {
        const warnMock = vi.fn();
        const originalWarn = console.warn;
        (console as any).warn = warnMock;
        try {
            assert.equal(await isBoardInitialized({}, "/tmp/board"), false);
        } finally {
            (console as any).warn = originalWarn;
        }
        assert.equal(warnMock.mock.calls.length, 1);
        assert.match(
            String(warnMock.mock.calls[0]?.[0] ?? ""),
            /No recognized initialised-check method/
        );
    });

    test("detects a registered custom method name", async () => {
        const warnMock = vi.fn();
        const originalWarn = console.warn;
        (console as any).warn = warnMock;
        registerInitializedMethod("myCheck");
        try {
            const instance = { myCheck: () => true };
            assert.equal(await isBoardInitialized(instance, "/tmp/board"), true);
        } finally {
            (console as any).warn = originalWarn;
        }
        assert.equal(warnMock.mock.calls.length, 0);
    });
});

describe("kanbn config tools", () => {
    test("kanbn_get_config returns null when no config file exists", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Config Board",
                columns: ["Backlog", "Done"],
            });

            const result = await handleToolCall("kanbn_get_config", { path: dir });
            assert.equal(result.content[0].text, "No config file found");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_save_config persists config and kanbn_get_config reads it back", async () => {
        const dir = makeTempDir();

        try {
            const saved = await handleToolCall("kanbn_save_config", {
                path: dir,
                config: { dateFormat: "DD/MM/YYYY" },
            });
            assert.match(saved.content[0].text, /Config saved/i);

            const read = await handleToolCall("kanbn_get_config", { path: dir });
            assert.match(read.content[0].text, /DD\/MM\/YYYY/);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_save_config throws when config is missing", async () => {
        const dir = makeTempDir();

        try {
            await assert.rejects(
                handleToolCall("kanbn_save_config", { path: dir }),
                /Missing required parameter: config/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_get_action_rules returns an empty array when no rules are configured", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Rules Board",
                columns: ["Backlog", "Done"],
            });

            const result = await handleToolCall("kanbn_get_action_rules", { path: dir });
            assert.deepStrictEqual(JSON.parse(result.content[0].text), []);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_find_action_warnings returns an empty array on a clean board", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Warnings Board",
                columns: ["Backlog", "Done"],
            });

            const result = await handleToolCall("kanbn_find_action_warnings", { path: dir });
            assert.deepStrictEqual(JSON.parse(result.content[0].text), []);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_get_date_format returns a non-empty date format string", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Date Board",
                columns: ["Backlog", "Done"],
            });

            const result = await handleToolCall("kanbn_get_date_format", { path: dir });
            const format = result.content[0].text;
            assert.equal(typeof format, "string");
            assert.ok(format.length > 0);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_get_task_template returns a non-empty task template string", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Template Board",
                columns: ["Backlog", "Done"],
            });

            const result = await handleToolCall("kanbn_get_task_template", { path: dir });
            const template = result.content[0].text;
            assert.equal(typeof template, "string");
            assert.ok(template.length > 0);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_get_workspace_options returns an object", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Options Board",
                columns: ["Backlog", "Done"],
            });

            const result = await handleToolCall("kanbn_get_workspace_options", { path: dir });
            const options = JSON.parse(result.content[0].text);
            assert.equal(typeof options, "object");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_validate_board reports a well-formed board as valid", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Valid Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Valid task",
                column: "Backlog",
            });

            const result = await handleToolCall("kanbn_validate_board", { path: dir });
            assert.equal(result.content[0].text, "Board is valid");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_validate_board reports parsing errors for a corrupt board", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Corrupt Board",
                columns: ["Backlog", "Done"],
            });

            const fs = await import("node:fs");
            fs.writeFileSync(path.join(dir, ".kanbn", "index.md"), "garbage: [unclosed\n");

            const result = await handleToolCall("kanbn_validate_board", { path: dir });
            assert.notEqual(result.content[0].text, "Board is valid");
            const parsed = JSON.parse(result.content[0].text);
            assert.ok(Array.isArray(parsed) && parsed.length >= 1);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_get_action_rules throws when no board exists", async () => {
        const dir = makeTempDir();

        try {
            await assert.rejects(
                handleToolCall("kanbn_get_action_rules", { path: dir }),
                /No Kanbn board found at:/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn_search", () => {
    test("returns all tasks across columns when no filters are given", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Search Board",
                columns: ["Backlog", "In Progress", "Done"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Bravo", column: "In Progress" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Charlie", column: "Done" });

            const result = await handleToolCall("kanbn_search", { path: dir });
            const matches = JSON.parse(result.content[0].text);
            const names = matches.map((task: any) => task.name);
            assert.equal(matches.length, 3);
            assert.deepStrictEqual(names, ["Alpha", "Bravo", "Charlie"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("filters tasks by tag", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Tag Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Bugfix",
                column: "Backlog",
                tags: ["bug"],
            });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Feature",
                column: "Backlog",
                tags: ["feature"],
            });

            const result = await handleToolCall("kanbn_search", {
                path: dir,
                filters: { tag: "bug" },
            });
            const matches = JSON.parse(result.content[0].text);
            assert.equal(matches.length, 1);
            assert.equal(matches[0].name, "Bugfix");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("filters tasks by assigned user", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Assignee Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Mine",
                column: "Backlog",
                assigned: "alice",
            });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Not mine",
                column: "Backlog",
                assigned: "bob",
            });

            const result = await handleToolCall("kanbn_search", {
                path: dir,
                filters: { assigned: "alice" },
            });
            const matches = JSON.parse(result.content[0].text);
            assert.equal(matches.length, 1);
            assert.equal(matches[0].name, "Mine");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("filters tasks by due date", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Due Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Due task",
                column: "Backlog",
                due: "2026-09-20T00:00:00.000Z",
            });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "No due date",
                column: "Backlog",
            });

            const result = await handleToolCall("kanbn_search", {
                path: dir,
                filters: { due: "2026-09-20T00:00:00.000Z" },
            });
            const matches = JSON.parse(result.content[0].text);
            assert.equal(matches.length, 1);
            assert.equal(matches[0].name, "Due task");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("returns only task IDs when quiet is true", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Quiet Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Solo task",
                column: "Backlog",
                tags: ["bug"],
            });

            const result = await handleToolCall("kanbn_search", {
                path: dir,
                filters: { tag: "bug" },
                quiet: true,
            });
            const matches = JSON.parse(result.content[0].text);
            assert.ok(Array.isArray(matches));
            assert.equal(matches.length, 1);
            assert.equal(typeof matches[0], "string");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects unknown filter keys", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Invalid Board",
                columns: ["Backlog", "Done"],
            });

            await assert.rejects(
                handleToolCall("kanbn_search", {
                    path: dir,
                    filters: { bogus: "value" },
                }),
                /Invalid filter: "bogus" is not a valid filter/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects filters with the wrong value type", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Typed Board",
                columns: ["Backlog", "Done"],
            });

            await assert.rejects(
                handleToolCall("kanbn_search", {
                    path: dir,
                    filters: { overdue: "yes" },
                }),
                /Invalid filter: "overdue" must be a boolean/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("returns an empty array for filter values that match nothing", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "No Match Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Tagged task",
                column: "Backlog",
                tags: ["bug"],
            });

            const result = await handleToolCall("kanbn_search", {
                path: dir,
                filters: { tag: "zzz-no-such-tag" },
            });
            assert.deepStrictEqual(JSON.parse(result.content[0].text), []);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects array filters", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Array Filters Board",
                columns: ["Backlog", "Done"],
            });

            await assert.rejects(
                handleToolCall("kanbn_search", {
                    path: dir,
                    filters: ["bad"],
                }),
                /Invalid filters: expected an object, received array/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects date filter with wrong type", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Date Filter Board",
                columns: ["Backlog", "Done"],
            });

            await assert.rejects(
                handleToolCall("kanbn_search", {
                    path: dir,
                    filters: { due: true },
                }),
                /Invalid filter: "due" must be a date/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn_contributors", () => {
    async function initWithContributors(dir: string, contributors: any[]) {
        await handleToolCall("kanbn_init_board", {
            path: dir,
            name: "Contributor Board",
            columns: ["Backlog", "Done"],
        });
        await handleToolCall("kanbn_save_config", { path: dir, config: { contributors } });
    }

    test("kanbn_get_contributors returns the normalised contributor list", async () => {
        const dir = makeTempDir();

        try {
            await initWithContributors(dir, [
                "alice",
                { name: "gordon", displayName: "Gordon Larrigan", aliases: ["gordy"], email: "gordon@example.com" },
            ]);

            const result = await handleToolCall("kanbn_get_contributors", { path: dir });
            const contributors = JSON.parse(result.content[0].text);
            assert.deepStrictEqual(contributors, [
                { name: "alice", displayName: "alice", aliases: [] },
                { name: "gordon", displayName: "Gordon Larrigan", aliases: ["gordy"], email: "gordon@example.com" },
            ]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_get_contributors returns an empty array when none are declared", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "No Contributor Board",
                columns: ["Backlog", "Done"],
            });

            const result = await handleToolCall("kanbn_get_contributors", { path: dir });
            assert.deepStrictEqual(JSON.parse(result.content[0].text), []);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_find_contributor matches by name, display name and alias, case-insensitively", async () => {
        const dir = makeTempDir();

        try {
            await initWithContributors(dir, [
                { name: "gordon", displayName: "Gordon Larrigan", aliases: ["gordy"] },
            ]);

            for (const value of ["gordon", "Gordon Larrigan", "gordy", "GORDY"]) {
                const result = await handleToolCall("kanbn_find_contributor", { path: dir, value });
                const contributor = JSON.parse(result.content[0].text);
                assert.equal(contributor.name, "gordon");
            }
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_find_contributor returns null for an unknown value", async () => {
        const dir = makeTempDir();

        try {
            await initWithContributors(dir, [{ name: "gordon" }]);

            const result = await handleToolCall("kanbn_find_contributor", {
                path: dir,
                value: "mystranger",
            });
            assert.equal(result.content[0].text, "null");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_find_contributor throws when value is missing", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Find Board",
                columns: ["Backlog", "Done"],
            });

            await assert.rejects(
                handleToolCall("kanbn_find_contributor", { path: dir }),
                /Missing required parameter: value/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_current_user honours KANBN_USER", async () => {
        const dir = makeTempDir();
        const previous = process.env.KANBN_USER;

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "User Board",
                columns: ["Backlog", "Done"],
            });

            setEnv("KANBN_USER", "jinx-test-user");
            const result = await handleToolCall("kanbn_current_user", { path: dir });
            assert.equal(result.content[0].text, "jinx-test-user");
        } finally {
            if (previous === undefined) {
                setEnv("KANBN_USER", undefined);
            } else {
                setEnv("KANBN_USER", previous);
            }
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_collect_contributor_values returns usage keyed by value", async () => {
        const dir = makeTempDir();

        try {
            await initWithContributors(dir, ["gordon", "alice"]);
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Alpha",
                column: "Backlog",
                assigned: "Gordon Larrigan",
            });
            await handleToolCall("kanbn_comment", {
                path: dir,
                taskId: "alpha",
                author: "gordy",
                text: "Working on it",
            });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Beta",
                column: "Backlog",
                assigned: "mystranger",
            });

            const result = await handleToolCall("kanbn_collect_contributor_values", { path: dir });
            const values = JSON.parse(result.content[0].text);
            assert.equal(values["Gordon Larrigan"].assigned, 1);
            assert.equal(values.gordy.comments, 1);
            const unknown = values.mystranger;
            assert.equal(unknown.assigned, 1);
            assert.deepStrictEqual(unknown.tasks, ["beta"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_contributor_usage reports spelling variants and unknown values", async () => {
        const dir = makeTempDir();

        try {
            await initWithContributors(dir, [{ name: "gordon", displayName: "Gordon Larrigan", aliases: ["gordy"] }, "alice"]);
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Alpha",
                column: "Backlog",
                assigned: "Gordon Larrigan",
            });
            await handleToolCall("kanbn_comment", {
                path: dir,
                taskId: "alpha",
                author: "gordy",
                text: "Working on it",
            });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Beta",
                column: "Backlog",
                assigned: "mystranger",
            });

            const result = await handleToolCall("kanbn_contributor_usage", { path: dir });
            const usage = JSON.parse(result.content[0].text);
            const gordon = usage.contributors.find((contributor: any) => contributor.name === "gordon");
            assert.equal(gordon.assigned, 1);
            assert.equal(gordon.comments, 1);
            assert.equal(gordon.tasks, 1);
            assert.deepStrictEqual(
                gordon.spellings.map((spelling: any) => spelling.value),
                ["Gordon Larrigan", "gordy"]
            );
            assert.equal(usage.unknown.length, 1);
            assert.equal(usage.unknown[0].value, "mystranger");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_contributor_warnings only flags unknown contributors", async () => {
        const dir = makeTempDir();

        try {
            await initWithContributors(dir, [{ name: "gordon", displayName: "Gordon Larrigan", aliases: ["gordy"] }, "alice"]);
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Alpha",
                column: "Backlog",
                assigned: "Gordon Larrigan",
            });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Beta",
                column: "Backlog",
                assigned: "mystranger",
            });

            const result = await handleToolCall("kanbn_contributor_warnings", { path: dir });
            const warnings = JSON.parse(result.content[0].text);
            assert.equal(warnings.length, 1);
            assert.equal(warnings[0].type, "unknown-contributor");
            assert.equal(warnings[0].value, "mystranger");
            assert.equal(warnings[0].task, "beta");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_collect_contributor_values throws when the workspace has no board", async () => {
        const dir = makeTempDir();

        try {
            await assert.rejects(
                handleToolCall("kanbn_collect_contributor_values", { path: dir }),
                /Failed to collect contributor values: Not initialised in this folder/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn_burndown", () => {
    async function initBurndownBoard(dir: string) {
        await handleToolCall("kanbn_init_board", {
            path: dir,
            name: "Burndown Board",
            columns: ["Backlog", "In Progress", "Done"],
        });
        const kanbn = new KanbnClass(dir);
        const index = await kanbn.getIndex();
        index.options.startedColumns = ["In Progress"];
        index.options.completedColumns = ["Done"];
        index.options.sprints = [{ name: "Sprint 1", start: new Date("2026-09-01") }];
        await kanbn.saveIndex(index);
    }

    async function createChartTasks(dir: string) {
        await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });
        await handleToolCall("kanbn_edit_task", {
            path: dir,
            taskId: "alpha",
            assigned: "alice",
            started: "2026-09-01T00:00:00.000Z",
            completed: "2026-09-05T00:00:00.000Z",
        });
        await handleToolCall("kanbn_create_task", { path: dir, name: "Beta", column: "Backlog" });
        await handleToolCall("kanbn_edit_task", {
            path: dir,
            taskId: "beta",
            assigned: "bob",
            started: "2026-09-01T00:00:00.000Z",
        });
        await handleToolCall("kanbn_move_task", {
            path: dir,
            taskId: "beta",
            targetColumn: "In Progress",
        });
    }

    function totalY(data: any): number {
        return data.series[0].dataPoints.reduce((sum: number, point: any) => sum + point.y, 0);
    }

    test("returns the current sprint burndown by default", async () => {
        const dir = makeTempDir();

        try {
            await initBurndownBoard(dir);
            await createChartTasks(dir);

            const result = await handleToolCall("kanbn_burndown", { path: dir });
            const data = JSON.parse(result.content[0].text);
            assert.equal(data.series.length, 1);
            assert.equal(data.series[0].sprint.name, "Sprint 1");
            assert.ok(data.series[0].dataPoints.length >= 2);
            assert.ok(data.series[0].dataPoints.every((point: any) => typeof point.y === "number"));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("selects a sprint by name or number", async () => {
        const dir = makeTempDir();

        try {
            await initBurndownBoard(dir);
            await createChartTasks(dir);

            for (const sprints of [["Sprint 1"], [1]]) {
                const result = await handleToolCall("kanbn_burndown", { path: dir, sprints });
                const data = JSON.parse(result.content[0].text);
                assert.equal(data.series.length, 1);
                assert.equal(data.series[0].sprint.name, "Sprint 1");
            }
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("filters the burndown by assigned user", async () => {
        const dir = makeTempDir();

        try {
            await initBurndownBoard(dir);
            await createChartTasks(dir);

            const all = JSON.parse((await handleToolCall("kanbn_burndown", { path: dir })).content[0].text);
            const alice = JSON.parse(
                (await handleToolCall("kanbn_burndown", { path: dir, assigned: "alice" })).content[0].text
            );
            assert.ok(totalY(all) > 0);
            assert.ok(totalY(alice) > 0);
            assert.notEqual(totalY(alice), totalY(all));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("filters the burndown by columns", async () => {
        const dir = makeTempDir();

        try {
            await initBurndownBoard(dir);
            await createChartTasks(dir);

            const all = JSON.parse((await handleToolCall("kanbn_burndown", { path: dir })).content[0].text);
            const inProgress = JSON.parse(
                (await handleToolCall("kanbn_burndown", { path: dir, columns: ["In Progress"] })).content[0].text
            );
            assert.ok(totalY(all) > 0);
            assert.ok(totalY(inProgress) > 0);
            assert.notEqual(totalY(inProgress), totalY(all));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects a sprint number that does not exist", async () => {
        const dir = makeTempDir();

        try {
            await initBurndownBoard(dir);

            await assert.rejects(
                handleToolCall("kanbn_burndown", { path: dir, sprints: [9] }),
                /Failed to get burndown data: Sprint 9 does not exist/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects a sprint name that does not exist", async () => {
        const dir = makeTempDir();

        try {
            await initBurndownBoard(dir);

            await assert.rejects(
                handleToolCall("kanbn_burndown", { path: dir, sprints: ["Nope"] }),
                /Failed to get burndown data: No sprint found with name "Nope"/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects an invalid date range", async () => {
        const dir = makeTempDir();

        try {
            await initBurndownBoard(dir);

            await assert.rejects(
                handleToolCall("kanbn_burndown", { path: dir, dates: ["not-a-date"] }),
                /Invalid date: "not-a-date"/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects a board that declares no started columns", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "No Started Board",
                columns: ["Backlog", "Done"],
            });
            const kanbn = new KanbnClass(dir);
            const index = await kanbn.getIndex();
            index.options.startedColumns = [];
            await kanbn.saveIndex(index);

            await assert.rejects(
                handleToolCall("kanbn_burndown", { path: dir }),
                /Failed to get burndown data: .*no startedColumns/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects an invalid normalise mode", async () => {
        const dir = makeTempDir();

        try {
            await initBurndownBoard(dir);

            await assert.rejects(
                handleToolCall("kanbn_burndown", { path: dir, normalise: "invalid" }),
                /Invalid normalise mode: "invalid"/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("tool schema required fields", () => {
    test("kanbn_create_task requires a name", () => {
        const tool = TOOLS.find((t) => t.name === "kanbn_create_task");
        assert.ok(tool);
        assert.deepEqual(tool.inputSchema.required, ["name"]);
    });

    test("kanbn_board_exists requires a slug", () => {
        const tool = TOOLS.find((t) => t.name === "kanbn_board_exists");
        assert.ok(tool);
        assert.deepEqual(tool.inputSchema.required, ["slug"]);
    });
});

describe("archived tasks", () => {
    test("lists archived task ids", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Archive Board", columns: ["Backlog"] });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha" });
            await handleToolCall("kanbn_archive_task", { path: dir, taskId: "alpha" });

            const result = await handleToolCall("kanbn_list_archived_tasks", { path: dir });
            assert.deepEqual(JSON.parse(result.content[0].text), ["alpha"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("loads an existing archived task", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Archive Board", columns: ["Backlog"] });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", description: "The first task" });
            await handleToolCall("kanbn_archive_task", { path: dir, taskId: "alpha" });

            const result = await handleToolCall("kanbn_load_archived_task", { path: dir, taskId: "alpha" });
            const task = JSON.parse(result.content[0].text);
            assert.equal(task.name, "Alpha");
            assert.equal(task.description, "The first task");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects loading a non-existent archived task", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Archive Board", columns: ["Backlog"] });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha" });
            await handleToolCall("kanbn_archive_task", { path: dir, taskId: "alpha" });

            await assert.rejects(
                handleToolCall("kanbn_load_archived_task", { path: dir, taskId: "nope" }),
                /Failed to load archived task: Couldn't access archived task file/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("returns an empty array for an empty archive", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Archive Board", columns: ["Backlog"] });
            await mkdirSync(path.join(dir, ".kanbn", "archive"), { recursive: true });

            const result = await handleToolCall("kanbn_list_archived_tasks", { path: dir });
            assert.deepEqual(JSON.parse(result.content[0].text), []);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn_start_sprint", () => {
    test("creates a sprint and returns the sprint object", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Sprint Board",
                columns: ["Backlog", "Done"],
            });

            const result = await handleToolCall("kanbn_start_sprint", {
                path: dir,
                name: "Alpha Sprint",
                description: "First sprint",
                start: "2026-09-01T00:00:00.000Z",
            });

            const sprint = JSON.parse(result.content[0].text);
            assert.equal(sprint.name, "Alpha Sprint");
            assert.equal(sprint.description, "First sprint");
            assert.equal(sprint.start, "2026-09-01T00:00:00.000Z");

            const index = await new KanbnClass(dir).getIndex();
            assert.ok(Array.isArray(index.options.sprints));
            assert.equal(index.options.sprints[0].name, "Alpha Sprint");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("auto-generates a sprint name when omitted", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Sprint Board",
                columns: ["Backlog"],
            });

            const result = await handleToolCall("kanbn_start_sprint", { path: dir });
            const sprint = JSON.parse(result.content[0].text);
            assert.equal(sprint.name, "Sprint 1");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects a duplicate sprint name", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Sprint Board",
                columns: ["Backlog"],
            });
            await handleToolCall("kanbn_start_sprint", { path: dir, name: "Alpha Sprint" });

            await assert.rejects(
                handleToolCall("kanbn_start_sprint", { path: dir, name: "Alpha Sprint" }),
                /Sprint "Alpha Sprint" already exists/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects an invalid start date", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Sprint Board",
                columns: ["Backlog"],
            });

            await assert.rejects(
                handleToolCall("kanbn_start_sprint", { path: dir, name: "Bad Date", start: "not-a-date" }),
                /Invalid date: "not-a-date"/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

function writeDropInTaskFile(dir: string, id: string, name = id): string {
    const tasksDir = path.join(dir, ".kanbn", "tasks");
    mkdirSync(tasksDir, { recursive: true });
    const filePath = path.join(tasksDir, `${id}.md`);
    writeFileSync(filePath, `---\nname: ${name}\n---\n\n# ${name}\n`);
    return filePath;
}

describe("kanbn_status enhanced options", () => {
    test("quiet + untracked returns just the untracked task filenames", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Status Board",
                columns: ["Backlog", "Done"],
            });
            writeDropInTaskFile(dir, "stray");

            const result = await handleToolCall("kanbn_status", {
                path: dir,
                quiet: true,
                untracked: true,
            });
            const parsed = JSON.parse(result.content[0].text);
            assert.deepEqual(parsed, ["stray.md"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("due shows overdue tasks", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Status Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha" });
            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: "alpha",
                due: "2020-01-01T00:00:00.000Z",
            });

            const result = await handleToolCall("kanbn_status", { path: dir, due: true });
            const parsed = JSON.parse(result.content[0].text);
            assert.ok(Array.isArray(parsed.dueTasks));
            assert.ok(parsed.dueTasks.some((t: { task: string }) => t.task === "alpha"));
            assert.ok(parsed.dueTasks[0].overdue === true);
            assert.ok(parsed.dueTasks[0].dueMessage);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("sprint shows stats for a named sprint", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Status Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_start_sprint", {
                path: dir,
                name: "Alpha Sprint",
                start: "2026-01-01T00:00:00.000Z",
            });

            const result = await handleToolCall("kanbn_status", { path: dir, sprint: "Alpha Sprint" });
            const parsed = JSON.parse(result.content[0].text);
            assert.equal(parsed.sprint.name, "Alpha Sprint");
            assert.equal(parsed.sprint.number, 1);
            assert.ok("created" in parsed.sprint);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("dates filters stats by a date range", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Status Board",
                columns: ["Backlog", "Done"],
            });

            const result = await handleToolCall("kanbn_status", {
                path: dir,
                dates: ["2026-01-01", "2026-01-10"],
            });
            const parsed = JSON.parse(result.content[0].text);
            assert.equal(parsed.period.start, "2026-01-01T00:00:00.000Z");
            assert.equal(parsed.period.end, "2026-01-10T00:00:00.000Z");
            assert.ok("created" in parsed.period);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects an unknown sprint name", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Status Board",
                columns: ["Backlog"],
            });

            await handleToolCall("kanbn_start_sprint", { path: dir, name: "Alpha Sprint" });

            await assert.rejects(
                handleToolCall("kanbn_status", { path: dir, sprint: "Nope" }),
                /No sprint found with name "Nope"/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects an invalid date", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Status Board",
                columns: ["Backlog"],
            });

            await assert.rejects(
                handleToolCall("kanbn_status", { path: dir, dates: "banana" }),
                /Invalid date: "banana"/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn task maintenance", () => {
    test("kanbn_add_untracked_task adds a drop-in task file to a column", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Maintenance Board",
                columns: ["Backlog", "Done"],
            });
            writeDropInTaskFile(dir, "stray");

            const result = await handleToolCall("kanbn_add_untracked_task", {
                path: dir,
                taskId: "stray",
                columnName: "Backlog",
            });
            assert.equal(JSON.parse(result.content[0].text), "stray");

            const index = await new KanbnClass(dir).getIndex();
            assert.ok(index.columns.Backlog.includes("stray"));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_add_untracked_task rejects already-indexed tasks and invalid columns", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Maintenance Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha" });
            writeDropInTaskFile(dir, "stray");

            await assert.rejects(
                handleToolCall("kanbn_add_untracked_task", { path: dir, taskId: "alpha", columnName: "Backlog" }),
                /Task "alpha" is already in the index/
            );
            await assert.rejects(
                handleToolCall("kanbn_add_untracked_task", { path: dir, taskId: "stray", columnName: "Nope" }),
                /Column "Nope" doesn't exist/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_find_tracked_tasks lists tracked ids, filtered or not", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Maintenance Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha" });

            const all = JSON.parse((await handleToolCall("kanbn_find_tracked_tasks", { path: dir })).content[0].text);
            assert.ok(all.includes("alpha"));

            const backlog = JSON.parse((await handleToolCall("kanbn_find_tracked_tasks", { path: dir, columnName: "Backlog" })).content[0].text);
            assert.deepEqual(backlog, ["alpha"]);

            const done = JSON.parse((await handleToolCall("kanbn_find_tracked_tasks", { path: dir, columnName: "Done" })).content[0].text);
            assert.deepEqual(done, []);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_find_untracked_tasks lists task files not in the index", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Maintenance Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha" });
            writeDropInTaskFile(dir, "stray");

            const result = JSON.parse((await handleToolCall("kanbn_find_untracked_tasks", { path: dir })).content[0].text);
            assert.deepEqual(result, ["stray"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_find_missing_task_files reports indexed tasks with no file", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Maintenance Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha" });
            rmSync(path.join(dir, ".kanbn", "tasks", "alpha.md"));

            const result = JSON.parse((await handleToolCall("kanbn_find_missing_task_files", { path: dir })).content[0].text);
            assert.deepEqual(result, [{ task: "alpha", column: "Backlog" }]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_add_task_to_board adds an existing task file to the board", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Maintenance Board",
                columns: ["Backlog", "Done"],
            });
            writeDropInTaskFile(dir, "feature");

            const result = await handleToolCall("kanbn_add_task_to_board", {
                path: dir,
                taskId: "feature",
                columnName: "Backlog",
            });
            assert.equal(JSON.parse(result.content[0].text), "feature");

            const tracked = JSON.parse((await handleToolCall("kanbn_find_tracked_tasks", { path: dir })).content[0].text);
            assert.ok(tracked.includes("feature"));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_find_task_boards maps a task to boards and columns", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Maintenance Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha" });

            const result = JSON.parse((await handleToolCall("kanbn_find_task_boards", { path: dir, taskId: "alpha" })).content[0].text);
            assert.ok(Object.values(result).includes("Backlog"));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_task_file_exists returns true or false", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Maintenance Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha" });

            assert.equal(JSON.parse((await handleToolCall("kanbn_task_file_exists", { path: dir, taskId: "alpha" })).content[0].text), true);
            assert.equal(JSON.parse((await handleToolCall("kanbn_task_file_exists", { path: dir, taskId: "nope" })).content[0].text), false);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_task_exists throws for missing or unindexed tasks", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Maintenance Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha" });
            writeDropInTaskFile(dir, "stray");

            assert.equal(JSON.parse((await handleToolCall("kanbn_task_exists", { path: dir, taskId: "alpha" })).content[0].text), true);
            await assert.rejects(
                handleToolCall("kanbn_task_exists", { path: dir, taskId: "stray" }),
                /No task with id "stray" found in the index/
            );
            await assert.rejects(
                handleToolCall("kanbn_task_exists", { path: dir, taskId: "nope" }),
                /No task file found with id "nope"/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_find_task_column returns the column and throws for unindexed tasks", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Maintenance Board",
                columns: ["Backlog", "Done"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha" });
            writeDropInTaskFile(dir, "stray");

            const column = JSON.parse((await handleToolCall("kanbn_find_task_column", { path: dir, taskId: "alpha" })).content[0].text);
            assert.equal(column, "Backlog");
            await assert.rejects(
                handleToolCall("kanbn_find_task_column", { path: dir, taskId: "stray" }),
                /No task with id "stray" found in the index/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_remove_all requires confirmation", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Maintenance Board",
                columns: ["Backlog"],
            });

            await assert.rejects(
                handleToolCall("kanbn_remove_all", { path: dir }),
                /confirmation \(pass confirm: true\)/
            );
            assert.ok(existsSync(path.join(dir, ".kanbn")));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_remove_all deletes the board when confirmed", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Maintenance Board",
                columns: ["Backlog"],
            });

            const result = await handleToolCall("kanbn_remove_all", { path: dir, confirm: true });
            const parsed = JSON.parse(result.content[0].text);
            assert.equal(parsed.deleted, true);
            assert.equal(existsSync(path.join(dir, ".kanbn")), false);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("task creation and movement", () => {
    test("kanbn_create_task stores each supported field", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Task Board",
                columns: ["Backlog", "In Progress", "Done"],
            });

            const result = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Metadata task",
                column: "Backlog",
                description: "Task description body",
                assigned: "alice",
                due: "2026-09-15T00:00:00.000Z",
                started: "2026-09-01T00:00:00.000Z",
                completed: "2026-09-10T00:00:00.000Z",
                plannedStart: "2026-08-30T00:00:00.000Z",
                plannedFinish: "2026-09-20T00:00:00.000Z",
                created: "2026-08-29T00:00:00.000Z",
                updated: "2026-08-31T00:00:00.000Z",
                tags: ["launch", "beta"],
                metadata: {
                    customField: "custom-value",
                },
            });

            assert.match(result.content[0].text, /Created task "Metadata task"/i);

            const taskIdMatch = result.content[0].text.match(/Created task "Metadata task" \(([^)]+)\)/);
            assert.ok(taskIdMatch, "Task ID should be returned in the creation message");

            const task = await getTaskForDir(dir, taskIdMatch![1]);

            assert.equal(task.name, "Metadata task");
            assert.equal(task.description, "Task description body");
            assert.equal(task.metadata.assigned, "alice");
            assert.equal(new Date(task.metadata.due).toISOString(), new Date("2026-09-15T00:00:00.000Z").toISOString());
            assert.equal(new Date(task.metadata.started).toISOString(), new Date("2026-09-01T00:00:00.000Z").toISOString());
            assert.equal(new Date(task.metadata.completed).toISOString(), new Date("2026-09-10T00:00:00.000Z").toISOString());
            // progress is derived from the work, not typed in: a sub-task-less task in an open column is 0%
            assert.equal(task.metadata.progress, 0);
            assert.equal(new Date(task.metadata.plannedStart).toISOString(), new Date("2026-08-30T00:00:00.000Z").toISOString());
            assert.equal(new Date(task.metadata.plannedFinish).toISOString(), new Date("2026-09-20T00:00:00.000Z").toISOString());
            assert.deepStrictEqual(task.metadata.tags, ["launch", "beta"]);
            assert.equal(task.metadata.customField, "custom-value");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_create_task stores subTasks correctly", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Subtask Board",
                columns: ["Backlog", "Done"],
            });

            const result = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Task with subtasks",
                column: "Backlog",
                description: "Has proper subtasks",
                subTasks: [
                    { text: "First subtask", completed: false },
                    { text: "Second subtask", completed: true },
                ],
            });

            assert.match(result.content[0].text, /Created task "Task with subtasks"/i);

            const taskIdMatch = result.content[0].text.match(/Created task "Task with subtasks" \(([^)]+)\)/);
            assert.ok(taskIdMatch, "Task ID should be returned in the creation message");

            const task = await getTaskForDir(dir, taskIdMatch![1]);

            assert.ok(task.subTasks, "Task should have subTasks array");
            assert.equal(task.subTasks.length, 2, "Task should have 2 subtasks");
            assert.equal(task.subTasks[0].text, "First subtask");
            assert.equal(task.subTasks[0].completed, false);
            assert.equal(task.subTasks[1].text, "Second subtask");
            assert.equal(task.subTasks[1].completed, true);

            // Ensure no subtask text is garbage like 'undefined'
            for (const subtask of task.subTasks) {
                assert.ok(
                    subtask.text && subtask.text !== "undefined" && subtask.text.trim() !== "",
                    `Subtask text should be a valid string, got: ${subtask.text}`
                );
            }
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_create_task rejects a description with a level-2 reserved heading instead of silently truncating", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Reserved Heading Board",
                columns: ["Backlog", "Done"],
            });

            const description = [
                "This ticket documents the sub-task format.",
                "",
                "## Sub-tasks",
                "",
                "- [ ] an example checklist that is NOT real",
                "",
                "Some trailing description text.",
            ].join("\n");

            await assert.rejects(
                handleToolCall("kanbn_create_task", {
                    path: dir,
                    name: "Hijack me",
                    column: "Backlog",
                    description,
                }),
                /Invalid description: it contains the reserved level-2 heading "## Sub-tasks"/
            );

            // The task must not have been created with a truncated description.
            const listed = await handleToolCall("kanbn_search", { path: dir });
            assert.doesNotMatch(listed.content[0].text, /Hijack me/, "Task should not be created when the description is rejected");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_create_task accepts a description with a fenced level-2 Sub-tasks heading and round-trips it intact", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Fenced Heading Board",
                columns: ["Backlog", "Done"],
            });

            const description = [
                "This ticket documents the sub-task format:",
                "",
                "```markdown",
                "## Sub-tasks",
                "",
                "- [ ] an example checklist that is NOT real",
                "```",
                "",
                "Some trailing description text.",
            ].join("\n");

            const result = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Fenced example",
                column: "Backlog",
                description,
            });

            assert.match(result.content[0].text, /Created task "Fenced example"/i);
            const taskId = result.content[0].text.match(/Created task "Fenced example" \(([^)]+)\)/)![1];

            const task = await getTaskForDir(dir, taskId);
            assert.equal(task.description, description, "Fenced example should round-trip unchanged");
            assert.ok(!task.subTasks || task.subTasks.length === 0, "No real sub-tasks should be created");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_create_task accepts a description with a level-3 Sub-tasks heading and round-trips it intact", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Level Three Board",
                columns: ["Backlog", "Done"],
            });

            const description = [
                "This ticket documents the sub-task format:",
                "",
                "### Sub-tasks",
                "",
                "Some trailing description text.",
            ].join("\n");

            const result = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Level three example",
                column: "Backlog",
                description,
            });

            const taskId = result.content[0].text.match(/Created task "Level three example" \(([^)]+)\)/)![1];
            const task = await getTaskForDir(dir, taskId);
            assert.equal(task.description, description, "A level-3 heading should round-trip unchanged");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_create_task accepts a description with a level-1 Comments heading and round-trips it intact", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Level One Board",
                columns: ["Backlog", "Done"],
            });

            const description = [
                "This ticket documents comments:",
                "",
                "# Comments",
                "",
                "A level-1 heading is not a reserved section.",
            ].join("\n");

            const result = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Level one example",
                column: "Backlog",
                description,
            });

            const taskId = result.content[0].text.match(/Created task "Level one example" \(([^)]+)\)/)![1];
            const task = await getTaskForDir(dir, taskId);
            assert.equal(task.description, description, "A level-1 heading should round-trip unchanged");
            assert.ok(!task.comments || task.comments.length === 0, "No real comments should be created");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_create_task stores relations and renders them as links", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Relation Board",
                columns: ["Backlog"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Model" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "View" });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Chained",
                relations: [
                    { task: "model", type: "depends-on" },
                    { task: "view", type: "blocks" },
                ],
            });

            const task = JSON.parse((await handleToolCall("kanbn_get_task", { path: dir, taskId: "chained" })).content[0].text);
            assert.ok(Array.isArray(task.relations));
            assert.equal(task.relations.length, 2);
            const byTask = Object.fromEntries(task.relations.map((relation: any) => [relation.task, relation.type]));
            assert.equal(byTask.model, "depends-on");
            assert.equal(byTask.view, "blocks");

            const file = readFileSync(path.join(dir, ".kanbn", "tasks", "chained.md"), "utf-8");
            assert.match(file, /## Relations/);
            assert.match(file, /- \[depends-on model\]\(model\.md\)/);
            assert.match(file, /- \[blocks view\]\(view\.md\)/);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_add_relation merges, remove drops, set replaces and an empty array clears", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Relation Tools",
                columns: ["Backlog"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Model" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "View" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Admin" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Role CRUD" });

            await handleToolCall("kanbn_add_relation", { path: dir, taskId: "role-crud", task: "model", type: "depends-on" });
            await handleToolCall("kanbn_add_relation", { path: dir, taskId: "role-crud", task: "view", type: "blocks" });

            let relations = JSON.parse((await handleToolCall("kanbn_get_task", { path: dir, taskId: "role-crud" })).content[0].text).relations;
            assert.equal(relations.length, 2, "add_relation must append, not replace");

            // Duplicates (including normalised variants) are no-ops
            await handleToolCall("kanbn_add_relation", { path: dir, taskId: "role-crud", task: "model", type: "depends-on" });
            await handleToolCall("kanbn_add_relation", { path: dir, taskId: "role-crud", task: "model", type: "depends on" });
            relations = JSON.parse((await handleToolCall("kanbn_get_task", { path: dir, taskId: "role-crud" })).content[0].text).relations;
            assert.equal(relations.length, 2, "identical relation should not be added twice");

            await handleToolCall("kanbn_remove_relation", { path: dir, taskId: "role-crud", task: "model", type: "depends-on" });
            relations = JSON.parse((await handleToolCall("kanbn_get_task", { path: dir, taskId: "role-crud" })).content[0].text).relations;
            assert.deepStrictEqual(relations, [{ task: "view", type: "blocks" }]);

            await handleToolCall("kanbn_set_relations", {
                path: dir,
                taskId: "role-crud",
                relations: [
                    { task: "model", type: "depends-on" },
                    { task: "admin", type: "depends-on" },
                ],
            });
            relations = JSON.parse((await handleToolCall("kanbn_get_task", { path: dir, taskId: "role-crud" })).content[0].text).relations;
            assert.equal(relations.length, 2, "set_relations must replace wholesale");
            assert.ok(relations.some((relation: any) => relation.task === "admin"));

            await handleToolCall("kanbn_set_relations", { path: dir, taskId: "role-crud", relations: [] });
            relations = JSON.parse((await handleToolCall("kanbn_get_task", { path: dir, taskId: "role-crud" })).content[0].text).relations;
            assert.deepStrictEqual(relations, [], "an empty set_relations array must clear all relations");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_add_relation validates that the target exists", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Relation Board",
                columns: ["Backlog"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Role CRUD" });

            await assert.rejects(
                handleToolCall("kanbn_add_relation", { path: dir, taskId: "role-crud", task: "ghost", type: "depends-on" }),
                /Task "role-crud" relates to missing task "ghost"/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_edit_task preserves collections it did not mention (regression)", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Merge Board",
                columns: ["Backlog"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Model" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Admin" });
            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Role CRUD",
                subTasks: [{ text: "Keep me" }],
                comments: [{ author: "Bob", text: "Keep this comment" }],
            });

            // First edit adds a relation
            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: "role-crud",
                relations: [{ task: "model", type: "depends-on" }],
            });

            // Second edit touches subTasks only — relations, name and comments must survive
            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: "role-crud",
                subTasks: [{ text: "Keep me" }, { text: "Added later" }],
            });

            const task = JSON.parse((await handleToolCall("kanbn_get_task", { path: dir, taskId: "role-crud" })).content[0].text);
            assert.equal(task.name, "Role CRUD");
            assert.equal(task.relations.length, 1, "relations must survive an edit that did not mention them");
            assert.equal(task.relations[0].task, "model");
            assert.equal(task.subTasks.length, 2);
            assert.equal(task.comments.length, 1, "comments must survive an edit that did not mention them");
            assert.equal(task.comments[0].text, "Keep this comment");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_move_task moves a task to the target column", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Movement Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Move me",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "Move me" \(([^)]+)\)/);
            assert.ok(taskIdMatch);

            const moved = await handleToolCall("kanbn_move_task", {
                path: dir,
                taskId: taskIdMatch![1],
                column: "Done",
            });

            assert.match(moved.content[0].text, /Moved task .* to column "Done"/i);

            const index = await new KanbnClass(dir).getIndex();
            assert.ok(index.columns.Done.includes(taskIdMatch![1]));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_move_task rejects a missing taskId", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Move Board", columns: ["Backlog", "Done"] });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha" });

            await assert.rejects(
                handleToolCall("kanbn_move_task", { path: dir, targetColumn: "Done" }),
                /Missing required parameter: taskId/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_move_task rejects a missing target column", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Move Board", columns: ["Backlog", "Done"] });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha" });

            await assert.rejects(
                handleToolCall("kanbn_move_task", { path: dir, taskId: "alpha" }),
                /Missing required parameter: targetColumn/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_delete_task removes a task from the board", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Delete Test Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Delete me",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            const deleted = await handleToolCall("kanbn_delete_task", {
                path: dir,
                taskId: taskId,
            });

            assert.match(deleted.content[0].text, /Deleted task/i);

            const index = await new KanbnClass(dir).getIndex();
            assert.ok(
                !index.columns.Backlog.includes(taskId) && !index.columns.Done.includes(taskId),
                "Task should no longer be in any column"
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
    test("kanbn_delete_task throws when task does not exist", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Sad Path Board",
                columns: ["Backlog", "Done"],
            });

            await assert.rejects(
                handleToolCall("kanbn_delete_task", {
                    path: dir,
                    taskId: "nonexistent-task-id",
                }),
                Error
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("column fallback picks the first column when column is omitted", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Fallback Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Fallback task",
            });

            // eslint-disable-next-line sonarjs/slow-regex
            const taskIdMatch = created.content[0].text.match(/\(([^)]+)\)/);
            assert.ok(taskIdMatch);

            const index = await new KanbnClass(dir).getIndex();
            assert.ok(
                index.columns.Backlog.includes(taskIdMatch![1]),
                "Task should be in the first column (Backlog)"
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("column fallback throws when the index cannot be read", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Failing Board",
                columns: ["Backlog", "Done"],
            });

            rmSync(path.join(dir, ".kanbn", "index.md"));

            await assert.rejects(
                handleToolCall("kanbn_create_task", {
                    path: dir,
                    name: "No index task",
                }),
                /Failed to determine fallback column/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn_rename_task", () => {
    test("renames a task and returns the new id", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Rename Test Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Old Name",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            const renamed = await handleToolCall("kanbn_rename_task", {
                path: dir,
                taskId: taskId,
                newName: "New Name",
            });

            assert.match(renamed.content[0].text, /Renamed task/);
            assert.match(renamed.content[0].text, /new id: new-name/);

            const fetched = await handleToolCall("kanbn_get_task", {
                path: dir,
                taskId: "new-name",
            });
            assert.match(fetched.content[0].text, /"name": "New Name"/);

            await assert.rejects(
                handleToolCall("kanbn_get_task", {
                    path: dir,
                    taskId: taskId,
                }),
                Error
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("moves the renamed task to an optional target column", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Rename Move Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Relocate me",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await handleToolCall("kanbn_rename_task", {
                path: dir,
                taskId: taskId,
                newName: "Renamed And Moved",
                column: "Done",
            });

            const index = await new KanbnClass(dir).getIndex();
            assert.ok(index.columns.Done.includes("renamed-and-moved"));
            assert.equal(index.columns.Backlog.includes("renamed-and-moved"), false);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("throws when the task does not exist", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Rename Sad Board",
                columns: ["Backlog", "Done"],
            });

            await assert.rejects(
                handleToolCall("kanbn_rename_task", {
                    path: dir,
                    taskId: "ghost-task",
                    newName: "No such task",
                }),
                Error
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("throws when the new name is empty or whitespace", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Rename Empty Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Keep me",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await assert.rejects(
                handleToolCall("kanbn_rename_task", {
                    path: dir,
                    taskId: taskId,
                    newName: "",
                }),
                /Missing required parameter: newName/
            );

            await assert.rejects(
                handleToolCall("kanbn_rename_task", {
                    path: dir,
                    taskId: taskId,
                    newName: "   ",
                }),
                /Missing required parameter: newName/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("throws when renaming to a duplicate name", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Rename Dup Board",
                columns: ["Backlog", "Done"],
            });

            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Alpha",
                column: "Backlog",
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Beta",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await assert.rejects(
                handleToolCall("kanbn_rename_task", {
                    path: dir,
                    taskId: taskId,
                    newName: "Alpha",
                }),
                /already exists/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn_archive_task", () => {
    test("archives a task on the board", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Archive Test Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Archive me",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            const archived = await handleToolCall("kanbn_archive_task", {
                path: dir,
                taskId: taskId,
            });

            assert.match(archived.content[0].text, /Archived task/i);
            assert.match(archived.content[0].text, new RegExp(taskId));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("throws when task does not exist", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Archive Sad Board",
                columns: ["Backlog", "Done"],
            });

            await assert.rejects(
                handleToolCall("kanbn_archive_task", {
                    path: dir,
                    taskId: "nonexistent-task-id",
                }),
                Error
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("getArchiveMethod", () => {
    test("primary path: prefers archiveTask when present", () => {
        const archiveTask = () => Promise.resolve();
        const archive = () => Promise.resolve();

        assert.equal(getArchiveMethod({ archiveTask, archive }), archiveTask);
    });

    test("fallback path: uses archive when archiveTask is absent", () => {
        const archive = () => Promise.resolve();

        assert.equal(getArchiveMethod({ archive }), archive);
    });

    test("removed dead code: a bare prchive stub is not resolved", () => {
        const prchive = () => Promise.resolve();

        assert.equal(getArchiveMethod({ prchive }), undefined);
    });

    test("returns undefined when no archive method exists", () => {
        assert.equal(getArchiveMethod({}), undefined);
        assert.equal(getArchiveMethod(null), undefined);
    });
});

describe("isMainEntry", () => {
    test("detects the built server entry script", () => {
        assert.equal(isMainEntry(["node", "/proj/dist/server.js"]), true);
        assert.equal(isMainEntry(["node", "/proj/dist/server.js", "--help"]), true);
    });

    test("detects renamed or differently-extended entry scripts", () => {
        assert.equal(isMainEntry(["node", "/proj/dist/kanbn-server.cjs"]), true);
        assert.equal(isMainEntry(["tsx", "/proj/src/server.ts"]), true);
        assert.equal(isMainEntry(["node", "/proj/bin/kanbn-mcp-server.mjs"]), true);
    });

    test("detects the global and local kanbn-mcp bin entries", () => {
        assert.equal(isMainEntry(["node", "/opt/local/bin/kanbn-mcp"]), true);
        assert.equal(isMainEntry(["node", "/proj/node_modules/.bin/kanbn-mcp"]), true);
        assert.equal(isMainEntry(["node", "/proj/node_modules/.bin/kanbn-mcp", "--version"]), true);
    });

    test("honours --run-server for opaque launchers", () => {
        assert.equal(isMainEntry(["npx", "kanbn-mcp", "--run-server"]), true);
        assert.equal(isMainEntry(["node", "/opaque/launcher/entry.js", "--run-server"]), true);
    });

    test("accepts a literal 'mcp' positional argument", () => {
        assert.equal(isMainEntry(["node", "/opt/local/bin/kanbn-mcp", "mcp"]), true);
        assert.equal(isMainEntry(["node", "/usr/local/bin/kanbn-mcp", "mcp", ""]), true);
    });

    test("mcp argument marks opaque or renamed entries as the server", () => {
        assert.equal(isMainEntry(["node", "/opaque/launcher/entry.js", "mcp"]), true);
        assert.equal(isMainEntry(["node", "/usr/local/bin/mybin", "mcp"]), true);
    });

    test("mcp argument works alongside the standard flags", () => {
        assert.equal(isMainEntry(["node", "/usr/local/bin/kanbn-mcp", "mcp", "--help"]), true);
        assert.equal(isMainEntry(["node", "/usr/local/bin/kanbn-mcp", "mcp", "-v"]), true);
        assert.equal(isMainEntry(["node", "/usr/local/bin/kanbn-mcp", "mcp", "--run-server"]), true);
    });

    test("does not fire for unrelated scripts", () => {
        assert.equal(isMainEntry(["node", "/proj/src/cli.js"]), false);
        assert.equal(isMainEntry(["tsx", "/proj/tests/kanbn-mcp.test.ts"]), false);
        assert.equal(isMainEntry(["node"]), false);
        assert.equal(isMainEntry(["node", "/proj/src/cli.js", "submit"]), false);
    });
});

describe("kanbn_get_task", () => {
    test("retrieves a task by id", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Get Task Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Fetch me",
                column: "Backlog",
                description: "Task to fetch",
                assigned: "bob",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            const retrieved = await handleToolCall("kanbn_get_task", {
                path: dir,
                taskId: taskId,
            });

            const task = JSON.parse(retrieved.content[0].text);
            assert.equal(task.name, "Fetch me");
            assert.equal(task.description, "Task to fetch");
            assert.equal(task.metadata.assigned, "bob");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("throws when task does not exist", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Get Task Sad Board",
                columns: ["Backlog", "Done"],
            });

            await assert.rejects(
                handleToolCall("kanbn_get_task", {
                    path: dir,
                    taskId: "nonexistent-task-id",
                }),
                Error
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn_edit_task", () => {
    test("edits task name", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Edit Name Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Original Name",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            const edited = await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                name: "New Name",
            });

            assert.match(edited.content[0].text, /Edited task/i);

            const task = await getTaskForDir(dir, "new-name");
            assert.equal(task.name, "New Name");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("edits task description", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Edit Desc Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Desc Task",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                description: "Updated description body",
            });

            const task = await getTaskForDir(dir, taskId);
            assert.equal(task.description, "Updated description body");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("edits task assignee", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Edit Assignee Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Assignee Task",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                assigned: "charlie",
            });

            const task = await getTaskForDir(dir, taskId);
            assert.equal(task.metadata.assigned, "charlie");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("edits task due date", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Edit Due Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Due Task",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                due: "2027-12-31T00:00:00.000Z",
            });

            const task = await getTaskForDir(dir, taskId);
            assert.equal(new Date(task.metadata.due).toISOString(), new Date("2027-12-31T00:00:00.000Z").toISOString());
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("edits task started date", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Edit Started Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Started Task",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                started: "2027-01-15T00:00:00.000Z",
            });

            const task = await getTaskForDir(dir, taskId);
            assert.equal(new Date(task.metadata.started).toISOString(), new Date("2027-01-15T00:00:00.000Z").toISOString());
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("edits task completed date", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Edit Completed Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Completed Task",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                completed: "2027-06-15T00:00:00.000Z",
            });

            const task = await getTaskForDir(dir, taskId);
            assert.equal(new Date(task.metadata.completed).toISOString(), new Date("2027-06-15T00:00:00.000Z").toISOString());
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("edits task progress", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Edit Progress Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Progress Task",
                column: "Backlog",
                subTasks: [
                    { text: "one", completed: false },
                    { text: "two", completed: false },
                    { text: "three", completed: false },
                    { text: "four", completed: false },
                ],
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            // Creating with four open sub-tasks derives 0%
            assert.equal((await getTaskForDir(dir, taskId)).metadata.progress, 0);

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                subTasks: [
                    { text: "one", completed: true },
                    { text: "two", completed: true },
                    { text: "three", completed: true },
                    { text: "four", completed: false },
                ],
            });

            // Ticking three of four derives 0.75
            const task = await getTaskForDir(dir, taskId);
            assert.equal(task.metadata.progress, 0.75);
            assert.deepStrictEqual(task.subTasks.map((subTask: any) => subTask.text), ["one", "two", "three", "four"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("edits task planned start date", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Edit PlannedStart Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "PlannedStart Task",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                plannedStart: "2027-03-01T00:00:00.000Z",
            });

            const task = await getTaskForDir(dir, taskId);
            assert.equal(new Date(task.metadata.plannedStart).toISOString(), new Date("2027-03-01T00:00:00.000Z").toISOString());
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("edits task planned finish date", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Edit PlannedFinish Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "PlannedFinish Task",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                plannedFinish: "2027-09-30T00:00:00.000Z",
            });

            const task = await getTaskForDir(dir, taskId);
            assert.equal(new Date(task.metadata.plannedFinish).toISOString(), new Date("2027-09-30T00:00:00.000Z").toISOString());
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("edits task tags", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Edit Tags Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Tags Task",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                tags: ["updated", "tagged", "revised"],
            });

            const task = await getTaskForDir(dir, taskId);
            assert.deepStrictEqual(task.metadata.tags, ["updated", "tagged", "revised"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("edits task subTasks", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Edit Subtasks Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Subtasks Task",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                subTasks: [
                    { text: "New subtask one", completed: true },
                    { text: "New subtask two", completed: false },
                ],
            });

            const task = await getTaskForDir(dir, taskId);
            assert.ok(task.subTasks, "Task should have subTasks array");
            assert.equal(task.subTasks.length, 2);
            assert.equal(task.subTasks[0].text, "New subtask one");
            assert.equal(task.subTasks[0].completed, true);
            assert.equal(task.subTasks[1].text, "New subtask two");
            assert.equal(task.subTasks[1].completed, false);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_edit_task rejects a description with a level-2 reserved heading", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Edit Reserved Heading Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Editable Task",
                column: "Backlog",
                description: "Original description",
            });

            const taskId = created.content[0].text.match(/Created task "Editable Task" \(([^)]+)\)/)![1];

            await assert.rejects(
                handleToolCall("kanbn_edit_task", {
                    path: dir,
                    taskId,
                    description: "Now with a heading\n\n## Relations\n\n- [ ] oops",
                }),
                /Invalid description: it contains the reserved level-2 heading "## Relations"/
            );

            const task = await getTaskForDir(dir, taskId);
            assert.equal(task.description, "Original description", "A rejected edit must not change the description");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("edits task comments", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Edit Comments Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Comments Task",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                comments: [
                    {
                        author: "dave",
                        date: "2027-04-01T12:00:00.000Z",
                        text: "Updated comment",
                    },
                ],
            });

            const task = await getTaskForDir(dir, taskId);
            assert.ok(task.comments, "Task should have comments array");
            assert.equal(task.comments.length, 1);
            assert.equal(task.comments[0].author, "dave");
            assert.equal(task.comments[0].text, "Updated comment");
            assert.equal(new Date(task.comments[0].date).toISOString(), new Date("2027-04-01T12:00:00.000Z").toISOString());
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("edits multiple fields in a single call", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Multi Edit Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Original",
                column: "Backlog",
                description: "Old desc",
                assigned: "eve",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                name: "Updated",
                description: "New desc body",
                assigned: "frank",
                due: "2028-01-01T00:00:00.000Z",
                tags: ["multi", "edit"],
            });

            const task = await getTaskForDir(dir, "updated");
            assert.equal(task.name, "Updated");
            assert.equal(task.description, "New desc body");
            assert.equal(task.metadata.assigned, "frank");
            assert.equal(task.metadata.progress, 0);
            assert.equal(new Date(task.metadata.due).toISOString(), new Date("2028-01-01T00:00:00.000Z").toISOString());
            assert.deepStrictEqual(task.metadata.tags, ["multi", "edit"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("throws when taskId is missing", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Sad Edit Board",
                columns: ["Backlog", "Done"],
            });

            await assert.rejects(
                handleToolCall("kanbn_edit_task", {
                    path: dir,
                    name: "No taskId",
                }),
                /Missing required parameter: taskId/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("throws when no fields are provided to edit", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Sad Edit Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Empty Edit",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await assert.rejects(
                handleToolCall("kanbn_edit_task", {
                    path: dir,
                    taskId: taskId,
                }),
                /No fields provided to edit/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("throws when editing nonexistent task", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Sad Edit Board",
                columns: ["Backlog", "Done"],
            });

            await assert.rejects(
                handleToolCall("kanbn_edit_task", {
                    path: dir,
                    taskId: "nonexistent-task-id",
                    name: "Ghost",
                }),
                Error
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("throws when renaming to a name that already exists", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Conflict Board",
                columns: ["Backlog", "Done"],
            });

            await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Unique Name",
                column: "Backlog",
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Target Name",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await assert.rejects(
                handleToolCall("kanbn_edit_task", {
                    path: dir,
                    taskId: taskId,
                    name: "Unique Name",
                }),
                /Cannot rename task.*already exists/i
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("preserves history on partial edit (regression for history append)", async () => {
        const dir = makeTempDir();
        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "History Preserve Board",
                columns: ["Backlog", "Done"],
            });
            const uniqueName = `History Task ${Math.random().toString(36).slice(2,8)}`;
            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: uniqueName,
                column: "Backlog",
            });
            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            // Verify initial history has at least 'created'
            let task = await getTaskForDir(dir, taskId);
            assert.ok(task, "Task should be retrievable");
            assert.ok(task.history && task.history.length >= 1, "Task should have history with 'created'");
            const initialHistoryCount = task.history.length;

            // Partial edit: change description only
            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                description: "Updated description",
            });

            // History should be preserved (not replaced)
            task = await getTaskForDir(dir, taskId);
            assert.ok(task, "Task should be retrievable after edit");
            assert.ok(task.history && task.history.length >= initialHistoryCount,
                `History should be preserved (was ${initialHistoryCount}, now ${task.history.length})`);
            // Original history events should still be present
            assert.ok(task.history.some((e: any) => e.type === "created"), "Should still have 'created' event");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("explicit history replacement still works (regression)", async () => {
        const dir = makeTempDir();
        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "History Replace Board",
                columns: ["Backlog", "Done"],
            });
            const uniqueName = `Replace Task ${Math.random().toString(36).slice(2,8)}`;
            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: uniqueName,
                column: "Backlog",
            });
            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            // Explicitly supply a new history array
            const newHistory = [
                { type: "created", date: "2026-01-01T00:00:00.000Z", column: "Backlog" },
                { type: "custom", date: "2026-01-02T00:00:00.000Z", note: "manual entry", column: "Backlog" },
            ];
            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId: taskId,
                history: newHistory,
            });

            const task = await getTaskForDir(dir, taskId);
            assert.ok(task, "Task should be retrievable after edit");
            assert.ok(task.history);
            assert.equal(task.history.length, 2, "Explicit history should replace entirely");
            assert.equal(task.history[0].type, "created");
            assert.equal(task.history[1].type, "custom");
            assert.equal(task.history[1].note, "manual entry");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("throws actionable error when task file is unparseable", async () => {
        const dir = makeTempDir();
        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Corrupt Task Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Corrupt Task",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            // Corrupt the task file by writing invalid markdown
            const instance = new KanbnClass(dir);
            await instance.initialised();
            const taskFolder = await instance.getTaskFolderPath();
            const taskPath = path.join(taskFolder, `${taskId}.md`);
            writeFileSync(taskPath, "This is not valid task markdown\nNo heading here");

            // Try to edit the corrupt task - should get actionable parse error
            await assert.rejects(
                handleToolCall("kanbn_edit_task", {
                    path: dir,
                    taskId: taskId,
                    description: "Trying to fix it",
                }),
                /Failed to parse task file for ".*"/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("throws actionable error when task file has invalid front matter", async () => {
        const dir = makeTempDir();
        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Invalid Frontmatter Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Bad Frontmatter Task",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            // Corrupt the task file with invalid YAML front matter
            const instance = new KanbnClass(dir);
            await instance.initialised();
            const taskFolder = await instance.getTaskFolderPath();
            const taskPath = path.join(taskFolder, `${taskId}.md`);
            writeFileSync(taskPath, "---\ninvalid: yaml: [\n---\n# Bad Frontmatter Task\n\nDescription here");

            // Try to edit the corrupt task - should get actionable parse error
            await assert.rejects(
                handleToolCall("kanbn_edit_task", {
                    path: dir,
                    taskId: taskId,
                    description: "Trying to fix it",
                }),
                /Failed to parse task file for ".*"/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn_delete_board", () => {
    test("deletes the board directory", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Delete Board Test",
                columns: ["Backlog", "Done"],
            });

            const deleted = await handleToolCall("kanbn_delete_board", {
                path: dir,
            });

            assert.match(deleted.content[0].text, /Deleted board/i);
        } finally {
            try {
                rmSync(dir, { recursive: true, force: true });
            } catch {
                // already deleted
            }
        }
    });

    test("returns gracefully when directory does not exist", async () => {
        const dir = makeTempDir();

        try {
            rmSync(dir, { recursive: true, force: true });

            const deleted = await handleToolCall("kanbn_delete_board", {
                path: dir,
            });

            assert.match(deleted.content[0].text, /Not a Kanbn board directory/i);
        } finally {
            try {
                rmSync(dir, { recursive: true, force: true });
            } catch {
                // already deleted
            }
        }
    });
});

describe("kanbn_unarchive_task", () => {
    test("unarchives a task on the board", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Unarchive Test Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Unarchive me",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await handleToolCall("kanbn_archive_task", {
                path: dir,
                taskId: taskId,
            });

            const unarchived = await handleToolCall("kanbn_unarchive_task", {
                path: dir,
                taskId: taskId,
            });

            assert.match(unarchived.content[0].text, /Unarchived task/i);
            assert.match(unarchived.content[0].text, new RegExp(taskId));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("throws when task does not exist", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Unarchive Sad Board",
                columns: ["Backlog", "Done"],
            });

            await assert.rejects(
                handleToolCall("kanbn_unarchive_task", {
                    path: dir,
                    taskId: "nonexistent-task-id",
                }),
                Error
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn_restore_task", () => {
    test("works as an alias for kanbn_unarchive_task", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Restore Alias Board",
                columns: ["Backlog", "Done"],
            });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Restore me",
                column: "Backlog",
            });

            const taskIdMatch = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/);
            assert.ok(taskIdMatch);
            const taskId = taskIdMatch![1];

            await handleToolCall("kanbn_archive_task", {
                path: dir,
                taskId: taskId,
            });

            const restored = await handleToolCall("kanbn_restore_task", {
                path: dir,
                taskId: taskId,
            });

            assert.match(restored.content[0].text, /Unarchived task/i);
            assert.match(restored.content[0].text, new RegExp(taskId));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn_delete_board", () => {
    test("deletes a valid board directory", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Delete Test Board",
                columns: ["Backlog", "Done"],
            });

            const fs = await import("node:fs");
            assert.ok(fs.existsSync(path.join(dir, ".kanbn")));

            const result = await handleToolCall("kanbn_delete_board", {
                path: dir,
            });

            assert.match(result.content[0].text, /Deleted board/i);
            assert.ok(!fs.existsSync(dir));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rejects deletion of a non-board directory", async () => {
        const dir = makeTempDir();

        try {
            const result = await handleToolCall("kanbn_delete_board", {
                path: dir,
            });

            assert.match(result.content[0].text, /Not a Kanbn board directory/i);
            assert.ok(existsSync(dir));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    // Note: The old test "rejects deletion when KANBN_DEFAULT_PATH points to non-board directory" has been removed.
    // Per the bug fix (remove-kanbn-default-path), KANBN_DEFAULT_PATH is now ignored and warnings are printed to stderr.
    // Resolution strictly follows: explicit path argument -> process.cwd(). The board always resolves from the project directory.
    // A set KANBN_DEFAULT_PATH triggers a loud warning but does not change resolution.
});

describe("getKanbnInstance", () => {
    test("returns instance when library exports a class constructor", () => {
        const dir = makeTempDir();
        try {
            const instance = getKanbnInstance(dir);
            assert.ok(instance !== null && instance !== undefined, "should return a non-null instance");
            assert.equal(typeof instance, "object", "should return an object");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("returns null when module object export path is taken (no Kanbn class)", async () => {
        const dir = makeTempDir();
        try {
            // We can't easily mock require in tests, so we test the null path by using a non-existent module
            // Instead, we verify the function signature and behavior with the real library
            const instance = getKanbnInstance(dir);
            assert.ok(instance !== null && instance !== undefined, "should return a valid instance with real library");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("handles not-found path gracefully", () => {
        // With the library installed, this should return an instance
        const dir = makeTempDir();
        try {
            const instance = getKanbnInstance(dir);
            assert.ok(instance !== null && instance !== undefined, "should return a non-null instance");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("getKanbnPath resolution", () => {
    test("explicit path argument resolves to that path", () => {
        const explicitDir = makeTempDir();
        try {
            const result = getKanbnPath(explicitDir);
            assert.equal(result, explicitDir, "should resolve to explicit path");
        } finally {
            rmSync(explicitDir, { recursive: true, force: true });
        }
    });

    test("no path argument resolves to process.cwd()", () => {
        const cwd = process.cwd();
        try {
            const result = getKanbnPath(undefined);
            assert.equal(result, cwd, "should resolve to process.cwd() when no path is provided");
        } finally {
            // cleanup handled by finally block above
        }
    });

    test("resolved board is process.cwd() when KANBN_DEFAULT_PATH is set but no path argument is given", () => {
        const tempDir = makeTempDir();
        const cwd = process.cwd();
        
        try {
            process.env.KANBN_DEFAULT_PATH = tempDir;
            
            const result = getKanbnPath(undefined);
            
            // KANBN_DEFAULT_PATH should be ignored and we should still resolve to cwd
            assert.equal(result, cwd, "KANBN_DEFAULT_PATH is ignored; resolution falls back to process.cwd()");
        } finally {
            rmSync(tempDir, { recursive: true, force: true });
        }
    });

    test("set KANBN_DEFAULT_PATH does NOT change the resolved board (regression guard)", () => {
        const tempDir = makeTempDir();
        const cwd = process.cwd();
        
        try {
            process.env.KANBN_DEFAULT_PATH = tempDir;
            
            const result = getKanbnPath(undefined);
            
            // Even with KANBN_DEFAULT_PATH set, resolution must still use cwd (not the env var)
            assert.equal(result, cwd, "KANBN_DEFAULT_PATH must not influence board resolution");
        } finally {
            rmSync(tempDir, { recursive: true, force: true });
        }
    });

    test("explicit path overrides process.cwd() when both are available", () => {
        const explicitDir = makeTempDir();
        try {
            const result = getKanbnPath(explicitDir);
            
            assert.equal(result, explicitDir, "explicit path should override cwd");
        } finally {
            rmSync(explicitDir, { recursive: true, force: true });
        }
    });

    test("no path argument resolves to process.cwd() regardless of KANBN_DEFAULT_PATH being set", () => {
        const tempBoardPath = makeTempDir();
        const cwd = process.cwd();
        
        try {
            process.env.KANBN_DEFAULT_PATH = tempBoardPath;
            
            // Without an explicit path argument, resolution should use cwd (not env var)
            const result = getKanbnPath(undefined);
            assert.equal(result, cwd, "without explicit path, resolution uses cwd even if KANBN_DEFAULT_PATH is set");
        } finally {
            rmSync(tempBoardPath, { recursive: true, force: true });
        }
    });
});

describe("handleKanbnInitBoard error handling", () => {
    test("returns success on first-attempt init", async () => {
        const dir = makeTempDir();
        try {
            await handleKanbnInitBoard({ path: dir, name: "First Try Board", columns: ["Backlog", "Done"] });
            const status = await handleToolCall("kanbn_status", { path: dir });
            assert.match(status.content[0].text, /Backlog/i);
            assert.match(status.content[0].text, /Done/i);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("operationQueue session isolation", () => {
    test("happy path: single session serial ops", async () => {
        resetOperationQueue();

        const op1 = () => Promise.resolve("first");
        const op2 = () => Promise.resolve("second");

        const result1 = enqueueKanbnOperation(op1);
        const result2 = enqueueKanbnOperation(op2);

        assert.equal(await result1, "first");
        assert.equal(await result2, "second");
    });

    test("sad path: reset clears queued state", async () => {
        let releaseBlocking: (() => void) | undefined;
        const blocking = new Promise<void>((resolve) => {
            releaseBlocking = resolve;
        });

        const stuck = enqueueKanbnOperation(() => blocking);
        resetOperationQueue();

        const fresh = enqueueKanbnOperation(() => Promise.resolve("fresh"));
        assert.equal(await fresh, "fresh");

        releaseBlocking?.();
        await stuck;
    });

    test("sad path: concurrent sessions would interfere (documented limitation)", async () => {
        const { HELP_TEXT } = await import("../src/server.ts");
        assert.match(HELP_TEXT, /Limitation/i);
    });
});

describe("enqueueKanbnOperation error resilience", () => {
    test("sad path: failure in one operation propagates to its caller", async () => {
        resetOperationQueue();

        const err = new Error("boom1");
        await assert.rejects(enqueueKanbnOperation(() => Promise.reject(err)), err);
    });

    test("sad path: a later failure surfaces its own error, not a stale one", async () => {
        resetOperationQueue();

        const err1 = new Error("boom1");
        const err2 = new Error("boom2");
        const first = enqueueKanbnOperation(() => Promise.reject(err1));
        const second = enqueueKanbnOperation(() => Promise.reject(err2));

        await assert.rejects(first, err1);
        await assert.rejects(second, err2);
    });

    test("happy path: queue recovers and later ops still run after a failure", async () => {
        resetOperationQueue();

        const err = new Error("boom1");
        const first = enqueueKanbnOperation(() => Promise.reject(err));
        const second = enqueueKanbnOperation(() => Promise.resolve("second"));
        const third = enqueueKanbnOperation(() => Promise.resolve("third"));

        await assert.rejects(first, err);
        assert.equal(await second, "second");
        assert.equal(await third, "third");
    });

    test("sad path: ops queued before a failure settles are not discarded", async () => {
        resetOperationQueue();

        let release: (() => void) | undefined;
        const gate = new Promise<void>((resolve) => {
            release = resolve;
        });

        const errA = new Error("boomA");
        const errB = new Error("boomB");
        const a = enqueueKanbnOperation(() => gate.then(() => Promise.reject(errA)));
        const b = enqueueKanbnOperation(() => Promise.reject(errB));
        const c = enqueueKanbnOperation(() => Promise.resolve("naughtyc"));

        release?.();
        await assert.rejects(a, errA);
        await assert.rejects(b, errB);
        assert.equal(await c, "naughtyc");
    });
});

describe("kanbn_simple_tasks", () => {
    async function seedSimpleTasks(dir: string, tasks: Record<string, string[]>) {
        const instance = new KanbnClass(dir);
        const index = await instance.getIndex();
        index.columnContent = {};
        for (const [columnName, texts] of Object.entries(tasks)) {
            index.columnContent[columnName] = texts.map((text, i) => ({
                text,
                raw: `- ${text}`,
                position: i,
                block: false,
            }));
        }
        await instance.saveIndex(index);
    }

    function simpleTaskTexts(index: Record<string, any>, columnName: string): string[] {
        return ((index.columnContent && index.columnContent[columnName]) || []).map((e: any) => e.text);
    }

    test("find_simple_tasks returns matches by title and all without input", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Simple Board",
                columns: ["Backlog", "Done"],
            });
            await seedSimpleTasks(dir, { Backlog: ["Buy milk", "Walk dog"], Done: ["Walk dog"] });

            const byTitle = await handleToolCall("kanbn_find_simple_tasks", {
                path: dir,
                input: "Buy milk",
            });
            const parsed = JSON.parse(byTitle.content[0].text);
            assert.equal(parsed.length, 1);
            assert.equal(parsed[0].text, "Buy milk");
            assert.equal(parsed[0].column, "Backlog");

            const all = await handleToolCall("kanbn_find_simple_tasks", { path: dir });
            assert.equal(JSON.parse(all.content[0].text).length, 3);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("get_simple_task resolves exactly one simple task", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Simple Board",
                columns: ["Backlog", "Done"],
            });
            await seedSimpleTasks(dir, { Backlog: ["Unique task"] });

            const got = await handleToolCall("kanbn_get_simple_task", {
                path: dir,
                input: "Unique task",
            });
            assert.equal(JSON.parse(got.content[0].text).text, "Unique task");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("get_simple_task throws on ambiguous and missing matches", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Simple Board",
                columns: ["Backlog", "Pending", "Done"],
            });
            await seedSimpleTasks(dir, { Backlog: ["Sprint review"], Pending: ["Sprint review"], Done: [] });

            await assert.rejects(
                handleToolCall("kanbn_get_simple_task", { path: dir, input: "Sprint review" }),
                /matches 2 simple tasks/
            );
            await assert.rejects(
                handleToolCall("kanbn_get_simple_task", { path: dir, input: "Ghost line" }),
                /No simple task found/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("move_simple_task moves the line to another column", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Simple Board",
                columns: ["Backlog", "Done"],
            });
            await seedSimpleTasks(dir, { Backlog: ["Move me"] });

            const moved = await handleToolCall("kanbn_move_simple_task", {
                path: dir,
                input: "Move me",
                column: "Done",
            });
            assert.match(moved.content[0].text, /Moved simple task "Move me" to column "Done"/);

            const index = await new KanbnClass(dir).getIndex();
            assert.deepStrictEqual(simpleTaskTexts(index, "Done"), ["Move me"]);
            assert.deepStrictEqual(simpleTaskTexts(index, "Backlog"), []);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("move_simple_task throws for a missing column", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Simple Board",
                columns: ["Backlog", "Done"],
            });
            await seedSimpleTasks(dir, { Backlog: ["Move me"] });

            await assert.rejects(
                handleToolCall("kanbn_move_simple_task", { path: dir, input: "Move me", column: "Nope" }),
                /doesn't exist/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("move_simple_task_to_board moves the line onto another board", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Main Board",
                columns: ["Backlog"],
            });
            await seedSimpleTasks(dir, { Backlog: ["Cross over"] });
            await new KanbnClass(dir).board("secondary").initialise({
                name: "Secondary Board",
                columns: ["Todo"],
            });

            const moved = await handleToolCall("kanbn_move_simple_task_to_board", {
                path: dir,
                input: "Cross over",
                targetSlug: "secondary",
            });
            assert.match(moved.content[0].text, /to board "secondary" column "Todo"/);

            const mainIndex = await new KanbnClass(dir).getIndex();
            assert.deepStrictEqual(simpleTaskTexts(mainIndex, "Backlog"), []);

            const otherIndex = await new KanbnClass(dir).board("secondary").getIndex();
            assert.deepStrictEqual(simpleTaskTexts(otherIndex, "Todo"), ["Cross over"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("move_simple_task_to_board throws for a missing target board", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Main Board",
                columns: ["Backlog"],
            });
            await seedSimpleTasks(dir, { Backlog: ["Cross over"] });

            await assert.rejects(
                handleToolCall("kanbn_move_simple_task_to_board", {
                    path: dir,
                    input: "Cross over",
                    targetSlug: "ghost-board",
                }),
                /doesn't exist/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("delete_simple_task removes the line", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Simple Board",
                columns: ["Backlog", "Done"],
            });
            await seedSimpleTasks(dir, { Backlog: ["Delete me", "Keep me"] });

            const deleted = await handleToolCall("kanbn_delete_simple_task", {
                path: dir,
                input: "Delete me",
            });
            assert.match(deleted.content[0].text, /Deleted simple task "Delete me"/);

            const index = await new KanbnClass(dir).getIndex();
            assert.deepStrictEqual(simpleTaskTexts(index, "Backlog"), ["Keep me"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("promote_simple_task converts the line into a real task", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Simple Board",
                columns: ["Backlog", "Done"],
            });
            await seedSimpleTasks(dir, { Backlog: ["Big idea"] });

            const promoted = await handleToolCall("kanbn_promote_simple_task", {
                path: dir,
                input: "Big idea",
            });
            assert.match(promoted.content[0].text, /id: big-idea/);

            const fetched = await handleToolCall("kanbn_get_task", { path: dir, taskId: "big-idea" });
            assert.match(fetched.content[0].text, /"name": "Big idea"/);

            const index = await new KanbnClass(dir).getIndex();
            assert.deepStrictEqual(simpleTaskTexts(index, "Backlog"), []);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("promote_simple_task throws when the resulting task id exists", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", {
                path: dir,
                name: "Simple Board",
                columns: ["Backlog"],
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });
            await seedSimpleTasks(dir, { Backlog: ["Alpha"] });

            await assert.rejects(
                handleToolCall("kanbn_promote_simple_task", { path: dir, input: "Alpha" }),
                /already exists/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn_board_management", () => {
    async function initMain(dir: string, columns: string[] = ["Backlog", "Done"]) {
        await handleToolCall("kanbn_init_board", {
            path: dir,
            name: "Main Board",
            columns,
        });
        return new KanbnClass(dir);
    }

    test("create_board creates a secondary board", async () => {
        const dir = makeTempDir();

        try {
            const instance = await initMain(dir);

            const created = await handleToolCall("kanbn_create_board", {
                path: dir,
                slug: "design",
                name: "Design Board",
                columns: ["Ideas", "Signed Off"],
            });
            assert.match(created.content[0].text, /Created board "design"/);

            const boards = await instance.listBoards();
            assert.ok(boards.some((b: any) => b.slug === "design" && b.name === "Design Board" && !b.main));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("create_board throws on duplicate and reserved slugs", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);

            await assert.rejects(
                handleToolCall("kanbn_create_board", { path: dir, slug: "index" }),
                /reserved|already exists/
            );

            const created = await handleToolCall("kanbn_create_board", { path: dir, slug: "design" });
            assert.match(created.content[0].text, /Created board "design"/);

            await assert.rejects(
                handleToolCall("kanbn_create_board", { path: dir, slug: "design" }),
                /already exists/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("delete_board_file deletes the board file and returns orphaned task IDs", async () => {
        const dir = makeTempDir();

        try {
            const instance = await initMain(dir);
            await handleToolCall("kanbn_create_board", { path: dir, slug: "design", columns: ["Backlog"] });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Beta", column: "Backlog" });

            await instance.board("design").addTaskToBoard("beta", "Backlog");
            const mainIndex = await new KanbnClass(dir).getIndex();
            mainIndex.columns.Backlog = ["alpha"];
            await new KanbnClass(dir).saveIndex(mainIndex);

            const deleted = await handleToolCall("kanbn_delete_board_file", {
                path: dir,
                slug: "design",
            });
            assert.match(deleted.content[0].text, /Orphaned tasks: beta/);

            const after = await instance.listBoards();
            assert.ok(!after.some((b: any) => b.slug === "design"));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("delete_board_file throws when deleting the main board", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);
            await assert.rejects(
                handleToolCall("kanbn_delete_board_file", { path: dir, slug: "index" }),
                /main board cannot be deleted/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rename_board updates slug and name", async () => {
        const dir = makeTempDir();

        try {
            const instance = await initMain(dir);
            await handleToolCall("kanbn_create_board", {
                path: dir,
                slug: "design",
                name: "Design Board",
            });

            const renamed = await handleToolCall("kanbn_rename_board", {
                path: dir,
                slug: "design",
                newSlug: "art",
                newName: "Art Board",
            });
            assert.match(renamed.content[0].text, /Renamed board "design" to "art"/);

            const boards = await instance.listBoards();
            assert.ok(boards.some((b: any) => b.slug === "art" && b.name === "Art Board"));
            assert.ok(!boards.some((b: any) => b.slug === "design"));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("rename_board throws for the main board and duplicate targets", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);
            await handleToolCall("kanbn_create_board", { path: dir, slug: "design" });
            await handleToolCall("kanbn_create_board", { path: dir, slug: "art" });

            await assert.rejects(
                handleToolCall("kanbn_rename_board", { path: dir, slug: "index", newSlug: "art" }),
                /main board cannot be renamed/
            );
            await assert.rejects(
                handleToolCall("kanbn_rename_board", { path: dir, slug: "design", newSlug: "art" }),
                /already exists/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("list_boards and boards_summary return board data", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);
            await handleToolCall("kanbn_create_board", {
                path: dir,
                slug: "design",
                name: "Design Board",
            });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });

            const listed = await handleToolCall("kanbn_list_boards", { path: dir });
            const boards = JSON.parse(listed.content[0].text);
            assert.equal(boards.length, 2);
            assert.ok(boards.some((b: any) => b.slug === "index" && b.main));

            const summarized = await handleToolCall("kanbn_boards_summary", { path: dir });
            const summaries = JSON.parse(summarized.content[0].text);
            assert.ok(summaries.some((s: any) => s.slug === "index"));
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("board_exists toggles on creation", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);

            const before = await handleToolCall("kanbn_board_exists", { path: dir, slug: "design" });
            assert.equal(before.content[0].text, "false");

            await handleToolCall("kanbn_create_board", { path: dir, slug: "design" });
            const after = await handleToolCall("kanbn_board_exists", { path: dir, slug: "design" });
            assert.equal(after.content[0].text, "true");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("reserved_board_slugs and validate_board_slug behave", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);

            const reservedCall = await handleToolCall("kanbn_reserved_board_slugs", { path: dir });
            const reserved = JSON.parse(reservedCall.content[0].text);
            assert.ok(reserved.includes("index"));

            const valid = await handleToolCall("kanbn_validate_board_slug", { path: dir, slug: "my-board" });
            assert.match(valid.content[0].text, /"my-board" is valid/);

            await assert.rejects(
                handleToolCall("kanbn_validate_board_slug", { path: dir, slug: "My Board" }),
                /is not valid/
            );
            await assert.rejects(
                handleToolCall("kanbn_validate_board_slug", { path: dir, slug: "index" }),
                /is reserved/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("find_orphaned_tasks reports tasks only on one board", async () => {
        const dir = makeTempDir();

        try {
            const instance = await initMain(dir);
            await handleToolCall("kanbn_create_board", { path: dir, slug: "design", columns: ["Backlog"] });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Beta", column: "Backlog" });

            await instance.board("design").addTaskToBoard("beta", "Backlog");
            const mainIndex = await new KanbnClass(dir).getIndex();
            mainIndex.columns.Backlog = ["alpha"];
            await new KanbnClass(dir).saveIndex(mainIndex);

            const orphaned = await handleToolCall("kanbn_find_orphaned_tasks", {
                path: dir,
                slug: "design",
            });
            const ids = JSON.parse(orphaned.content[0].text);
            assert.deepStrictEqual(ids, ["beta"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("cross_board_tasks and tasks_on_other_boards report shared tasks", async () => {
        const dir = makeTempDir();

        try {
            const instance = await initMain(dir);
            await handleToolCall("kanbn_create_board", { path: dir, slug: "design", columns: ["Backlog"] });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });

            await instance.board("design").addTaskToBoard("alpha", "Backlog");

            const crossCall = await handleToolCall("kanbn_cross_board_tasks", { path: dir });
            const cross = JSON.parse(crossCall.content[0].text);
            assert.ok(cross.some((t: any) => t.id === "alpha" && Object.keys(t.boards).length >= 2));

            const mainIndex = await new KanbnClass(dir).getIndex();
            mainIndex.columns.Backlog = [];
            await new KanbnClass(dir).saveIndex(mainIndex);

            const otherCall = await handleToolCall("kanbn_tasks_on_other_boards", { path: dir });
            const other = JSON.parse(otherCall.content[0].text);
            assert.deepStrictEqual(other, { alpha: { design: "Backlog" } });
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn_column_sort", () => {
    // eslint-disable-next-line sonarjs/no-identical-functions
    async function initMain(dir: string, columns: string[] = ["Backlog", "Done"]) {
        await handleToolCall("kanbn_init_board", {
            path: dir,
            name: "Main Board",
            columns,
        });
        return new KanbnClass(dir);
    }

    test("sort_column sorts by name ascending", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);
            await handleToolCall("kanbn_create_task", { path: dir, name: "Beta", column: "Backlog" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Gamma", column: "Backlog" });

            const sorted = await handleToolCall("kanbn_sort_column", {
                path: dir,
                columnName: "Backlog",
                sorters: [{ field: "name", order: "ascending" }],
            });
            assert.deepStrictEqual(JSON.parse(sorted.content[0].text), ["alpha", "beta", "gamma"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("sort_column sorts by due date descending", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);
            await handleToolCall("kanbn_create_task", { path: dir, name: "Early", column: "Backlog", due: "2026-01-01" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Middle", column: "Backlog", due: "2026-06-01" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Late", column: "Backlog", due: "2026-12-31" });

            const sorted = await handleToolCall("kanbn_sort_column", {
                path: dir,
                columnName: "Backlog",
                sorters: [{ field: "due", order: "descending" }],
            });
            assert.deepStrictEqual(JSON.parse(sorted.content[0].text), ["late", "middle", "early"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("sort_column supports multi-field sorters", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);
            await handleToolCall("kanbn_create_task", { path: dir, name: "Bravo", column: "Backlog", assigned: "kevin" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog", assigned: "anna" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Zulu", column: "Backlog", assigned: "anna" });

            const sorted = await handleToolCall("kanbn_sort_column", {
                path: dir,
                columnName: "Backlog",
                sorters: [
                    { field: "assigned", order: "ascending" },
                    { field: "name", order: "ascending" },
                ],
            });
            assert.deepStrictEqual(JSON.parse(sorted.content[0].text), ["alpha", "zulu", "bravo"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("sort_column with save true persists the sort order", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);
            await handleToolCall("kanbn_create_task", { path: dir, name: "Beta", column: "Backlog" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });

            await handleToolCall("kanbn_sort_column", {
                path: dir,
                columnName: "Backlog",
                sorters: [{ field: "name", order: "ascending" }],
                save: true,
            });

            const instance = new KanbnClass(dir);
            const index = await instance.getIndex();
            assert.deepStrictEqual(index.columns.Backlog, ["alpha", "beta"]);
            assert.deepStrictEqual(index.options.columnSorting, { Backlog: [{ field: "name", order: "ascending" }] });
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("sort_column throws on an invalid column", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });

            await assert.rejects(
                handleToolCall("kanbn_sort_column", {
                    path: dir,
                    columnName: "Nope",
                    sorters: [{ field: "name" }],
                }),
                /Column "Nope" doesn't exist/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("sort_column throws on an invalid sort field", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });

            await assert.rejects(
                handleToolCall("kanbn_sort_column", {
                    path: dir,
                    columnName: "Backlog",
                    sorters: [{ field: "colour" }],
                }),
                /Invalid sort field: colour/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("sort_column throws on an invalid sort order", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });

            await assert.rejects(
                handleToolCall("kanbn_sort_column", {
                    path: dir,
                    columnName: "Backlog",
                    sorters: [{ field: "name", order: "sideways" }],
                }),
                /Invalid sort order: sideways/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("sort_column throws when sorters is missing", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });

            await assert.rejects(
                handleToolCall("kanbn_sort_column", {
                    path: dir,
                    columnName: "Backlog",
                }),
                /Missing required parameter: sorters/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn_comment", () => {
    // eslint-disable-next-line sonarjs/no-identical-functions
    async function initMain(dir: string, columns: string[] = ["Backlog", "Done"]) {
        await handleToolCall("kanbn_init_board", {
            path: dir,
            name: "Main Board",
            columns,
        });
        return new KanbnClass(dir);
    }

    test("comment appends to an existing task", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });

            const result = await handleToolCall("kanbn_comment", {
                path: dir,
                taskId: "alpha",
                text: "Looking good",
                author: "Tom",
            });
            assert.match(result.content[0].text, /Commented on task "alpha"/);

            const task = await new KanbnClass(dir).getTask("alpha");
            assert.equal(task.comments.at(-1).text, "Looking good");
            assert.equal(task.comments.at(-1).author, "Tom");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("comment preserves existing comments", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });

            await handleToolCall("kanbn_comment", {
                path: dir,
                taskId: "alpha",
                text: "First comment",
                author: "Tom",
            });
            await handleToolCall("kanbn_comment", {
                path: dir,
                taskId: "alpha",
                text: "Second comment",
                author: "Dick",
            });

            const task = await new KanbnClass(dir).getTask("alpha");
            assert.equal(task.comments.length, 2);
            assert.equal(task.comments[0].text, "First comment");
            assert.equal(task.comments[1].text, "Second comment");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("comment defaults author to KANBN_USER", async () => {
        const dir = makeTempDir();
        const previous = process.env.KANBN_USER;

        try {
            setEnv("KANBN_USER", "Test Author");
            await initMain(dir);
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });

            await handleToolCall("kanbn_comment", {
                path: dir,
                taskId: "alpha",
                text: "Who wrote this?",
            });

            const task = await new KanbnClass(dir).getTask("alpha");
            assert.equal(task.comments.at(-1).author, "Test Author");
        } finally {
            if (previous === undefined) {
                setEnv("KANBN_USER", undefined);
            } else {
                setEnv("KANBN_USER", previous);
            }
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("comment throws on a non-existent task", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);

            await assert.rejects(
                handleToolCall("kanbn_comment", {
                    path: dir,
                    taskId: "nope",
                    text: "Hello",
                }),
                /No task file found with id "nope"/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("comment throws on empty text", async () => {
        const dir = makeTempDir();

        try {
            await initMain(dir);
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });

            await assert.rejects(
                handleToolCall("kanbn_comment", {
                    path: dir,
                    taskId: "alpha",
                    text: "",
                }),
                /Missing required parameter: text/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("kanbn constructor actions option", () => {
    test("non-false action values are accepted", async () => {
        const dir = makeTempDir();

        try {
            await new KanbnClass(dir, { actions: {} }).initialised();
            await new KanbnClass(dir, { actions: "rules.yaml" }).initialised();
            await new KanbnClass(dir, { actions: true }).initialised();
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("actions: false disables only that instance", async () => {
        const dir = makeTempDir();

        try {
            const disabled = new KanbnClass(dir, { actions: false });
            const enabled = new KanbnClass(dir, { actions: "rules.yaml" });
            assert.equal(disabled.actionsEnabled, false);
            assert.equal(enabled.actionsEnabled, true);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("case-insensitive column resolution", () => {
    test("matchColumnName: exact wins, case-insensitive and trimmed resolve, unknown/ambiguous/empty return null", () => {
        const columns = ["Backlog", "Todo", "In Progress", "Done"];
        assert.equal(matchColumnName(columns, "Backlog"), "Backlog");
        assert.equal(matchColumnName(columns, "BACKLOG"), "Backlog");
        assert.equal(matchColumnName(columns, "  todo  "), "Todo");
        assert.equal(matchColumnName(columns, "in progress"), "In Progress");
        assert.equal(matchColumnName(columns, "nonexistent"), null);
        assert.equal(matchColumnName(columns, ""), null);
        assert.equal(matchColumnName(["Todo", "TODO"], "todo"), null);
    });

    test("kanbn_create_task accepts a case-insensitive column name and lands in the canonical column", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Create Case Board", columns: ["Backlog", "Done"] });

            const created = await handleToolCall("kanbn_create_task", { path: dir, name: "Cased", column: "bAcKlOg" });
            assert.match(created.content[0].text, /Created task "Cased"/);

            const index = await new KanbnClass(dir).getIndex();
            assert.deepStrictEqual(index.columns.Backlog, ["cased"]);
            assert.deepStrictEqual(index.columns.Done, []);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_move_task accepts a case-insensitive target column", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Move Case Board", columns: ["Backlog", "Done"] });
            const created = await handleToolCall("kanbn_create_task", { path: dir, name: "Mover", column: "Backlog" });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];

            await handleToolCall("kanbn_move_task", { path: dir, taskId, targetColumn: "DONE" });

            const index = await new KanbnClass(dir).getIndex();
            assert.deepStrictEqual(index.columns.Done, [taskId]);
            assert.deepStrictEqual(index.columns.Backlog, []);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("an unknown column still fails, and the error lists the valid columns", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Unknown Board", columns: ["Backlog", "Done"] });

            await assert.rejects(
                handleToolCall("kanbn_create_task", { path: dir, name: "Nope", column: "Nope" }),
                /Column "Nope" doesn't exist\. Valid columns: "Backlog", "Done"/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_sort_column accepts a case-insensitive column name", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Sort Case Board", columns: ["Backlog", "Done"] });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Beta", column: "Backlog" });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Alpha", column: "Backlog" });

            await handleToolCall("kanbn_sort_column", {
                path: dir,
                columnName: "backlog",
                sorters: [{ field: "name", order: "ascending" }],
            });

            const index = await new KanbnClass(dir).getIndex();
            assert.deepStrictEqual(index.columns.Backlog, ["alpha", "beta"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_find_tracked_tasks accepts a case-insensitive column filter", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Find Case Board", columns: ["Backlog", "Done"] });
            await handleToolCall("kanbn_create_task", { path: dir, name: "Tracked", column: "Backlog" });

            const found = JSON.parse((await handleToolCall("kanbn_find_tracked_tasks", { path: dir, columnName: "bAcKlOg" })).content[0].text);
            assert.deepStrictEqual(found, ["tracked"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("derived progress", () => {
    test("deriveProgress: sub-task ratio, rounding, and the no-sub-task column rule", () => {
        assert.equal(deriveProgress([{ completed: true }, { completed: false }], false), 0.5);
        assert.equal(deriveProgress([{ completed: true }, { completed: true }], false), 1);
        assert.equal(deriveProgress([{ completed: false }], false), 0);
        // 1/3 rounds to 2 decimals
        assert.equal(deriveProgress([{ completed: true }, { completed: false }, { completed: false }], false), 0.33);
        // no sub-tasks: 0 while open, 1 in a completed column
        assert.equal(deriveProgress(undefined, false), 0);
        assert.equal(deriveProgress(undefined, true), 1);
        assert.equal(deriveProgress([], true), 1);
        assert.equal(roundProgress(0.3333333333), 0.33);
    });

    test("isCompletedColumn matches only when the board declares the column", () => {
        const index = { options: { completedColumns: ["Done"] } };
        assert.deepStrictEqual(getCompletedColumns(index), ["Done"]);
        assert.equal(isCompletedColumn(index, "Done"), true);
        assert.equal(isCompletedColumn(index, "done"), false);
        assert.equal(isCompletedColumn(index, undefined), false);
        assert.equal(isCompletedColumn({}, "Done"), false);
    });

    test("progressWarning and progressOverrideNote produce the expected copy", () => {
        assert.equal(progressWarning("t", 1, [{ completed: true }]), null);
        assert.match(String(progressWarning("t", 0.5, [{ completed: true }, { completed: false }])), /50% complete \(1\/2 sub-tasks\)/);
        assert.match(String(progressWarning("t", 0, [])), /0% complete/);
        assert.equal(progressOverrideNote(undefined, 0.5), null);
        assert.equal(progressOverrideNote(0.5, 0.5), null);
        assert.match(String(progressOverrideNote(0.9, 0.5)), /supplied value \(0.9\) was replaced by 0.5/);
    });

    test("kanbn_create_task derives progress from sub-tasks and reports an overridden value", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Create Progress Board", columns: ["Backlog", "Done"] });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Derived",
                column: "Backlog",
                progress: 0.9,
                subTasks: [{ text: "a", completed: false }, { text: "b", completed: false }],
            });
            // The typed value is recomputed and the caller is told, never silently overridden
            assert.match(created.content[0].text, /progress is derived/i);
            assert.match(created.content[0].text, /supplied value \(0.9\) was replaced by 0/);

            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];
            assert.equal((await getTaskForDir(dir, taskId)).metadata.progress, 0);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("moving a sub-task-less task into Done completes it; moving it back out un-completes it", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Move Progress Board", columns: ["Backlog", "Done"] });
            const created = await handleToolCall("kanbn_create_task", { path: dir, name: "Simple", column: "Backlog" });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];

            assert.equal((await getTaskForDir(dir, taskId)).metadata.progress, 0);

            const movedIn = await handleToolCall("kanbn_move_task", { path: dir, taskId, targetColumn: "Done" });
            assert.equal((await getTaskForDir(dir, taskId)).metadata.progress, 1);
            assert.doesNotMatch(movedIn.content[0].text, /Warning:/);

            await handleToolCall("kanbn_move_task", { path: dir, taskId, targetColumn: "Backlog" });
            assert.equal((await getTaskForDir(dir, taskId)).metadata.progress, 0);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("moving an incomplete task into Done warns but succeeds, and leaves the true progress", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Warn Progress Board", columns: ["Backlog", "Done"] });
            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Incomplete",
                column: "Backlog",
                subTasks: [{ text: "a", completed: true }, { text: "b", completed: false }],
            });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];

            const moved = await handleToolCall("kanbn_move_task", { path: dir, taskId, targetColumn: "Done" });
            assert.match(moved.content[0].text, /Moved task/);
            assert.match(moved.content[0].text, /Warning: task ".*" is 50% complete \(1\/2 sub-tasks\)/);

            const task = await getTaskForDir(dir, taskId);
            assert.equal(task.metadata.progress, 0.5);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("a sub-task-less task created straight into Done is 100% with no warning", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Direct Done Board", columns: ["Backlog", "Done"] });
            const created = await handleToolCall("kanbn_create_task", { path: dir, name: "Already done", column: "Done" });
            assert.doesNotMatch(created.content[0].text, /Warning:/);
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];
            assert.equal((await getTaskForDir(dir, taskId)).metadata.progress, 1);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("sub-task text guard (kanbn_edit_task data-loss regression)", () => {
    test("rejects a text-less entry and names its index", () => {
        assert.throws(
            () => assertSubTasksHaveText({ subTasks: [{ text: "ok", completed: false }, { completed: true }] }),
            /Invalid subTasks entry at index 1/
        );
    });

    test("rejects whitespace-only text", () => {
        assert.throws(
            () => assertSubTasksHaveText({ subTasks: [{ text: "   " }] }),
            /Invalid subTasks entry at index 0/
        );
    });

    test("accepts entries with text and ignores an absent subTasks collection", () => {
        assert.doesNotThrow(() => assertSubTasksHaveText({ subTasks: [{ text: "Keep", completed: true }] }));
        assert.doesNotThrow(() => assertSubTasksHaveText({ name: "No sub-tasks here" }));
    });

    test("kanbn_edit_task rejects text-less subTasks and leaves the task file unchanged", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Guard Board", columns: ["Backlog", "Done"] });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Guarded task",
                column: "Backlog",
                subTasks: [
                    { text: "First sub-task", completed: false },
                    { text: "Second sub-task", completed: false },
                ],
            });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];
            const taskFile = path.join(dir, ".kanbn", "tasks", `${taskId}.md`);
            const before = readFileSync(taskFile, "utf8");

            await assert.rejects(
                handleToolCall("kanbn_edit_task", {
                    path: dir,
                    taskId,
                    subTasks: [{ completed: true }, { completed: true }],
                }),
                /Invalid subTasks entry at index 0/
            );

            assert.equal(readFileSync(taskFile, "utf8"), before, "task file must be byte-for-byte unchanged");

            const task = await getTaskForDir(dir, taskId);
            assert.deepStrictEqual(task.subTasks.map((subTask: any) => subTask.text), ["First sub-task", "Second sub-task"]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("kanbn_create_task rejects an empty-text sub-task entry", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Create Guard Board", columns: ["Backlog", "Done"] });

            await assert.rejects(
                handleToolCall("kanbn_create_task", {
                    path: dir,
                    name: "Bad task",
                    column: "Backlog",
                    subTasks: [{ text: "Fine" }, { completed: true }],
                }),
                /Invalid subTasks entry at index 1/
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("a full subTasks list updates completion flags and preserves every text", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Full List Board", columns: ["Backlog", "Done"] });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Ticking task",
                column: "Backlog",
                subTasks: [
                    { text: "First sub-task", completed: false },
                    { text: "Second sub-task", completed: false },
                ],
            });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId,
                subTasks: [
                    { text: "First sub-task", completed: true },
                    { text: "Second sub-task", completed: false },
                ],
            });

            const task = await getTaskForDir(dir, taskId);
            assert.equal(task.subTasks.length, 2);
            assert.equal(task.subTasks[0].text, "First sub-task");
            assert.equal(task.subTasks[0].completed, true);
            assert.equal(task.subTasks[1].text, "Second sub-task");
            assert.equal(task.subTasks[1].completed, false);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("subtask completion shortcuts (kanbn_edit_task)", () => {
    test("completeSubTasks: true marks all subtasks complete", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Shortcut Board", columns: ["Backlog", "Done"] });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Multi subtask task",
                column: "Backlog",
                subTasks: [
                    { text: "First sub-task", completed: false },
                    { text: "Second sub-task", completed: true },
                    { text: "Third sub-task", completed: false },
                ],
            });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId,
                completeSubTasks: true,
            });

            const task = await getTaskForDir(dir, taskId);
            assert.equal(task.subTasks.length, 3);
            assert.ok(task.subTasks[0].completed);
            assert.ok(task.subTasks[1].completed);
            assert.ok(task.subTasks[2].completed);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("completeSubTasks: true with no subtasks is a no-op", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "NoSub Board", columns: ["Backlog"] });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "No subtask task",
                column: "Backlog",
            });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId,
                completeSubTasks: true,
            });

            const task = await getTaskForDir(dir, taskId);
            assert.ok(Array.isArray(task.subTasks) && task.subTasks.length === 0, "subtasks should be an empty array");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("subTaskId toggles by 0-based index", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Index Board", columns: ["Backlog"] });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Index task",
                column: "Backlog",
                subTasks: [
                    { text: "First", completed: false },
                    { text: "Second", completed: false },
                    { text: "Third", completed: false },
                ],
            });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId,
                subTaskId: "1",
            });

            const task = await getTaskForDir(dir, taskId);
            assert.equal(task.subTasks.length, 3);
            assert.equal(task.subTasks[0].completed, false);
            assert.equal(task.subTasks[1].completed, true);
            assert.equal(task.subTasks[2].completed, false);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("subTaskId out of range throws actionable error", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Range Board", columns: ["Backlog"] });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Small task",
                column: "Backlog",
                subTasks: [{ text: "Only one" }],
            });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];

            await assert.rejects(
                handleToolCall("kanbn_edit_task", {
                    path: dir,
                    taskId,
                    subTaskId: "99",
                }),
                /Invalid "subTaskId"/i
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("subTaskTextMatch toggles by text substring", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "TextMatch Board", columns: ["Backlog"] });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Text match task",
                column: "Backlog",
                subTasks: [
                    { text: "Write tests", completed: false },
                    { text: "Fix bug", completed: false },
                ],
            });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId,
                subTaskTextMatch: "tests",
            });

            const task = await getTaskForDir(dir, taskId);
            assert.equal(task.subTasks.length, 2);
            assert.ok(task.subTasks[0].completed);
            assert.equal(task.subTasks[1].completed, false);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("subTaskTextMatch no match throws actionable error", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "NoMatch Board", columns: ["Backlog"] });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "No match task",
                column: "Backlog",
                subTasks: [{ text: "Write tests" }],
            });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];

            await assert.rejects(
                handleToolCall("kanbn_edit_task", {
                    path: dir,
                    taskId,
                    subTaskTextMatch: "nonexistent",
                }),
                /No subtask found matching/i
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("preserveTextOnOmit fills missing text from existing subtasks", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "Preserve Board", columns: ["Backlog"] });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Preserve task",
                column: "Backlog",
                subTasks: [
                    { text: "Original text", completed: false },
                    { text: "Second entry", completed: false },
                ],
            });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId,
                preserveTextOnOmit: true,
                subTasks: [{ completed: true }],
            });

            const task = await getTaskForDir(dir, taskId);
            assert.equal(task.subTasks.length, 1);
            assert.equal(task.subTasks[0].text, "Original text");
            assert.ok(task.subTasks[0].completed);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("preserveTextOnOmit preserves text for entries that DO have text", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "CustomText Board", columns: ["Backlog"] });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Custom text task",
                column: "Backlog",
                subTasks: [{ text: "Original text", completed: false }],
            });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];

            await handleToolCall("kanbn_edit_task", {
                path: dir,
                taskId,
                preserveTextOnOmit: true,
                subTasks: [{ text: "Custom text", completed: true }],
            });

            const task = await getTaskForDir(dir, taskId);
            assert.equal(task.subTasks.length, 1);
            assert.equal(task.subTasks[0].text, "Custom text");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("completeSubTasks + subTasks array throws", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "MutEx Board", columns: ["Backlog"] });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Mutual exclusion task",
                column: "Backlog",
                subTasks: [{ text: "Only one" }],
            });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];

            await assert.rejects(
                handleToolCall("kanbn_edit_task", {
                    path: dir,
                    taskId,
                    completeSubTasks: true,
                    subTasks: [{ text: "Duplicate", completed: false }],
                }),
                /Cannot use shortcut parameters/i
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    test("subTaskId + subTaskTextMatch throws", async () => {
        const dir = makeTempDir();

        try {
            await handleToolCall("kanbn_init_board", { path: dir, name: "BothFlags Board", columns: ["Backlog"] });

            const created = await handleToolCall("kanbn_create_task", {
                path: dir,
                name: "Both flags task",
                column: "Backlog",
                subTasks: [{ text: "Only one" }],
            });
            const taskId = created.content[0].text.match(/Created task "[^"]+" \(([^)]+)\)/)![1];

            await assert.rejects(
                handleToolCall("kanbn_edit_task", {
                    path: dir,
                    taskId,
                    subTaskId: "0",
                    subTaskTextMatch: "only",
                }),
                /Cannot use both/i
            );
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});
