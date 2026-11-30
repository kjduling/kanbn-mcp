/**
 * Host detection and MCP client registration for `kanbn-mcp setup`.
 *
 * Detection mirrors squeez's approach: look for each client's known config
 * locations on the machine. Registration writes the kanbn MCP server entry
 * into that client's config with a guarded merge (never duplicate, never
 * clobbers unrelated entries). Files that can't be parsed are reported with a
 * copy-paste snippet instead - the human-setup fallback.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { RegisteredTarget } from "./types.js";

/** Information about a detected AI client host. */
export interface HostInfo {
    slug: string;
    label: string;
    detected: boolean;
    feedback: string;
}

/**
 * Detect installed AI clients by checking for their known config locations.
 * @param {string} [home] Home directory to check (defaults to os.homedir())
 * @returns {HostInfo[]} The list of hosts with detection status
 */
export function detectHosts(home: string = os.homedir()): HostInfo[] {
    const exists = (p: string): boolean => {
        try {
            return fs.existsSync(p);
        } catch {
            return false;
        }
    };
    // Every host reads the project's AGENTS.md block (the setup default).
    // Host-specific additions (global skill, MCP registration) are listed per host.
    return [
        {
            slug: "opencode",
            label: "opencode",
            detected: exists(path.join(home, ".config", "opencode")),
            feedback: "AGENTS.md block; global skill at ~/.config/opencode/skills/kanbn/SKILL.md (install)",
        },
        {
            slug: "claude",
            label: "Claude (Code / Desktop)",
            detected: exists(path.join(home, ".claude")) || exists(path.join(home, ".claude.json")),
            feedback: "AGENTS.md block; global skill at ~/.claude/skills/kanbn/SKILL.md (install)",
        },
        {
            slug: "windsurf",
            label: "Windsurf",
            detected: exists(path.join(home, ".codeium", "windsurf")),
            feedback: "AGENTS.md block; MCP registration via --mcp",
        },
        {
            slug: "cline",
            label: "Cline",
            detected:
                exists(path.join(home, ".cline")) ||
                exists(path.join(home, "Documents", "Cline")) ||
                exists(path.join(home, ".clinerules")),
            feedback: "AGENTS.md block; global skill at ~/.cline/skills/kanbn/SKILL.md (install)",
        },
        {
            slug: "devin",
            label: "Devin",
            detected: true,
            feedback: "AGENTS.md block (Devin reads committed guidance)",
        },
        {
            slug: "copilot",
            label: "GitHub Copilot (VS Code)",
            detected: exists(path.join(vscodeUserConfigDir(home), "mcp.json")),
            feedback: "AGENTS.md block; global skill at ~/.copilot/skills/kanbn/SKILL.md (install)",
        },
        {
            slug: "cursor",
            label: "Cursor",
            detected: exists(path.join(home, ".cursor")),
            feedback: "AGENTS.md block",
        },
        {
            slug: "continue",
            label: "Continue",
            detected: exists(path.join(home, ".continue")),
            feedback: "AGENTS.md block",
        },
        {
            slug: "roo",
            label: "Roo Code",
            detected: exists(path.join(home, ".roo")),
            feedback: "AGENTS.md block",
        },
        {
            slug: "aider",
            label: "Aider",
            detected: exists(path.join(home, ".aider")),
            feedback: "AGENTS.md block",
        },
        {
            slug: "gemini-cli",
            label: "Gemini CLI",
            detected: exists(path.join(home, ".gemini")),
            feedback: "AGENTS.md block",
        },
        {
            slug: "codex",
            label: "Codex",
            detected: exists(path.join(home, ".codex")),
            feedback: "AGENTS.md block",
        },
    ];
}

/** VS Code user-data config dir (hosts the unified user-level mcp.json). */
function vscodeUserConfigDir(home: string): string {
    if (process.platform === "win32") {
        return path.join(home, "AppData", "Roaming", "Code", "User");
    }
    if (process.platform === "darwin") {
        return path.join(home, "Library", "Application Support", "Code", "User");
    }
    return path.join(home, ".config", "Code", "User");
}

interface ClientRegistration {
    client: string;
    label: string;
    /** The config key this client stores the kanbn entry under. */
    server: string;
    candidates: (home: string, root: string) => string[];
    defaultPath: (home: string, root: string) => string;
    merge: (config: Record<string, unknown>) => boolean;
    remove: (config: Record<string, unknown>) => boolean;
    snippet: () => string;
}

const OPENCODE_ENTRY = { type: "local", command: ["kanbn-mcp"], enabled: true };
const CLAUDE_ENTRY = { command: "kanbn-mcp", args: [] };
const CLINE_ENTRY = { transport: { type: "stdio", command: "kanbn-mcp", args: [""] } };
const WINDSURF_ENTRY = { command: "kanbn-mcp", args: [] };
/**
 * GitHub Copilot / VS Code unified user mcp.json entry. VS Code launches the
 * server with the open workspace root as its working directory, so the board
 * resolves from there - no env needed, same as the other clients.
 */
const COPILOT_ENTRY = { command: "kanbn-mcp", type: "stdio" };

function mergeOnce(config: Record<string, unknown>, key: string, entry: unknown): boolean {
    if (config[key] === undefined) {
        config[key] = entry;
        return true;
    }
    return false;
}

function removeOnce(config: Record<string, unknown>, key: string, entry?: unknown): boolean {
    const current = config[key];
    if (current === undefined) {
        return false;
    }
    if (entry !== undefined) {
        const merged = JSON.stringify(current) === JSON.stringify(entry);
        if (!merged) {
            // A different value: same server id, different settings. Leave it
            // alone rather than guessing.
            return false;
        }
    }
    delete config[key];
    return true;
}

/** Complete registration definitions for every supported AI client. */
export const CLIENTS: ClientRegistration[] = [
    {
        client: "opencode",
        server: "kanbn",
        label: "opencode",
        candidates: (home, _root) => [
            path.join(home, ".config", "opencode", "opencode.json"),
            path.join(home, ".config", "opencode", "opencode.jsonc"),
        ],
        defaultPath: (home, _root) => path.join(home, ".config", "opencode", "opencode.json"),
        merge: (config) => {
            const mcp = (config.mcp ?? {}) as Record<string, unknown>;
            const changed = mergeOnce(mcp, "kanbn", OPENCODE_ENTRY);
            config.mcp = mcp;
            return changed;
        },
        remove: (config) => {
            const mcp = (config.mcp ?? {}) as Record<string, unknown>;
            const changed = removeOnce(mcp, "kanbn", OPENCODE_ENTRY);
            if (Object.keys(mcp).length === 0) {
                delete config.mcp;
            }
            return changed;
        },
        snippet: () => JSON.stringify({ mcp: { kanbn: OPENCODE_ENTRY } }, null, 4),
    },
    {
        client: "claude",
        server: "kanbn",
        label: "Claude (Code)",
        candidates: (home) => [path.join(home, ".claude.json")],
        defaultPath: (home) => path.join(home, ".claude.json"),
        merge: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = mergeOnce(mcp, "kanbn", CLAUDE_ENTRY);
            config.mcpServers = mcp;
            return changed;
        },
        remove: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = removeOnce(mcp, "kanbn", CLAUDE_ENTRY);
            return changed;
        },
        snippet: () => JSON.stringify({ mcpServers: { kanbn: CLAUDE_ENTRY } }, null, 4),
    },
    {
        client: "cline",
        server: "kanbn",
        label: "Cline",
        // Current Cline (extension, CLI, and SDK) reads the unified config at
        // ~/.cline/data/settings/cline_mcp_settings.json; the extension migrates
        // the legacy globalStorage file there. Prefer the modern layout, then
        // the legacy VSCode extension file, then the old Documents/Cline path.
        candidates: (home) => [
            path.join(home, ".cline", "data", "settings", "cline_mcp_settings.json"),
            path.join(home, "Library", "Application Support", "Code", "User", "globalStorage", "saoudrizwan.claude-dev", "settings", "cline_mcp_settings.json"),
            path.join(home, "Documents", "Cline", "cline_mcp_settings.json"),
        ],
        defaultPath: (home) => path.join(home, ".cline", "data", "settings", "cline_mcp_settings.json"),
        merge: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = mergeOnce(mcp, "kanbn", CLINE_ENTRY);
            config.mcpServers = mcp;
            return changed;
        },
        remove: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = removeOnce(mcp, "kanbn", CLINE_ENTRY);
            return changed;
        },
        snippet: () => JSON.stringify({ mcpServers: { kanbn: CLINE_ENTRY } }, null, 4),
    },
    {
        client: "windsurf",
        server: "kanbn",
        label: "Windsurf",
        candidates: (home) => [path.join(home, ".codeium", "windsurf", "mcp_config.json")],
        defaultPath: (home) => path.join(home, ".codeium", "windsurf", "mcp_config.json"),
        merge: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = mergeOnce(mcp, "kanbn", WINDSURF_ENTRY);
            config.mcpServers = mcp;
            return changed;
        },
        remove: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = removeOnce(mcp, "kanbn", WINDSURF_ENTRY);
            return changed;
        },
        snippet: () => JSON.stringify({ mcpServers: { kanbn: WINDSURF_ENTRY } }, null, 4),
    },
    {
        client: "copilot",
        server: "kanbn-mcp",
        label: "GitHub Copilot (VS Code)",
        // VS Code >= 1.104 reads one unified user mcp.json for Copilot Chat's
        // MCP integration; the workspace variant is <project>/.vscode/mcp.json.
        candidates: (home) => [path.join(vscodeUserConfigDir(home), "mcp.json")],
        defaultPath: (home) => path.join(vscodeUserConfigDir(home), "mcp.json"),
        merge: (config) => {
            const servers = (config.servers ?? {}) as Record<string, unknown>;
            const changed = mergeOnce(servers, "kanbn-mcp", COPILOT_ENTRY);
            config.servers = servers;
            return changed;
        },
        remove: (config) => {
            const servers = (config.servers ?? {}) as Record<string, unknown>;
            const changed = removeOnce(servers, "kanbn-mcp", COPILOT_ENTRY);
            return changed;
        },
        snippet: () =>
            JSON.stringify(
                { servers: { "kanbn-mcp": COPILOT_ENTRY }, inputs: [] },
                null,
                4
            ),
    },
    {
        client: "cursor",
        server: "kanbn",
        label: "Cursor",
        candidates: (home) => [path.join(home, ".cursor", "mcp.json")],
        defaultPath: (home) => path.join(home, ".cursor", "mcp.json"),
        merge: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = mergeOnce(mcp, "kanbn", { command: "kanbn-mcp", args: [] });
            config.mcpServers = mcp;
            return changed;
        },
        remove: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = removeOnce(mcp, "kanbn", { command: "kanbn-mcp", args: [] });
            return changed;
        },
        snippet: () => JSON.stringify({ mcpServers: { kanbn: { command: "kanbn-mcp", args: [] } } }, null, 4),
    },
    {
        client: "continue",
        server: "kanbn",
        label: "Continue",
        candidates: (home) => [path.join(home, ".continue", "config.json")],
        defaultPath: (home) => path.join(home, ".continue", "config.json"),
        merge: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = mergeOnce(mcp, "kanbn", { command: "kanbn-mcp", args: [] });
            config.mcpServers = mcp;
            return changed;
        },
        remove: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = removeOnce(mcp, "kanbn", { command: "kanbn-mcp", args: [] });
            return changed;
        },
        snippet: () => JSON.stringify({ mcpServers: { kanbn: { command: "kanbn-mcp", args: [] } } }, null, 4),
    },
    {
        client: "roo",
        server: "kanbn",
        label: "Roo Code",
        candidates: (home) => [path.join(home, ".roo", "mcp.json")],
        defaultPath: (home) => path.join(home, ".roo", "mcp.json"),
        merge: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = mergeOnce(mcp, "kanbn", { command: "kanbn-mcp", args: [] });
            config.mcpServers = mcp;
            return changed;
        },
        remove: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = removeOnce(mcp, "kanbn", { command: "kanbn-mcp", args: [] });
            return changed;
        },
        snippet: () => JSON.stringify({ mcpServers: { kanbn: { command: "kanbn-mcp", args: [] } } }, null, 4),
    },
    {
        client: "aider",
        server: "kanbn",
        label: "Aider",
        candidates: (home) => [path.join(home, ".aider", "mcp.json")],
        defaultPath: (home) => path.join(home, ".aider", "mcp.json"),
        merge: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = mergeOnce(mcp, "kanbn", { command: "kanbn-mcp", args: [] });
            config.mcpServers = mcp;
            return changed;
        },
        remove: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = removeOnce(mcp, "kanbn", { command: "kanbn-mcp", args: [] });
            return changed;
        },
        snippet: () => JSON.stringify({ mcpServers: { kanbn: { command: "kanbn-mcp", args: [] } } }, null, 4),
    },
    {
        client: "gemini-cli",
        server: "kanbn",
        label: "Gemini CLI",
        candidates: (home) => [path.join(home, ".gemini", "mcp.json")],
        defaultPath: (home) => path.join(home, ".gemini", "mcp.json"),
        merge: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = mergeOnce(mcp, "kanbn", { command: "kanbn-mcp", args: [] });
            config.mcpServers = mcp;
            return changed;
        },
        remove: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = removeOnce(mcp, "kanbn", { command: "kanbn-mcp", args: [] });
            return changed;
        },
        snippet: () => JSON.stringify({ mcpServers: { kanbn: { command: "kanbn-mcp", args: [] } } }, null, 4),
    },
    {
        client: "codex",
        server: "kanbn",
        label: "Codex",
        candidates: (home) => [path.join(home, ".codex", "mcp.json")],
        defaultPath: (home) => path.join(home, ".codex", "mcp.json"),
        merge: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = mergeOnce(mcp, "kanbn", { command: "kanbn-mcp", args: [] });
            config.mcpServers = mcp;
            return changed;
        },
        remove: (config) => {
            const mcp = (config.mcpServers ?? {}) as Record<string, unknown>;
            const changed = removeOnce(mcp, "kanbn", { command: "kanbn-mcp", args: [] });
            return changed;
        },
        snippet: () => JSON.stringify({ mcpServers: { kanbn: { command: "kanbn-mcp", args: [] } } }, null, 4),
    },
];

/**
 * Resolve a client registration object by slug, or undefined when unknown.
 * @param {string} slug The client slug to look up
 * @returns {ClientRegistration | undefined} The matching client, or undefined
 */
export function clientFor(slug: string): ClientRegistration | undefined {
    return CLIENTS.find((c) => c.client === slug);
}

/**
 * Parse JSON, tolerating // line comments and block comments (opencode.jsonc style).
 * @param {string} filePath Path to the JSON file
 * @returns {{ ok: boolean; config?: Record<string, unknown>; error?: string }} Parse result
 */
export function readJsonLoose(filePath: string): { ok: boolean; config?: Record<string, unknown>; error?: string } {
    let raw: string;
    try {
        raw = fs.readFileSync(filePath, "utf8");
    } catch (err) {
        return { ok: false, error: `cannot read ${filePath}: ${(err as Error).message}` };
    }
    try {
        return { ok: true, config: JSON.parse(raw) as Record<string, unknown> };
    } catch {
        // fall back to comment-stripped parse
        const stripped = raw
            .replace(/\/\*[\s\S]*?\*\//g, "")
            // eslint-disable-next-line sonarjs/slow-regex
            .replace(/(^|[^:"'\\])\/\/.*$/gm, "$1");
        try {
            return { ok: true, config: JSON.parse(stripped) as Record<string, unknown> };
        } catch (err) {
            return { ok: false, error: `cannot parse ${filePath}: ${(err as Error).message}` };
        }
    }
}

function writeJson(filePath: string, config: Record<string, unknown>): void {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(config, null, 2) + "\n");
}

/** Registration outcome with an added changed flag indicating whether the file was modified. */
export interface RegisterOutcome extends RegisteredTarget {
    changed: boolean;
}

function choosePath(client: ClientRegistration, home: string, root: string): string {
    for (const candidate of client.candidates(home, root)) {
        if (fs.existsSync(candidate)) {
            return candidate;
        }
    }
    return client.defaultPath(home, root);
}

/**
 * Add the kanbn MCP server entry to a client's config with a guarded merge.
 * Writes only if the entry is absent; never duplicates or clobbers unrelated entries.
 * @param slug Client slug (opencode | claude | cline | windsurf)
 * @param options Object containing the board root and optional home directory
 * @returns {RegisterOutcome} The registration outcome with path, client, changed status, and message
 */
export function registerClient(
    slug: string,
    options: { root: string; home?: string }
): RegisterOutcome {
    const client = clientFor(slug);
    if (!client) {
        throw new Error(`Unknown MCP client "${slug}". Known clients: ${CLIENTS.map((c) => c.client).join(", ")}.`);
    }
    const home = options.home ?? os.homedir();
    const filePath = choosePath(client, home, options.root);

    if (!fs.existsSync(filePath)) {
        const config: Record<string, unknown> = {};
        client.merge(config);
        writeJson(filePath, config);
        return { path: filePath, client: slug, changed: true, message: `registered in ${filePath}` };
    }

    const parsed = readJsonLoose(filePath);
    if (!parsed.ok || parsed.config === undefined) {
        return {
            path: filePath,
            client: slug,
            changed: false,
            message: `could not parse ${filePath}; add this by hand:\n${client.snippet()}`,
        };
    }
    const changed = client.merge(parsed.config);
    if (changed) {
        writeJson(filePath, parsed.config);
        return {
            path: filePath,
            client: slug,
            changed: true,
            message: `added "${client.server}" to ${filePath}`,
        };
    }
    return { path: filePath, client: slug, changed: false, message: `"${client.server}" already present in ${filePath}` };
}

/**
 * Remove the kanbn MCP server entry from a client's config, if it exists.
 * @param filePath Config file
 * @param slug Client slug
 * @returns Whether an entry was removed
 */
export function unregisterClient(filePath: string, slug: string): boolean {
    const client = clientFor(slug);
    if (!client || !fs.existsSync(filePath)) {
        return false;
    }
    const parsed = readJsonLoose(filePath);
    if (!parsed.ok || parsed.config === undefined) {
        return false;
    }
    const changed = client.remove(parsed.config);
    if (changed) {
        writeJson(filePath, parsed.config);
    }
    return changed;
}

/** Manual-install instructions for the human-setup fallback. */
export function manualInstallText(): string {
    const lines = [
        "Manual install (any client, no command needed):",
        "",
        "1. Guidance - the project file is AGENTS.md; every agent on the list reads it.",
        "   Global (per-user) skills live in $HOME, written by `kanbn-mcp install` for",
        "   the hosts that support them:",
        "   - ~/.config/opencode/skills/kanbn/SKILL.md - opencode",
        "   - ~/.claude/skills/kanbn/SKILL.md - Claude Code",
        "   - ~/.cline/skills/kanbn/SKILL.md - Cline",
        "   - ~/.copilot/skills/kanbn/SKILL.md - Copilot (VS Code)",
        "   For an agent that reads only its own project file, `kanbn-mcp setup --host=<slug>`",
        "   writes that file (e.g. .windsurf/rules/kanbn.md); `setup --list` shows the hosts.",
        "2. MCP server - register the kanbn-mcp command in the client's MCP server config:",
    ];
    for (const client of CLIENTS) {
        lines.push(`   - ${client.label}: add the "kanbn" entry to its MCP config file (see --help / README shapes):`);
        for (const line of client.snippet().split("\n")) {
            lines.push(`     ${line}`);
        }
    }
    lines.push(
        "   Any other client: point its MCP server config at the `kanbn-mcp` command (after",
        "   `npm install -g @kduling/kanbn-mcp`), with empty args or a literal `mcp` argument.",
        "",
        "You can also recompute all of this with `kanbn-mcp setup --print`."
    );
    return lines.join("\n");
}

export { choosePath };