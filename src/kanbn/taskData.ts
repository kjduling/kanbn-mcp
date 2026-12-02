/**
 * Normalize MCP tool arguments into Kanbn task metadata objects.
 */

/** Date-like keys in task metadata that should be converted from ISO strings to Date values. */
const DATE_KEYS: readonly string[] = [
    "due",
    "created",
    "updated",
    "started",
    "completed",
    "plannedStart",
    "plannedFinish",
];

/**
 * Recursively convert ISO date strings in a task metadata object into Date values.
 * @param {Record<string, any>} obj Object to convert
 * @returns {Record<string, any>} A new object with dates converted
 */
function convertDatesInObject(obj: Record<string, any>): Record<string, any> {
    for (const key of Object.keys(obj)) {
        if (DATE_KEYS.includes(key) && typeof obj[key] === "string") {
            const parsed = new Date(obj[key]);
            if (!Number.isNaN(parsed.getTime())) {
                obj[key] = parsed;
            }
        }
    }
    return obj;
}

/**
 * Collection keys that must be preserved across whole-document edits unless the caller explicitly
 * supplied a replacement. Passing one of these replaces that entire collection; omitting it
 * falls back to whatever the task already has.
 */
export const EDIT_COLLECTION_KEYS: readonly string[] = ["relations", "subTasks", "comments", "history"];

/**
 * Merge the portion of an existing task that an edit did not mention into the outgoing task data.
 *
 * This is the middle ground between the library's whole-document updateTask semantics (every
 * collection is an authoritative replace) and callers who expect partial edits. Fields the
 * caller supplied are kept and replace their collection; fields it didn't supply (name,
 * description, metadata keys, and the relations/subTasks/comments collections) are backfilled
 * from the task that already exists, so an edit never silently clobbers data it didn't mention.
 * @param {Record<string, any>} taskData Outgoing task data being built for the edit
 * @param {Record<string, any>} existingTask The task currently on the board
 * @returns {Record<string, any>} taskData, mutated and returned for chaining
 */
export function mergeExistingTaskData(taskData: Record<string, any>, existingTask: Record<string, any>): Record<string, any> {
    if (!existingTask || typeof existingTask !== "object") {
        return taskData;
    }
    mergeBasicFields(taskData, existingTask);
    mergeMetadata(taskData, existingTask);
    mergeCollections(taskData, existingTask);
    return taskData;
}

function mergeBasicFields(taskData: Record<string, any>, existingTask: Record<string, any>): void {
    if (!taskData.name && existingTask.name) {
        taskData.name = existingTask.name;
    }
    if (!taskData.description && existingTask.description) {
        taskData.description = existingTask.description;
    }
}

function mergeMetadata(taskData: Record<string, any>, existingTask: Record<string, any>): void {
    if (!taskData.metadata) {
        taskData.metadata = {};
    }
    const existingMeta = existingTask.metadata || {};
    for (const key of Object.keys(existingMeta)) {
        if (taskData.metadata[key] === undefined) {
            taskData.metadata[key] = existingMeta[key];
        }
    }
}

function mergeCollections(taskData: Record<string, any>, existingTask: Record<string, any>): void {
    for (const key of EDIT_COLLECTION_KEYS) {
        if (taskData[key] === undefined && Array.isArray(existingTask[key])) {
            taskData[key] = structuredClone(existingTask[key]);
        }
    }
}

/**
 * Build a Kanbn task metadata object from MCP tool arguments.
 * @param {Record<string, any>} args Raw MCP tool arguments
 * @returns {Record<string, any>} A normalized Kanbn task metadata object
 */
export function buildTaskDataFromArgs(args: Record<string, any>): Record<string, any> {
    if (!args || typeof args !== "object") {
        return {};
    }

    const source = normalizeSource(args);
    const { taskData, metadata } = processEntries(source);
    convertDatesInObject(metadata);
    if (Object.keys(metadata).length > 0) {
        taskData.metadata = metadata;
    }
    const normalizedComments = normalizeDateArray(taskData.comments);
    if (normalizedComments !== undefined) {
        taskData.comments = normalizedComments;
    }
    const normalizedHistory = normalizeDateArray(taskData.history);
    if (normalizedHistory !== undefined) {
        taskData.history = normalizedHistory;
    }
    const normalizedSubTasks = normalizeSubTasks(taskData.subTasks);
    if (normalizedSubTasks !== undefined) {
        taskData.subTasks = normalizedSubTasks;
    }
    return taskData;
}

function normalizeSource(args: Record<string, any>): Record<string, any> {
    let source = { ...args };
    if (source.taskData) {
        let nested = source.taskData;
        if (typeof nested === "string") {
            try {
                nested = JSON.parse(nested);
            } catch { /* no-op: fallback to default */ }
        }
        if (nested && typeof nested === "object") {
            delete source.taskData;
            source = { ...source, ...nested };
        }
    }
    return source;
}

const TASK_TOP_LEVEL_KEYS = new Set(["name", "description", "subTasks", "comments", "relations", "history"]);
const TASK_IGNORE_KEYS = new Set(["path", "column", "targetColumn", "taskId"]);

function processEntries(source: Record<string, any>): { taskData: Record<string, any>; metadata: Record<string, any> } {
    const taskData: Record<string, any> = {};
    const metadata: Record<string, any> = {};

    if (source.metadata && typeof source.metadata === "object") {
        Object.assign(metadata, structuredClone(source.metadata));
    }

    for (const [key, value] of Object.entries(source)) {
        if (value === undefined || TASK_IGNORE_KEYS.has(key) || key === "metadata") {
            continue;
        }
        if (key === "title") {
            if (value && taskData.name === undefined) {
                taskData.name = value;
            }
            continue;
        }
        const cloned = value && typeof value === "object" ? structuredClone(value) : value;
        if (TASK_TOP_LEVEL_KEYS.has(key)) {
            taskData[key] = cloned;
        } else {
            metadata[key] = cloned;
        }
    }
    return { taskData, metadata };
}

function normalizeDateArray(items: any[] | undefined): any[] | undefined {
    if (!Array.isArray(items)) {
        return items;
    }
    return items.map((item: any) => {
        if (item && typeof item.date === "string") {
            return { ...item, date: new Date(item.date) };
        }
        return item;
    });
}


export function normalizeSubTasks(subTasks: any[] | undefined, existingSubTasks?: any[]): any[] | undefined {
    if (!Array.isArray(subTasks)) {
        return subTasks;
    }
    return subTasks.map((sub: any, index: number) => {
        if (typeof sub === "string") {
            return { text: sub, completed: false };
        }
        const rawText = String(sub?.text ?? sub?.name ?? sub?.description ?? "");
        // Smart default: preserve existing text when omitting it
        const resolvedText = (!rawText && existingSubTasks && existingSubTasks[index]?.text)
            ? existingSubTasks[index].text
            : rawText;
        return {
            text: resolvedText,
            completed: Boolean(sub?.completed),
        };
    });
}

/**
 * Resolve sub-task toggle shortcuts: mark a specific subtask complete by index or text match.
 * @param {any[]} existingSubTasks The task's current subtasks array
 * @param {string} [subTaskId] A 0-based index as string (e.g. "0") to toggle
 * @param {string} [subTaskTextMatch] Case-insensitive substring to match against subtask text
 * @returns {any[]} A new array with exactly one entry toggled to completed: true
 * @throws {Error} When no matching subtask is found or parameters are invalid
 */
export function resolveSubTaskToggles(
    existingSubTasks: any[],
    subTaskId?: string,
    subTaskTextMatch?: string
): any[] {
    if (!Array.isArray(existingSubTasks) || existingSubTasks.length === 0) {
        throw new Error(`No subtasks to toggle on this task.`);
    }

    const toggled = existingSubTasks.map((st: any) => ({ ...st, completed: Boolean(st.completed) }));

    if (subTaskId !== undefined && subTaskTextMatch !== undefined) {
        throw new Error(`Cannot use both "subTaskId" and "subTaskTextMatch" — choose one.`);
    }

    if (subTaskId !== undefined) {
        const idx = Number(subTaskId);
        if (!Number.isInteger(idx) || idx < 0 || idx >= existingSubTasks.length) {
            throw new Error(
                `Invalid "subTaskId": "${subTaskId}". Must be a 0-based index between 0 and ${existingSubTasks.length - 1}.`
            );
        }
        toggled[idx].completed = true;
    } else if (subTaskTextMatch !== undefined) {
        const match = String(subTaskTextMatch).toLowerCase();
        const foundIndex = toggled.findIndex((st: any) =>
            typeof st.text === "string" && st.text.toLowerCase().includes(match)
        );
        if (foundIndex === -1) {
            throw new Error(
                `No subtask found matching "${subTaskTextMatch}". Available subtasks: ${toggled.map((st: any) => `"${st.text}"`).join(", ")}`
            );
        }
        toggled[foundIndex].completed = true;
    }

    return toggled;
}

/**
 * Reject sub-task entries that carry no text.
 *
 * Sub-tasks are replaced as a whole collection, so an entry with a missing text would silently
 * blank the existing sub-task it replaced. buildTaskDataFromArgs normalises a missing text to "",
 * which makes that catastrophic replace look benign; this guard turns the silent blanking into a
 * loud, actionable error before anything is written.
 * @param {Record<string, any>} taskData Task data built by buildTaskDataFromArgs
 * @returns {void}
 * @throws {Error} When any sub-task entry has an empty or whitespace-only text
 */
export function assertSubTasksHaveText(taskData: Record<string, any>): void {
    if (!taskData || !Array.isArray(taskData.subTasks)) {
        return;
    }
    taskData.subTasks.forEach((subTask: any, index: number) => {
        if (!subTask || typeof subTask.text !== "string" || subTask.text.trim() === "") {
            throw new Error(
                `Invalid subTasks entry at index ${index}: "text" is required. ` +
                `Sub-tasks are replaced as a whole collection, so an entry with no text would blank the sub-task it replaced. ` +
                `To change completion, resend the full subTasks array with every entry's "text" and "completed".`
            );
        }
    });
}

/**
 * Level-2 section titles the Kanbn task format owns. The library's parseTask treats a level-2
 * heading with one of these exact titles as the real section wherever it appears in the file
 * (src/parse-task.js, getReservedSection), so a description that contains one is hijacked on the
 * next read: the description is truncated at the heading and everything after it is re-parsed as
 * sub-tasks, relations, comments or history.
 */
export const RESERVED_SECTION_TITLES: readonly string[] = [
    "Metadata",
    "Sub-tasks",
    "Relations",
    "Comments",
    "History",
];

/**
 * Match an ATX heading line the same way kanbn's parser does: the heading must start at column 0
 * (an indented heading is not hoisted, so it is safe description content).
 */
const HEADING_REGEX = /^(#{1,6}) (.+)$/;

/**
 * Match the opening or closing line of a fenced code block. Up to 3 leading spaces are allowed, as
 * in CommonMark.
 */
// eslint-disable-next-line sonarjs/slow-regex
const FENCE_REGEX = /^ {0,3}(`{3,}|~{3,})(.*)$/;

/**
 * Whether a fence line opens a code block. A backtick fence's info string can't itself contain a
 * backtick; tilde fences have no such restriction. Mirrors kanbn's parse-markdown.js.
 * @param {RegExpMatchArray} fenceMatch A FENCE_REGEX match
 * @returns {boolean} True when the line opens a fence
 */
function isFenceStart(fenceMatch: RegExpMatchArray): boolean {
    return fenceMatch[1].charAt(0) !== "`" || fenceMatch[2].indexOf("`") === -1;
}

/**
 * Whether a line closes the currently open code block: same character, at least as long, and no
 * info string. Mirrors kanbn's parse-markdown.js.
 * @param {RegExpMatchArray | null} fenceMatch A FENCE_REGEX match, or null
 * @param {{ char: string, length: number }} fence The currently open fence
 * @returns {boolean} True when the line closes the fence
 */
function isFenceEnd(fenceMatch: RegExpMatchArray | null, fence: { char: string; length: number; }): boolean {
    return (
        fenceMatch !== null &&
        fenceMatch[1].charAt(0) === fence.char &&
        fenceMatch[1].length >= fence.length &&
        fenceMatch[2].trim() === ""
    );
}

/**
 * Find the first level-2 heading in a description whose title is a reserved section title.
 *
 * Fenced code blocks are skipped, exactly as kanbn's findHeadings does, so a description that shows
 * the format inside a ``` block is safe and is not flagged. Indented headings are not headings to
 * the parser and so are likewise safe.
 * @param {string} description The description text
 * @returns {string | null} The offending heading line (e.g. "## Sub-tasks"), or null when none
 */
export function findReservedHeadingInDescription(description: string): string | null {
    if (typeof description !== "string" || description === "") {
        return null;
    }

    let fence: { char: string; length: number; } | null = null;
    for (const rawLine of description.split("\n")) {
        const line = rawLine.replace(/\r$/, "");
        const fenceMatch = line.match(FENCE_REGEX);
        if (fence === null) {
            if (fenceMatch && isFenceStart(fenceMatch)) {
                fence = { char: fenceMatch[1].charAt(0), length: fenceMatch[1].length };
                continue;
            }
            const headingMatch = line.match(HEADING_REGEX);
            if (headingMatch && headingMatch[1] === "##" && RESERVED_SECTION_TITLES.includes(headingMatch[2])) {
                return headingMatch[0];
            }
        } else if (isFenceEnd(fenceMatch, fence)) {
            fence = null;
        }
    }
    return null;
}

/**
 * Reject a task description that contains an unfenced level-2 reserved heading.
 *
 * The library cannot round-trip such a description: on the next read it treats the heading as the
 * real section, silently truncating the description and re-parsing the lines that follow as
 * sub-tasks/relations/comments/history. There is no escaping in the format, so the honest fix is to
 * refuse the write with a clear, actionable message instead of letting it corrupt the task. A
 * heading demoted to level 3, indented, or shown inside a fenced code block is safe and accepted.
 * @param {Record<string, any>} taskData Task data built by buildTaskDataFromArgs
 * @returns {void}
 * @throws {Error} When the description contains an unfenced level-2 reserved heading
 */
export function assertDescriptionHasNoReservedHeadings(taskData: Record<string, any>): void {
    const description = taskData?.description;
    const heading = typeof description === "string" ? findReservedHeadingInDescription(description) : null;
    if (!heading) {
        return;
    }
    const reserved = RESERVED_SECTION_TITLES.map((title) => `"## ${title}"`).join(", ");
    throw new Error(
        `Invalid description: it contains the reserved level-2 heading "${heading}", which the Kanbn task format owns. ` +
        `On the next read the library treats it as the real section, so the description would be silently truncated and the lines that follow re-parsed. ` +
        `Reserved headings: ${reserved}. ` +
        `To show a heading like this in a description, demote it (e.g. "### ${heading.slice(3)}") or wrap it in a fenced code block (\`\`\`).`
    );
}