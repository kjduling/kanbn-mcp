import { describe, it, expect } from "vitest";
import { handleToolCall, listTools, TOOLS } from "../src/tools/index.js";

describe("handleToolCall", () => {
    it("throws for unknown tool name", async () => {
        await expect(handleToolCall("nonexistent_tool", {})).rejects.toThrow('Unknown tool requested: nonexistent_tool');
    });
});

describe("listTools / TOOLS", () => {
    it("returns tools array", () => {
        const result = listTools();
        expect(result.tools).toBeDefined();
        expect(Array.isArray(result.tools)).toBe(true);
        expect(result.tools.length).toBeGreaterThan(0);
    });

    it("includes known tool names", () => {
        const names = TOOLS.map((t: any) => t.name);
        expect(names).toContain("kanbn_status");
        expect(names).toContain("kanbn_create_task");
        expect(names).toContain("kanbn_search");
    });
});
