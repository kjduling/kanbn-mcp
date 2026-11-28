import { describe, it, expect, vi } from "vitest";
import { isMainEntry, printHelp } from "../src/server.js";

describe("server entry — isMainEntry", () => {
    it("returns true when argv contains 'mcp'", () => {
        expect(isMainEntry(["node", "/path/to/server.js", "mcp"])).toBe(true);
    });

    it("returns true when --run-server is present", () => {
        expect(isMainEntry(["node", "/path/to/app.js", "--run-server"])).toBe(true);
    });

    it("returns true when script name contains 'server'", () => {
        expect(isMainEntry(["node", "/path/to/kanbn-mcp-server.js"])).toBe(true);
    });

    it("returns true when script name is 'kanbn-mcp'", () => {
        expect(isMainEntry(["node", "/usr/local/bin/kanbn-mcp"])).toBe(true);
    });

    it("returns false for unrelated script names", () => {
        expect(isMainEntry(["node", "/path/to/build.js"])).toBe(false);
    });

    it("returns false when argv is empty", () => {
        expect(isMainEntry([])).toBe(false);
    });

    it("handles case-insensitive script name", () => {
        expect(isMainEntry(["node", "/path/to/SERVER.js"])).toBe(true);
    });

    it("returns true when both 'mcp' and --run-server present", () => {
        expect(isMainEntry(["node", "server.js", "mcp", "--run-server"])).toBe(true);
    });
});

describe("server entry — printHelp", () => {
    it("writes HELP_TEXT to stream", () => {
        const chunks: string[] = [];
        const mockStream = { write: (chunk: string) => { chunks.push(chunk); return true; } };
        printHelp(mockStream as any);
        expect(chunks.length).toBe(1);
        expect(chunks[0]).toContain("kanbn-mcp");
        expect(chunks[0]).toContain("USAGE");
    });
});
