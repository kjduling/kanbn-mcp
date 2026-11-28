import { describe, it, expect } from "vitest";
import {
    handleKanbnAddUntrackedTask,
    handleKanbnAddTaskToBoard,
    handleKanbnFindTaskBoards,
    handleKanbnTaskFileExists,
    handleKanbnTaskExists,
    handleKanbnFindTaskColumn,
    handleKanbnRemoveAll,
} from "../src/tools/maintenance.js";

describe("handleKanbnAddUntrackedTask", () => {
    it("throws for missing taskId", async () => {
        await expect(handleKanbnAddUntrackedTask({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: taskId");
    });

    it("throws for missing columnName", async () => {
        await expect(handleKanbnAddUntrackedTask({ path: "/tmp/kanbn-no-board-test", taskId: "task-1" }))
            .rejects.toThrow("Missing required parameter: columnName");
    });
});

describe("handleKanbnAddTaskToBoard", () => {
    it("throws for missing taskId", async () => {
        await expect(handleKanbnAddTaskToBoard({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: taskId");
    });

    it("throws for missing columnName", async () => {
        await expect(handleKanbnAddTaskToBoard({ path: "/tmp/kanbn-no-board-test", taskId: "task-1" }))
            .rejects.toThrow("Missing required parameter: columnName");
    });
});

describe("handleKanbnFindTaskBoards", () => {
    it("throws for missing taskId", async () => {
        await expect(handleKanbnFindTaskBoards({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: taskId");
    });
});

describe("handleKanbnTaskFileExists", () => {
    it("throws for missing taskId", async () => {
        await expect(handleKanbnTaskFileExists({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: taskId");
    });
});

describe("handleKanbnTaskExists", () => {
    it("throws for missing taskId", async () => {
        await expect(handleKanbnTaskExists({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: taskId");
    });
});

describe("handleKanbnFindTaskColumn", () => {
    it("throws for missing taskId", async () => {
        await expect(handleKanbnFindTaskColumn({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: taskId");
    });
});

describe("handleKanbnRemoveAll", () => {
    it("throws without confirm", async () => {
        await expect(handleKanbnRemoveAll({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("deletion requires confirmation");
    });

    it("throws when confirm is false", async () => {
        await expect(handleKanbnRemoveAll({ path: "/tmp/kanbn-no-board-test", confirm: false }))
            .rejects.toThrow("deletion requires confirmation");
    });

    it("throws when confirm is truthy but not true", async () => {
        await expect(handleKanbnRemoveAll({ path: "/tmp/kanbn-no-board-test", confirm: "yes" }))
            .rejects.toThrow("deletion requires confirmation");
    });
});
