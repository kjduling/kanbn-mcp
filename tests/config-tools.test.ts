import { describe, it, expect } from "vitest";
import { handleKanbnSaveConfig } from "../src/tools/config.js";

describe("handleKanbnSaveConfig", () => {
    it("throws for missing config", async () => {
        await expect(handleKanbnSaveConfig({ path: "/tmp/kanbn-no-board-test" }))
            .rejects.toThrow("Missing required parameter: config");
    });
});
