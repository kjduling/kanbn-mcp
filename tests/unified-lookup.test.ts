import { describe, it, expect } from "vitest";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { Kanbn } from "@basementuniverse/kanbn/src/main.js";
import {
    handleKanbnFindTaskByName,
    findSimpleTaskWithFallback,
} from "../src/tools/unifiedLookup.js";

function makeTempDir(): string {
    const dir = join("/tmp", `kanbn-unified-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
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

describe("findSimpleTaskWithFallback", () => {
    it("returns a simple task when found via findSimpleTasks", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Find me", "Other task"] });

            const instance = new Kanbn(dir);
            const result = await findSimpleTaskWithFallback(instance, "Find me");

            expect(result).not.toBeNull();
            expect(result!.type).toBe("simple");
            expect(result!.name).toBe("Find me");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("falls back to file task when no simple task matches", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            const kanbn = new Kanbn(dir);
            await kanbn.createTask({ name: "File Task" }, "Backlog");

            const instance = new Kanbn(dir);
            const result = await findSimpleTaskWithFallback(instance, "File Task");

            expect(result).not.toBeNull();
            expect(result!.type).toBe("file");
            expect(result!.name).toBe("File Task");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("returns null when neither simple nor file task matches", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Something else"] });

            const instance = new Kanbn(dir);
            const result = await findSimpleTaskWithFallback(instance, "No Match Here");

            expect(result).toBeNull();
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("prefers simple task when both types exist with same name", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            // Create a file task first
            const kanbn = new Kanbn(dir);
            await kanbn.createTask({ name: "Duplicate Name" }, "Backlog");
            // Then seed a simple task with the same name
            await seedSimpleTasks(dir, { Todo: ["Duplicate Name"] });

            const instance = new Kanbn(dir);
            const result = await findSimpleTaskWithFallback(instance, "Duplicate Name");

            expect(result).not.toBeNull();
            expect(result!.type).toBe("simple");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("handleKanbnFindTaskByName", () => {
    it("throws for missing input", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await expect(handleKanbnFindTaskByName({ path: dir }))
                .rejects.toThrow("Missing or empty");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("throws for empty input", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await expect(handleKanbnFindTaskByName({ path: dir, input: "" }))
                .rejects.toThrow("Missing or empty");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("finds a simple task by name", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Find me", "Other task"] });

            const result = await handleKanbnFindTaskByName({ path: dir, input: "Find me" });
            const parsed = JSON.parse(result.content[0].text);

            expect(parsed.type).toBe("simple");
            expect(parsed.name).toBe("Find me");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("finds a file task by name", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            const kanbn = new Kanbn(dir);
            await kanbn.createTask({ name: "File Task" }, "Backlog");

            const result = await handleKanbnFindTaskByName({ path: dir, input: "File Task" });
            const parsed = JSON.parse(result.content[0].text);

            expect(parsed.type).toBe("file");
            expect(parsed.name).toBe("File Task");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("throws when no task matches", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            await seedSimpleTasks(dir, { Backlog: ["Existing task"] });

            await expect(handleKanbnFindTaskByName({ path: dir, input: "Nope" }))
                .rejects.toThrow("No task found matching");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("returns candidates when multiple tasks match", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            const kanbn = new Kanbn(dir);
            // Create file tasks with names containing "Task" so regex search matches all
            await kanbn.createTask({ name: "Task Alpha" }, "Backlog");
            await kanbn.createTask({ name: "Task Beta" }, "Todo");

            const result = await handleKanbnFindTaskByName({ path: dir, input: "Task" });
            const parsed = JSON.parse(result.content[0].text);

            expect(parsed.ambiguous).toBe(true);
            expect(Array.isArray(parsed.candidates)).toBe(true);
            expect(parsed.count).toBe(2);
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("prefers simple task over file task when both match", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            const kanbn = new Kanbn(dir);
            await kanbn.createTask({ name: "Both Types" }, "Backlog");
            await seedSimpleTasks(dir, { Todo: ["Both Types"] });

            const result = await handleKanbnFindTaskByName({ path: dir, input: "Both Types" });
            const parsed = JSON.parse(result.content[0].text);

            expect(parsed.type).toBe("simple");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    it("returns correct task in a mixed board", async () => {
        const dir = makeTempDir();
        try {
            await initBoard(dir);
            const kanbn = new Kanbn(dir);
            await kanbn.createTask({ name: "File Only" }, "Backlog");
            await seedSimpleTasks(dir, { Todo: ["Simple Only"] });

            // Find the simple task
            const simpleResult = await handleKanbnFindTaskByName({ path: dir, input: "Simple Only" });
            const simpleParsed = JSON.parse(simpleResult.content[0].text);
            expect(simpleParsed.type).toBe("simple");
            expect(simpleParsed.name).toBe("Simple Only");

            // Find the file task
            const fileResult = await handleKanbnFindTaskByName({ path: dir, input: "File Only" });
            const fileParsed = JSON.parse(fileResult.content[0].text);
            expect(fileParsed.type).toBe("file");
            expect(fileParsed.name).toBe("File Only");
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});
