import { describe, it, expect, vi } from "vitest";
import * as path from "node:path";
import {
    getIndexMethod,
    getBoardIndex,
    isBoardInitialized,
    registerInitializedMethod,
    getKanbnPath,
    getKanbnInstance,
    readyBoard,
} from "../src/kanbn/instance.js";

function setEnv(key: string, value: string | undefined): void {
    Reflect.set(process.env, key, value);
}

describe("getIndexMethod", () => {
    it("returns instance.getIndex when present", () => {
        expect(getIndexMethod({ getIndex: vi.fn() })).toBeDefined();
    });

    it("returns instance.index when getIndex absent", () => {
        expect(getIndexMethod({ index: vi.fn() })).toBeDefined();
    });

    it("returns instance.loadIndex as last resort", () => {
        expect(getIndexMethod({ loadIndex: vi.fn() })).toBeDefined();
    });

    it("returns undefined for non-function values", () => {
        expect(getIndexMethod({ getIndex: "not a function" })).toBeUndefined();
    });

    it("returns undefined when no index method exists", () => {
        expect(getIndexMethod({})).toBeUndefined();
    });
});

describe("getBoardIndex", () => {
    it("returns empty object when no getIndexFn", async () => {
        expect(await getBoardIndex({})).toEqual({});
    });

    it("throws when getIndexFn throws", async () => {
        const inst = { getIndex: vi.fn().mockRejectedValue(new Error("boom")) };
        await expect(getBoardIndex(inst)).rejects.toThrow("Failed to load board index: boom");
    });
});

describe("isBoardInitialized", () => {
    it("returns false when instance is null", async () => {
        expect(await isBoardInitialized(null, "/tmp")).toBe(false);
    });

    it("calls known initialized method", async () => {
        const mockFn = vi.fn().mockResolvedValue(true);
        expect(await isBoardInitialized({ initialised: mockFn }, "/tmp")).toBe(true);
    });

    it("tries boardPath argument on first failure", async () => {
        const mockFn = vi.fn().mockRejectedValueOnce(new Error("needs path")).mockResolvedValueOnce(true);
        expect(await isBoardInitialized({ initialised: mockFn }, "/tmp")).toBe(true);
        expect(mockFn).toHaveBeenCalledTimes(2);
    });

    it("returns false when both calls fail", async () => {
        const mockFn = vi.fn().mockRejectedValue(new Error("always fails"));
        expect(await isBoardInitialized({ initialised: mockFn }, "/tmp")).toBe(false);
    });

    it("warns and returns false when no initialized method found", async () => {
        const consoleSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
        expect(await isBoardInitialized({ someOtherMethod: "not a function" }, "/tmp")).toBe(false);
        expect(consoleSpy).toHaveBeenCalled();
        consoleSpy.mockRestore();
    });

    it("finds lookalike initialized method as fallback", async () => {
        const mockFn = vi.fn().mockResolvedValue(true);
        expect(await isBoardInitialized({ checkInitialized: mockFn }, "/tmp")).toBe(true);
    });

    it("registers and uses custom initialized method", async () => {
        registerInitializedMethod("isReady");
        expect(await isBoardInitialized({ isReady: vi.fn().mockResolvedValue(true) }, "/tmp")).toBe(true);
    });
});

describe("getKanbnPath", () => {
    it("returns resolved custom path", () => {
        expect(getKanbnPath("/tmp/test")).toBe(path.resolve("/tmp/test"));
    });

    it("returns cwd when no custom path", () => {
        expect(getKanbnPath()).toBe(process.cwd());
    });

    it("warns and deletes KANBN_DEFAULT_PATH env var", () => {
        setEnv("KANBN_DEFAULT_PATH", "/wrong/path");
        const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
        getKanbnPath();
        expect(consoleSpy).toHaveBeenCalledWith(expect.stringContaining("KANBN_DEFAULT_PATH is ignored"));
        expect(process.env.KANBN_DEFAULT_PATH).toBeUndefined();
        consoleSpy.mockRestore();
    });
});

describe("readyBoard", () => {
    it("throws when getKanbnInstance returns null (no kanbn library at path)", async () => {
        await expect(readyBoard({ path: "/tmp/kanbn-mcp-test-no-board-" + Date.now() }, true))
            .rejects.toThrow(/No Kanbn board found|Failed to instantiate Kanbn/);
    });

    it("throws when board is not initialized and requireBoard is true", async () => {
        // A temp dir without .kanbn will have instance but not be initialized
        const dir = "/tmp/kanbn-mcp-test-no-init-" + Date.now();
        await expect(readyBoard({ path: dir }, true))
            .rejects.toThrow(/No Kanbn board found|Failed to instantiate Kanbn/);
    });
});
