import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { detectHosts, clientFor, choosePath, CLIENTS, readJsonLoose, registerClient, unregisterClient } from "../src/setup/hosts.js";

describe("detectHosts", () => {
    it("detects opencode when .config/opencode exists", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-hosts-"));
        fs.mkdirSync(path.join(tmpDir, ".config", "opencode"), { recursive: true });
        const hosts = detectHosts(tmpDir);
        expect(hosts.find((h: any) => h.slug === "opencode")?.detected).toBe(true);
    });

    it("detects windsurf when .codeium/windsurf exists", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-hosts-"));
        fs.mkdirSync(path.join(tmpDir, ".codeium", "windsurf"), { recursive: true });
        const hosts = detectHosts(tmpDir);
        expect(hosts.find((h: any) => h.slug === "windsurf")?.detected).toBe(true);
    });

    it("detects copilot when VS Code mcp.json exists", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-hosts-"));
        const vscodeDir = path.join(tmpDir, "Library", "Application Support", "Code", "User");
        fs.mkdirSync(vscodeDir, { recursive: true });
        fs.writeFileSync(path.join(vscodeDir, "mcp.json"), "{}");
        const hosts = detectHosts(tmpDir);
        expect(hosts.find((h: any) => h.slug === "copilot")?.detected).toBe(true);
    });

    it("detects cursor when .cursor exists", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-hosts-"));
        fs.mkdirSync(path.join(tmpDir, ".cursor"), { recursive: true });
        const hosts = detectHosts(tmpDir);
        expect(hosts.find((h: any) => h.slug === "cursor")?.detected).toBe(true);
    });

    it("detects continue when .continue exists", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-hosts-"));
        fs.mkdirSync(path.join(tmpDir, ".continue"), { recursive: true });
        const hosts = detectHosts(tmpDir);
        expect(hosts.find((h: any) => h.slug === "continue")?.detected).toBe(true);
    });

    it("detects roo when .roo exists", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-hosts-"));
        fs.mkdirSync(path.join(tmpDir, ".roo"), { recursive: true });
        const hosts = detectHosts(tmpDir);
        expect(hosts.find((h: any) => h.slug === "roo")?.detected).toBe(true);
    });

    it("detects aider when .aider exists", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-hosts-"));
        fs.mkdirSync(path.join(tmpDir, ".aider"), { recursive: true });
        const hosts = detectHosts(tmpDir);
        expect(hosts.find((h: any) => h.slug === "aider")?.detected).toBe(true);
    });

    it("detects gemini-cli when .gemini exists", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-hosts-"));
        fs.mkdirSync(path.join(tmpDir, ".gemini"), { recursive: true });
        const hosts = detectHosts(tmpDir);
        expect(hosts.find((h: any) => h.slug === "gemini-cli")?.detected).toBe(true);
    });

    it("detects codex when .codex exists", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-hosts-"));
        fs.mkdirSync(path.join(tmpDir, ".codex"), { recursive: true });
        const hosts = detectHosts(tmpDir);
        expect(hosts.find((h: any) => h.slug === "codex")?.detected).toBe(true);
    });

    it("returns all 12 hosts", () => {
        const hosts = detectHosts(os.homedir());
        expect(hosts.length).toBe(12);
    });
});

describe("clientFor", () => {
    it("returns the opencode client", () => {
        expect(clientFor("opencode")?.client).toBe("opencode");
    });

    it("returns undefined for unknown slugs", () => {
        expect(clientFor("unknown-host")).toBeUndefined();
    });

    it("returns all known clients", () => {
        const known = ["opencode", "claude", "windsurf", "cline", "copilot", "cursor", "continue", "roo", "aider", "gemini-cli", "codex"];
        for (const slug of known) {
            expect(clientFor(slug)).toBeDefined();
        }
    });
});

describe("choosePath", () => {
    it("returns default when no candidates exist", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-cp-"));
        const opencodeClient = CLIENTS.find((c: any) => c.client === "opencode");
        const chosen = choosePath(opencodeClient!, tmpDir, tmpDir);
        expect(chosen).toBe(path.join(tmpDir, ".config", "opencode", "opencode.json"));
    });

    it("returns first existing candidate", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-cp2-"));
        const cursorClient = CLIENTS.find((c: any) => c.client === "cursor");
        // Create the candidate file
        fs.mkdirSync(path.dirname(path.join(tmpDir, ".cursor", "mcp.json")), { recursive: true });
        fs.writeFileSync(path.join(tmpDir, ".cursor", "mcp.json"), "{}");
        const chosen = choosePath(cursorClient!, tmpDir, tmpDir);
        expect(chosen).toBe(path.join(tmpDir, ".cursor", "mcp.json"));
    });
});

describe("readJsonLoose", () => {
    it("parses valid JSON", () => {
        const tmpFile = path.join(os.tmpdir(), "kanbn-test-valid.json");
        fs.writeFileSync(tmpFile, '{"key": "value"}');
        expect(readJsonLoose(tmpFile)).toEqual({ ok: true, config: { key: "value" } });
        fs.unlinkSync(tmpFile);
    });

    it("handles file read error", () => {
        const result = readJsonLoose("/nonexistent/path/file.json");
        expect(result.ok).toBe(false);
        expect(result.error).toContain("cannot read");
    });

    it("falls back to comment-stripped parse for JSONC", () => {
        const tmpFile = path.join(os.tmpdir(), "kanbn-test-jsonc.json");
        fs.writeFileSync(tmpFile, '{// comment\n"key": "value"}');
        expect(readJsonLoose(tmpFile)).toEqual({ ok: true, config: { key: "value" } });
        fs.unlinkSync(tmpFile);
    });

    it("returns error for unparseable content", () => {
        const tmpFile = path.join(os.tmpdir(), "kanbn-test-bad.json");
        fs.writeFileSync(tmpFile, '{invalid json content}');
        const result = readJsonLoose(tmpFile);
        expect(result.ok).toBe(false);
        expect(result.error).toContain("cannot parse");
        fs.unlinkSync(tmpFile);
    });
});

describe("registerClient", () => {
    it("throws for unknown client slug", () => {
        expect(() => registerClient("nonexistent-client", { root: "/tmp" }))
            .toThrow('Unknown MCP client');
    });

    it("registers when config file does not exist", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-reg-"));
        const result = registerClient("opencode", { root: tmpDir, home: tmpDir });
        expect(result.changed).toBe(true);
        expect(result.path).toContain("opencode.json");
        // Clean up
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("returns unchanged when entry already present", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-reg2-"));
        // First registration
        registerClient("opencode", { root: tmpDir, home: tmpDir });
        // Second registration should be unchanged
        const result = registerClient("opencode", { root: tmpDir, home: tmpDir });
        expect(result.changed).toBe(false);
        // Clean up
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("registers a different client (claude)", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-reg-cl-"));
        const result = registerClient("claude", { root: tmpDir, home: tmpDir });
        expect(result.changed).toBe(true);
        expect(result.path).toContain(".claude.json");
        // Clean up
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("registers a different client (windsurf)", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-reg-ws-"));
        const result = registerClient("windsurf", { root: tmpDir, home: tmpDir });
        expect(result.changed).toBe(true);
        expect(result.path).toContain("mcp_config.json");
        // Clean up
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("returns parse failure message when config file is unparseable", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-reg-pf-"));
        // Create an unparseable config file at the expected path
        const configPath = path.join(tmpDir, ".config", "opencode", "opencode.json");
        fs.mkdirSync(path.dirname(configPath), { recursive: true });
        fs.writeFileSync(configPath, '{not valid json // with comments}');
        const result = registerClient("opencode", { root: tmpDir, home: tmpDir });
        expect(result.changed).toBe(false);
        expect(result.message).toContain("could not parse");
        // Clean up
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });
});

describe("unregisterClient", () => {
    it("returns false when file does not exist", () => {
        expect(unregisterClient("/nonexistent/path.json", "opencode")).toBe(false);
    });

    it("returns false for unknown client", () => {
        const tmpFile = path.join(os.tmpdir(), "kanbn-unreg.json");
        fs.writeFileSync(tmpFile, '{}');
        expect(unregisterClient(tmpFile, "nonexistent-client")).toBe(false);
        fs.unlinkSync(tmpFile);
    });

    it("returns false when config file is unparseable", () => {
        const tmpFile = path.join(os.tmpdir(), "kanbn-unreg-bad.json");
        fs.writeFileSync(tmpFile, '{not valid json}');
        expect(unregisterClient(tmpFile, "opencode")).toBe(false);
        fs.unlinkSync(tmpFile);
    });
});

describe("registerClient — more clients", () => {
    it("registers copilot client", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-reg-cp-"));
        const result = registerClient("copilot", { root: tmpDir, home: tmpDir });
        expect(result.changed).toBe(true);
        // Clean up
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("registers cursor client", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-reg-cr-"));
        const result = registerClient("cursor", { root: tmpDir, home: tmpDir });
        expect(result.changed).toBe(true);
        // Clean up
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("registers cline client", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-reg-cn-"));
        const result = registerClient("cline", { root: tmpDir, home: tmpDir });
        expect(result.changed).toBe(true);
        // Clean up
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("registers aider client", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-reg-ad-"));
        const result = registerClient("aider", { root: tmpDir, home: tmpDir });
        expect(result.changed).toBe(true);
        // Clean up
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("registers gemini-cli client", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-reg-gm-"));
        const result = registerClient("gemini-cli", { root: tmpDir, home: tmpDir });
        expect(result.changed).toBe(true);
        // Clean up
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("registers codex client", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-reg-cd-"));
        const result = registerClient("codex", { root: tmpDir, home: tmpDir });
        expect(result.changed).toBe(true);
        // Clean up
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });
});

describe("registerClient — remaining clients", () => {
    it("registers continue client", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-reg-ct-"));
        const result = registerClient("continue", { root: tmpDir, home: tmpDir });
        expect(result.changed).toBe(true);
        // Clean up
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("registers roo client", () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kanbn-reg-rp-"));
        const result = registerClient("roo", { root: tmpDir, home: tmpDir });
        expect(result.changed).toBe(true);
        // Clean up
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });
});
