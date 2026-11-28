import { describe, it, expect } from "vitest";
import { handleKanbnSearch, handleKanbnBurndown } from "../src/tools/analytics.js";

describe("handleKanbnSearch — validation", () => {
    it("throws for invalid filter key", async () => {
        await expect(handleKanbnSearch({ path: process.cwd(), filters: { invalidKey: "value" } }))
            .rejects.toThrow('Invalid filter: "invalidKey" is not a valid filter');
    });

    it("throws for boolean filter with non-boolean value", async () => {
        await expect(handleKanbnSearch({ path: process.cwd(), filters: { overdue: "yes" } }))
            .rejects.toThrow('Invalid filter: "overdue" must be a boolean');
    });

    it("throws for number filter with non-number value", async () => {
        await expect(handleKanbnSearch({ path: process.cwd(), filters: { progress: "fast" } }))
            .rejects.toThrow('Invalid filter: "progress" must be a number');
    });

    // Note: created accepts both strings and numbers (ISO timestamps). No simple invalid value.

    it("throws for string filter with non-string value", async () => {
        await expect(handleKanbnSearch({ path: process.cwd(), filters: { id: 42 } }))
            .rejects.toThrow('Invalid filter: "id" must be a matching string');
    });

    // Note: readyBoard runs before null/array check on filters
});

describe("handleKanbnBurndown — validation", () => {
    it("throws for invalid dates format", async () => {
        await expect(handleKanbnBurndown({ path: process.cwd(), dates: "not-an-array" }))
            .rejects.toThrow('Invalid dates: expected an array of dates');
    });

    it("throws for invalid columns format", async () => {
        await expect(handleKanbnBurndown({ path: process.cwd(), columns: "not-an-array" }))
            .rejects.toThrow('Invalid columns: expected an array of column names');
    });

    it("throws for invalid sprints format", async () => {
        await expect(handleKanbnBurndown({ path: process.cwd(), sprints: "not-an-array" }))
            .rejects.toThrow('Invalid sprints: expected an array of sprint names or numbers');
    });

    it("throws for invalid assigned format", async () => {
        await expect(handleKanbnBurndown({ path: process.cwd(), assigned: 42 }))
            .rejects.toThrow('Invalid assigned: expected a user name');
    });
});
