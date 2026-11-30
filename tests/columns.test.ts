import { describe, it, expect, vi } from "vitest";
import { matchColumnName, getColumnNames, resolveColumnName } from "../src/kanbn/columns.js";

describe("matchColumnName", () => {
    it("returns exact match (the requested string)", () => {
        expect(matchColumnName(["Backlog", "Todo", "Done"], "Todo")).toBe("Todo");
    });

    it("returns case-insensitive match", () => {
        expect(matchColumnName(["Backlog", "Todo", "Done"], "todo")).toBe("Todo");
        expect(matchColumnName(["Backlog", "In Progress", "Done"], "IN PROGRESS")).toBe("In Progress");
    });

    it("returns null for non-string input", () => {
        expect(matchColumnName(["Todo"], null as any)).toBeNull();
        expect(matchColumnName(["Todo"], 123 as any)).toBeNull();
    });

    it("returns null for empty string or whitespace", () => {
        expect(matchColumnName(["Todo"], "")).toBeNull();
        expect(matchColumnName(["Todo"], "   ")).toBeNull();
    });

    it("returns null for no match", () => {
        expect(matchColumnName(["Backlog", "Done"], "Middle")).toBeNull();
    });

    it("returns null for ambiguous case-insensitive match", () => {
        // Exact match fails ("Todo" not in array), then lowercased "todo" matches both "todo" and "`Todo`"
        expect(matchColumnName(["todo", "TODO"], "Todo")).toBeNull();
    });

    it("trims whitespace before matching", () => {
        expect(matchColumnName(["Backlog", "Done"], "  Done  ")).toBe("Done");
    });
});

describe("getColumnNames", () => {
    const mockInstance = (columns: any) => ({ getIndex: vi.fn().mockResolvedValue({ columns }) });

    it("returns column names from array columns", async () => {
        expect(await getColumnNames(mockInstance(["Backlog", "Todo", "Done"]))).toEqual(["Backlog", "Todo", "Done"]);
    });

    it("extracts name from object columns", async () => {
        expect(await getColumnNames(mockInstance([{ name: "Backlog" }, { name: "Todo" }]))).toEqual(["Backlog", "Todo"]);
    });

    it("extracts id from object columns when name absent", async () => {
        expect(await getColumnNames(mockInstance([{ id: "col1" }, { id: "col2" }]))).toEqual(["col1", "col2"]);
    });

    it("returns keys from object columns", async () => {
        expect(await getColumnNames(mockInstance({ Backlog: [], Done: [] }))).toEqual(["Backlog", "Done"]);
    });

    it("returns empty array when no columns", async () => {
        expect(await getColumnNames(mockInstance(null))).toEqual([]);
    });

    it("filters out non-string column entries", async () => {
        expect(await getColumnNames(mockInstance(["Backlog", 42, null, "Done"]))).toEqual(["Backlog", "Done"]);
    });
});

describe("resolveColumnName", () => {
    const mockInstance = (columns: any) => ({ getIndex: vi.fn().mockResolvedValue({ columns }) });

    it("returns matched column name case-insensitively", async () => {
        expect(await resolveColumnName(mockInstance(["Backlog", "Todo", "Done"]), "todo")).toBe("Todo");
    });

    it("throws with valid columns list on mismatch", async () => {
        await expect(resolveColumnName(mockInstance(["Backlog", "Done"]), "Nope")).rejects.toThrow('Valid columns: "Backlog", "Done"');
    });

    it("throws with (none - no board found) when no columns", async () => {
        await expect(resolveColumnName(mockInstance(null), "Anything")).rejects.toThrow("(none - no board found)");
    });
});
