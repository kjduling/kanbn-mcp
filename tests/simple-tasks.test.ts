import { describe, it, expect } from "vitest";
import {
    handleKanbnGetSimpleTask,
    handleKanbnMoveSimpleTask,
    handleKanbnMoveSimpleTaskToBoard,
    handleKanbnDeleteSimpleTask,
    handleKanbnPromoteSimpleTask,
} from "../src/tools/simpleTasks.js";

describe("handleKanbnGetSimpleTask", () => {
    it("throws for missing input", async () => {
        await expect(handleKanbnGetSimpleTask({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: input");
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
});

describe("handleKanbnDeleteSimpleTask", () => {
    it("throws for missing input", async () => {
        await expect(handleKanbnDeleteSimpleTask({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: input");
    });
});

describe("handleKanbnPromoteSimpleTask", () => {
    it("throws for missing input", async () => {
        await expect(handleKanbnPromoteSimpleTask({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: input");
    });
});
