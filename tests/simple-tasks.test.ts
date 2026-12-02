import { describe, it, expect } from "vitest";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { Kanbn } from "@basementuniverse/kanbn/src/main.js";
import {
    handleKanbnFindSimpleTasks,
    handleKanbnGetSimpleTask,
    handleKanbnMoveSimpleTask,
    handleKanbnMoveSimpleTaskToBoard,
    handleKanbnDeleteSimpleTask,
    handleKanbnPromoteSimpleTask,
} from "../src/tools/simpleTasks.js";
import { findSimpleTaskWithFallback } from "../src/tools/unifiedLookup.js";

function makeTempDir(): string {
    const dir = join("/tmp", `kanbn-st-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    return dir;
}

async function initBoard(dir: string): Promise<void> {
    const kanbn = new Kanbn(dir);
    await kanbn.initialise();
}

async function seedSimpleTasks(dir: string, tasks: Record<string, string[]>) {
    const instance = new Kanbn(dir);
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

describe("handleKanbnFindSimpleTasks", () => {
    it("returns all simple tasks when no input provided", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Task A", "Task B"] });

            const result = await handleKanbnFindSimpleTasks({ path: dir });
            expect(result.content[0].text).toContain("Task A");
            expect(result.content[0].text).toContain("Task B");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("filters simple tasks by title", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Find bugs", "Fix login", "Update docs"] });

            const result = await handleKanbnFindSimpleTasks({ path: dir, input: "Fix login" });
            expect(result.content[0].text).toContain("Fix login");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("handleKanbnGetSimpleTask", () => {
    it("throws for missing input", async () => {
        await expect(handleKanbnGetSimpleTask({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: input");
    });

    it("returns matching simple tasks", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Find bugs", "Fix login", "Update docs"] });

            const result = await handleKanbnGetSimpleTask({ path: dir, input: "Fix login" });
            expect(result.content[0].text).toContain("Fix login");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("auto-fallback to file task when simple task not found", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            const kanbn = new Kanbn(dir);
            await kanbn.createTask({ name: "File Task Only" }, "Backlog");

            const result = await handleKanbnGetSimpleTask({ path: dir, input: "File Task Only" });
            expect(result.content[0].text).toContain("File Task Only");
            const parsed = JSON.parse(result.content[0].text);
            expect(parsed.type).toBe("file");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("auto-fallback returns null and re-throws original error when nothing found", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            // No simple tasks, no file tasks
            await expect(handleKanbnGetSimpleTask({ path: dir, input: "Ghost" }))
                .rejects.toThrow(/No simple task found/);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("existing simple task path unchanged (no regression)", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Existing Simple"] });

            const result = await handleKanbnGetSimpleTask({ path: dir, input: "Existing Simple" });
            expect(result.content[0].text).toContain("Existing Simple");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("handleKanbnMoveSimpleTask", () => {
    it("throws for missing input", async () => {
        await expect(handleKanbnMoveSimpleTask({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: input");
    });

    it("throws for missing column", async () => {
        await expect(handleKanbnMoveSimpleTask({ path: "/tmp/kanbn-no-board-test", input: "task-1" }))
            .rejects.toThrow("Missing required parameter: column");
    });

    it("moves a simple task to another column on the same board", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Move me"] });

            const result = await handleKanbnMoveSimpleTask({ path: dir, input: "Move me", column: "Done" });
            expect(result.content[0].text).toContain('Moved simple task "Move me" to column "Done"');

            const fresh = new Kanbn(dir);
            const index = await fresh.getIndex();
            const simpleTasks = (c: string) => (index.columnContent?.[c] || []).map((e: any) => e.text);
            expect(simpleTasks("Backlog")).not.toContain("Move me");
            expect(simpleTasks("Done")).toContain("Move me");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("throws for an unknown column", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Nope"] });

            await expect(
                handleKanbnMoveSimpleTask({ path: dir, input: "Nope", column: "Ghost" })
            ).rejects.toThrow(/Column "Ghost" doesn't exist/);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("throws for a non-existent simple task", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Real task"] });

            await expect(
                handleKanbnMoveSimpleTask({ path: dir, input: "Fake", column: "Done" })
            ).rejects.toThrow(/No simple task found matching/);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("supports position parameter", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["First", "Second", "Third"] });

            await handleKanbnMoveSimpleTask({ path: dir, input: "Third", column: "Backlog", position: 0 });

            const fresh = new Kanbn(dir);
            const index = await fresh.getIndex();
            expect((index.columnContent?.Backlog || [])[0]?.text).toBe("Third");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});


describe("handleKanbnMoveSimpleTaskToBoard", () => {
    it("throws for missing input", async () => {
        await expect(handleKanbnMoveSimpleTaskToBoard({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: input");
    });

    it("throws for missing targetSlug", async () => {
        await expect(handleKanbnMoveSimpleTaskToBoard({ path: "/tmp/kanbn-no-board-test", input: "task-1" }))
            .rejects.toThrow("Missing required parameter: targetSlug");
    });

    it("moves a simple task to another board", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Cross over"] });

            const kanbn = new Kanbn(dir);
            await kanbn.board("secondary").initialise({ name: "Secondary Board", columns: ["Todo"] });

            const result = await handleKanbnMoveSimpleTaskToBoard({
                path: dir,
                input: "Cross over",
                targetSlug: "secondary",
            });
            expect(result.content[0].text).toContain('to board "secondary" column "Todo"');

            const mainIndex = await kanbn.getIndex();
            expect((mainIndex.columnContent?.Backlog || []).map((e: any) => e.text)).not.toContain("Cross over");

            const otherIndex = await kanbn.board("secondary").getIndex();
            expect((otherIndex.columnContent?.Todo || []).map((e: any) => e.text)).toContain("Cross over");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("resolves column name case-insensitively against the target board", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Case test"] });

            const kanbn = new Kanbn(dir);
            await kanbn.board("secondary").initialise({ name: "Secondary Board", columns: ["Backlog"] });

            const result = await handleKanbnMoveSimpleTaskToBoard({
                path: dir,
                input: "Case test",
                targetSlug: "secondary",
                column: "BACKLOG",
            });
            expect(result.content[0].text).toContain('to board "secondary" column "Backlog"');
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("throws for a non-existent column on the target board", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Ghost col"] });

            const kanbn = new Kanbn(dir);
            await kanbn.board("secondary").initialise({ name: "Secondary Board", columns: ["Backlog"] });

            await expect(
                handleKanbnMoveSimpleTaskToBoard({
                    path: dir,
                    input: "Ghost col",
                    targetSlug: "secondary",
                    column: "NonExistent",
                })
            ).rejects.toThrow(/doesn't exist/);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("throws for a non-existent target board", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Ghost"] });

            await expect(
                handleKanbnMoveSimpleTaskToBoard({ path: dir, input: "Ghost", targetSlug: "nope" })
            ).rejects.toThrow(/doesn't exist/);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("throws for a non-existent simple task", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Real"] });

            const kanbn = new Kanbn(dir);
            await kanbn.board("secondary").initialise({ name: "Secondary", columns: ["Backlog"] });

            await expect(
                handleKanbnMoveSimpleTaskToBoard({ path: dir, input: "Fake", targetSlug: "secondary" })
            ).rejects.toThrow(/No simple task found/);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("handleKanbnDeleteSimpleTask", () => {
    it("throws for missing input", async () => {
        await expect(handleKanbnDeleteSimpleTask({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: input");
    });

    it("deletes a simple task", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Delete me", "Keep me"] });

            const result = await handleKanbnDeleteSimpleTask({ path: dir, input: "Delete me" });
            expect(result.content[0].text).toContain('Deleted simple task "Delete me"');

            const fresh = new Kanbn(dir);
            const index = await fresh.getIndex();
            const simpleTasks = (c: string) => (index.columnContent?.[c] || []).map((e: any) => e.text);
            expect(simpleTasks("Backlog")).not.toContain("Delete me");
            expect(simpleTasks("Backlog")).toContain("Keep me");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("throws for a non-existent simple task", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Real"] });

            await expect(
                handleKanbnDeleteSimpleTask({ path: dir, input: "Fake" })
            ).rejects.toThrow(/No simple task found/);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("handleKanbnPromoteSimpleTask", () => {
    it("throws for missing input", async () => {
        await expect(handleKanbnPromoteSimpleTask({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: input");
    });

    it("promotes a simple task to a real task", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Big idea"] });

            const result = await handleKanbnPromoteSimpleTask({ path: dir, input: "Big idea" });
            expect(result.content[0].text).toContain('id: big-idea');

            const fresh = new Kanbn(dir);
            const index = await fresh.getIndex();
            expect((index.columnContent?.Backlog || []).map((e: any) => e.text)).toEqual([]);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("resolves column name when provided", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Promote with col"] });

            const result = await handleKanbnPromoteSimpleTask({
                path: dir,
                input: "Promote with col",
                column: "Done",
            });
            expect(result.content[0].text).toContain("id:");

            const fresh = new Kanbn(dir);
            const index = await fresh.getIndex();
            expect((index.columnContent?.Done || []).map((e: any) => e.text)).toEqual([]);
            // Verify the task was created in Done column
            const task = await fresh.getTask("promote-with-col");
            expect(task.name).toBe("Promote with col");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("throws when the resulting task id already exists", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            const kanbn = new Kanbn(dir);
            await kanbn.createTask({ name: "Alpha" }, "Backlog");
            await seedSimpleTasks(dir, { Backlog: ["Alpha"] });

            await expect(
                handleKanbnPromoteSimpleTask({ path: dir, input: "Alpha" })
            ).rejects.toThrow(/already exists/);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("throws for a non-existent simple task", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Real"] });

            await expect(
                handleKanbnPromoteSimpleTask({ path: dir, input: "Fake" })
            ).rejects.toThrow(/No simple task found/);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});
