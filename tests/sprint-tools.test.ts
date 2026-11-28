import { describe, it, expect } from "vitest";
import { handleKanbnStartSprint, handleKanbnListArchivedTasks, handleKanbnLoadArchivedTask } from "../src/tools/sprint.js";

describe("handleKanbnStartSprint", () => {
    it("throws 'No Kanbn board found' when no board exists", async () => {
        await expect(handleKanbnStartSprint({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("No Kanbn board found");
    });
});

describe("handleKanbnListArchivedTasks", () => {
    it("throws 'No Kanbn board found' when no board exists", async () => {
        await expect(handleKanbnListArchivedTasks({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("No Kanbn board found");
    });
});

describe("handleKanbnLoadArchivedTask", () => {
    it("throws 'No Kanbn board found' when no board exists (readyBoard runs before param check)", async () => {
        await expect(handleKanbnLoadArchivedTask({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("No Kanbn board found");
    });
});
