/**
 * Shared types for the `kanbn-mcp setup` command.
 */

/** A board column with its name and human-readable meaning. */
export interface SetupColumn {
    /** Column name exactly as configured on the board. */
    name: string;
    /** One-line meaning shown to agents. */
    meaning: string;
}

/** A tag vocabulary entry (type or priority) with a name and description. */
export interface SetupTagVocab {
    /** Tag value (e.g. "bug"). */
    name: string;
    /** One-line description shown to agents. */
    description: string;
}

/** Whether tags use a prefix (typ:bug) or plain (bug) format. */
export type TagStyle = "prefixed" | "plain";

/** A custom field definition for tasks. */
export interface SetupCustomField {
    name: string;
    type: string;
    required: boolean;
}

/**
 * Everything `kanbn-mcp setup` collects. Every field has a sensible default so
 * a non-interactive run (`--yes`) always produces coherent guidance.
 */
export interface SetupAnswers {
    /** Board root directory (the one containing .kanbn). */
    boardRoot: string;
    /** Human-readable project name shown in the guidance heading. */
    projectName: string;
    columns: SetupColumn[];
    typeTags: SetupTagVocab[];
    priorityTags: SetupTagVocab[];
    /** prefixed = typ:bug / pri:critical; plain = bug / critical. */
    tagStyle: TagStyle;
    /** Whether agents must file every ticket with its type+priority tags. */
    enforceTags: boolean;
    /** Column name -> WIP limit. Absent/0 columns have no limit. */
    wipLimits: Record<string, number>;
    customFields: SetupCustomField[];
    /** Whether relation edges should be created in both directions. */
    mirrorRelations: boolean;
}

/** Supported AI client/host slugs for MCP registration and guidance emission. */
export type HostSlug =
    | "opencode"
    | "claude"
    | "windsurf"
    | "cline"
    | "devin"
    | "copilot"
    | "cursor"
    | "continue"
    | "roo"
    | "aider"
    | "gemini-cli"
    | "codex";

/** A file or block target that setup writes to, with its host and change status. */
export interface WrittenTarget {
    path: string;
    host: string;
    kind: "block" | "file";
    changed?: boolean;
}

/** An MCP registration outcome for a client. */
export interface RegisteredTarget {
    path: string;
    client: string;
    message: string;
}

