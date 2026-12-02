/**
 * Shared MCP tool input schema fragments, so every tool schema describes the
 * common fields (path, sub-tasks, comments) in exactly the same way.
 */

/** The project root path property used across all tool schemas. */
export const PATH_PROPERTY = { type: "string", description: "Path to the project root directory" };

/** A single sub-task entry schema with text, deprecated name/description aliases, and completion flag. */
export const SUBTASK_ITEM_SCHEMA = {
    type: "object",
    properties: {
        text: { type: "string", description: "Sub-task text (primary field)" },
        name: { type: "string", description: "Deprecated alias for text; ignored when text is set" },
        description: { type: "string", description: "Deprecated alias for text; ignored when text or name is set" },
        completed: { type: "boolean", description: "Whether the sub-task is completed" },
    },
    required: ["text"],
};

/** An array of sub-task entries (each using SUBTASK_ITEM_SCHEMA). */
export const SUBTASKS_PROPERTY = {
    type: "array",
    items: SUBTASK_ITEM_SCHEMA,
    description: 'Sub-task entries array. WARNING: on edit this replaces the WHOLE sub-tasks collection — read the current task first (kanbn_get_task) and resend every entry with its "text" and "completed".',
};

/** A single comment entry schema with author, date, and text fields. */
export const COMMENT_ITEM_SCHEMA = {
    type: "object",
    properties: {
        author: { type: "string", description: "Comment author" },
        date: { type: "string", description: "Comment date (ISO string)" },
        text: { type: "string", description: "Comment text" },
    },
};

/** An array of comment entries (each using COMMENT_ITEM_SCHEMA). */
export const COMMENTS_PROPERTY = {
    type: "array",
    items: COMMENT_ITEM_SCHEMA,
};

/** A single relation entry schema with task reference and relation type. */
export const RELATION_ITEM_SCHEMA = {
    type: "object",
    properties: {
        task: { type: "string", description: "Target task ID the relation points to" },
        type: { type: "string", description: "Relation type, e.g. 'depends-on' or 'blocks' (normalised to kebab-case)" },
    },
};

/**
 * An array of relation entries (each using RELATION_ITEM_SCHEMA).
 * WARNING: on edit this replaces the WHOLE relations collection — supply the full array,
 * or use kanbn_add_relation / kanbn_remove_relation for merges.
 */
export const RELATIONS_PROPERTY = {
    type: "array",
    items: RELATION_ITEM_SCHEMA,
    description: "Task relations: an array of {task, type} edges (e.g. {task: 'model', type: 'depends-on'}). WARNING: on edit this replaces the WHOLE relations collection — supply the full array, or use kanbn_add_relation / kanbn_remove_relation for merges.",
};