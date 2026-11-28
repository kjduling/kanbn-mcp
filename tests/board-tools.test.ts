import { describe, it, expect } from "vitest";
import {
    handleKanbnStatus,
    handleKanbnDeleteBoard,
    handleKanbnCreateBoard,
    handleKanbnDeleteBoardFile,
    handleKanbnRenameBoard,
    handleKanbnSortColumn,
    handleKanbnComment,
} from "../src/tools/board.js";

describe("handleKanbnStatus", () => {
    it("returns text when board not initialized", async () => {
        const result = await handleKanbnStatus({ path: "/tmp/kanbn-no-board-test" });
        expect(result.content[0].text).toContain("No Kanbn board found");
    });
});

describe("handleKanbnDeleteBoard", () => {
    it("returns error for root path", async () => {
        const result = await handleKanbnDeleteBoard({ path: "/" });
        expect(result.content[0].text).toBe("Cannot delete root directory.");
    });

    it("returns error when no .kanbn folder", async () => {
        const result = await handleKanbnDeleteBoard({ path: "/tmp" });
        expect(result.content[0].text).toContain("Not a Kanbn board directory");
    });
});

describe("handleKanbnCreateBoard", () => {
    it("throws for missing slug", async () => {
        await expect(handleKanbnCreateBoard({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: slug");
    });
});

describe("handleKanbnDeleteBoardFile", () => {
    it("throws for missing slug", async () => {
        await expect(handleKanbnDeleteBoardFile({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: slug");
    });
});

describe("handleKanbnRenameBoard", () => {
    it("throws for missing slug", async () => {
        await expect(handleKanbnRenameBoard({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: slug");
    });

    it("throws for missing newSlug", async () => {
        await expect(handleKanbnRenameBoard({ path: "/tmp/kanbn-no-board-test", slug: "existing" }))
            .rejects.toThrow("Missing required parameter: newSlug");
    });
});

describe("handleKanbnSortColumn", () => {
    // Param check (columnName) runs before readyBoard, but sorters check
    // also runs after readyBoard. With valid columnName but no board:
    it("throws for missing columnName", async () => {
        await expect(handleKanbnSortColumn({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: columnName");
    });

    it("throws when board not available (even with valid columnName)", async () => {
        await expect(handleKanbnSortColumn({ path: "/tmp/kanbn-no-board-test", columnName: "Backlog" }))
            .rejects.toThrow("Failed to load board index");
    });
});

describe("handleKanbnComment", () => {
    it("throws for missing taskId", async () => {
        await expect(handleKanbnComment({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: taskId");
    });

    it("throws for missing text", async () => {
        await expect(handleKanbnComment({ path: "/tmp/kanbn-no-board-test", taskId: "task-1" }))
            .rejects.toThrow("Missing required parameter: text");
    });
});
