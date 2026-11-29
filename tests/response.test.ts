import { describe, it, expect } from "vitest";
import { getMaxResponseSize, truncateResponse, textResponse, jsonResponse, rethrowOperationError, TRUNCATED_RESPONSE_MARKER } from "../src/kanbn/response.js";

function setEnv(key: string, value: string | undefined): void {
    Reflect.set(process.env, key, value);
}

describe("getMaxResponseSize", () => {
    it("returns default when env is unset", () => {
        setEnv("KANBN_MAX_RESPONSE_SIZE", undefined);
        expect(getMaxResponseSize()).toBe(100 * 1024);
    });

    it("returns custom value from env", () => {
        setEnv("KANBN_MAX_RESPONSE_SIZE", "50000");
        expect(getMaxResponseSize()).toBe(50000);
        setEnv("KANBN_MAX_RESPONSE_SIZE", undefined);
    });

    it("returns default for invalid env value", () => {
        setEnv("KANBN_MAX_RESPONSE_SIZE", "not-a-number");
        expect(getMaxResponseSize()).toBe(100 * 1024);
        setEnv("KANBN_MAX_RESPONSE_SIZE", undefined);
    });

    it("returns default for negative env value", () => {
        setEnv("KANBN_MAX_RESPONSE_SIZE", "-100");
        expect(getMaxResponseSize()).toBe(100 * 1024);
        setEnv("KANBN_MAX_RESPONSE_SIZE", undefined);
    });

    it("returns default for zero env value", () => {
        setEnv("KANBN_MAX_RESPONSE_SIZE", "0");
        expect(getMaxResponseSize()).toBe(100 * 1024);
        setEnv("KANBN_MAX_RESPONSE_SIZE", undefined);
    });
});

describe("truncateResponse", () => {
    it("returns marker when budget is negative", () => {
        expect(truncateResponse("hello", -10)).toBe(TRUNCATED_RESPONSE_MARKER);
    });

    it("truncates string at byte boundary and appends marker", () => {
        const result = truncateResponse("Hello, World!", 5);
        expect(result).toContain(TRUNCATED_RESPONSE_MARKER);
        expect(result).not.toContain("Hello, World!");
    });

    it("always appends marker (even when text fits within budget)", () => {
        // Source code always appends the marker — this is the current behavior
        const result = truncateResponse("Hello, World!", 1000);
        expect(result).toContain(TRUNCATED_RESPONSE_MARKER);
    });
});

describe("textResponse / jsonResponse", () => {
    it("builds text response", () => {
        expect(textResponse("hello").content).toEqual([{ type: "text", text: "hello" }]);
    });

    it("builds json response with custom spaces", () => {
        expect(jsonResponse({ key: "value" }, 4).content[0].text).toBe(JSON.stringify({ key: "value" }, null, 4));
    });

    it("builds json response with default 2 spaces", () => {
        expect(jsonResponse({ a: 1 }).content[0].text).toBe(JSON.stringify({ a: 1 }, null, 2));
    });
});

describe("rethrowOperationError", () => {
    it("throws with prefixed message for Error objects", () => {
        expect(() => rethrowOperationError("Failed to search", new Error("not found")))
            .toThrow("Failed to search: not found");
    });

    it("throws with prefixed message for non-Error objects (message is undefined)", () => {
        expect(() => rethrowOperationError("Prefix", "string error"))
            .toThrow("Prefix: undefined");
    });
});
