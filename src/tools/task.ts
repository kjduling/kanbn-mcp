import { getRequiredString } from "../kanbn/args.js";
import { resolveColumnName } from "../kanbn/columns.js";
import { getIndexMethod, readyBoard } from "../kanbn/instance.js";
import { jsonResponse, textResponse } from "../kanbn/response.js";
import { COMMENTS_PROPERTY, PATH_PROPERTY, RELATIONS_PROPERTY, SUBTASKS_PROPERTY } from "../kanbn/schema.js";
import { assertDescriptionHasNoReservedHeadings, assertSubTasksHaveText, buildTaskDataFromArgs, mergeExistingTaskData, normalizeSubTasks, resolveSubTaskToggles } from "../kanbn/taskData.js";
import { applyDerivedProgress, deriveProgress, isCompletedColumn, progressOverrideNote, progressWarning } from "../kanbn/progress.js";
import { aliasTool, defineTool, ToolDefinition, ToolHandler } from "../types.js";

/**
 * Handle the "kanbn_create_task" MCP tool call: create a task, falling back to the first column
 * when none is given.
 * @param {Record<string, any>} args MCP tool arguments
 * @returns {Promise<McpResponse>} The MCP content response
 */
export const handleKanbnCreateTask: ToolHandler = async (args) => {
    const { instance } = await readyBoard(args, false);

    const taskData = buildTaskDataFromArgs(args);
    assertSubTasksHaveText(taskData);
    assertDescriptionHasNoReservedHeadings(taskData);
    let column = args.column || args.col || taskData.column || taskData.metadata?.column;

    if (taskData.metadata) {
        delete taskData.metadata.column;
    }
    delete taskData.column;

    if (!column) {
        // Column fallback: read the board index and pick its first column. Failing loudly here beats
        // creating a column-less task the caller never asked for.
        try {
            const getIndexFn = getIndexMethod(instance);
            if (typeof getIndexFn === "function") {
                const index = await getIndexFn.call(instance);
                const rawCols = index?.columns;
                const cols = rawCols ? (Array.isArray(rawCols) ? rawCols : Object.keys(rawCols)) : [];
                const col0 = cols.length > 0 ? cols[0] : null;
                if (col0) {
                    column = typeof col0 === "string" ? col0 : (col0.name || col0.id);
                }
            }
        } catch (error) {
            throw new Error(`Failed to determine fallback column for kanbn_create_task: ${(error as Error).message}`);
        }
    }

    const createFn = instance.createTask || instance.create || instance.addTask;
    if (typeof createFn !== "function") {
        throw new TypeError(`No createTask method found on Kanbn instance`);
    }

    if (column) {
        column = await resolveColumnName(instance, column);
    }

    // Progress is derived, never typed: compute it now so it is correct from the first write, and
    // warn when a caller drops an incomplete task straight into a completed column.
    let inCompletedColumn = false;
    const getIndexFn = getIndexMethod(instance);
    if (typeof getIndexFn === "function") {
        try {
            inCompletedColumn = isCompletedColumn(await getIndexFn.call(instance), column);
        } catch { /* no-op: fallback to default */ }
    }
    const suppliedProgress = taskData.metadata?.progress;
    const progress = applyDerivedProgress(taskData, inCompletedColumn);

    let createdTaskId: any;
    if (column) {
        createdTaskId = await createFn.call(instance, taskData, column);
    } else {
        createdTaskId = await createFn.call(instance, taskData);
    }

    const taskIdStr = typeof createdTaskId === "string"
        ? createdTaskId
        : (createdTaskId?.id || createdTaskId?.name || String(createdTaskId));

    const taskName = taskData.name || taskData.title || taskIdStr;

    const notes: string[] = [];
    if (inCompletedColumn) {
        const warning = progressWarning(taskIdStr, progress, taskData.subTasks);
        if (warning) notes.push(warning);
    }
    const overrideNote = progressOverrideNote(suppliedProgress, progress);
    if (overrideNote) notes.push(overrideNote);

    const extra = notes.length ? `\n\n${notes.join("\n")}` : "";
    return textResponse(`Created task "${taskName}" (${taskIdStr})${extra}`);
};

/**
 * Handle the "kanbn_delete_task" MCP tool call: delete a task (or act on an already-archived one).
 * @param {Record<string, any>} args MCP tool arguments
 * @returns {Promise<McpResponse>} The MCP content response
 */
export const handleKanbnDeleteTask: ToolHandler = async (args) => {
    const { instance } = await readyBoard(args, false);
    const taskId = getRequiredString(args, "taskId");

    const force = Boolean(args.force);

    const deleteFn = instance.deleteTask || instance.removeTask || instance.delete;
    if (typeof deleteFn !== "function") {
        throw new TypeError(`No deleteTask method found on Kanbn instance`);
    }

    await deleteFn.call(instance, taskId, force);

    return textResponse(`Deleted task "${taskId}"${force ? " (forced)" : ""}`);
};

/**
 * Resolve the archive method (archive or delete) available on a Kanbn instance.
 * @param {any} instance A Kanbn instance
 * @returns {((taskId: string) => unknown) | undefined} The archive method, if present
 */
export function getArchiveMethod(instance: any): ((taskId: string) => unknown) | undefined {
    return instance?.archiveTask ?? instance?.archive;
}

/**
 * Handle the "kanbn_archive_task" MCP tool call: archive a task.
 * @param {Record<string, any>} args MCP tool arguments
 * @returns {Promise<McpResponse>} The MCP content response
 */
export const handleKanbnArchiveTask: ToolHandler = async (args) => {
    const { instance } = await readyBoard(args, false);
    const taskId = getRequiredString(args, "taskId");

    const archiveFn = getArchiveMethod(instance);
    if (typeof archiveFn !== "function") {
        throw new TypeError(`No archiveTask method found on Kanbn instance`);
    }

    await archiveFn.call(instance, taskId);

    return textResponse(`Archived task "${taskId}"`);
};

/**
 * Handle the "kanbn_unarchive_task" / "kanbn_restore_task" MCP tool call: unarchive a task.
 * @param {Record<string, any>} args MCP tool arguments
 * @returns {Promise<McpResponse>} The MCP content response
 */
export const handleKanbnUnarchiveTask: ToolHandler = async (args) => {
    const { instance } = await readyBoard(args, false);
    const taskId = getRequiredString(args, "taskId");

    const restoreFn = instance.restoreTask || instance.restore || instance.unarchiveTask;
    if (typeof restoreFn !== "function") {
        throw new TypeError(`No restoreTask method found on Kanbn instance`);
    }

    await restoreFn.call(instance, taskId);

    return textResponse(`Unarchived task "${taskId}"`);
};

/**
 * Handle the "kanbn_get_task" MCP tool call: retrieve a task by id.
 * @param {Record<string, any>} args MCP tool arguments
 * @returns {Promise<McpResponse>} The MCP content response
 */
export const handleKanbnGetTask: ToolHandler = async (args) => {
    const { instance } = await readyBoard(args, false);
    const taskId = getRequiredString(args, "taskId");

    const getFn = instance.getTask || instance.get || instance.fetchTask;
    if (typeof getFn !== "function") {
        throw new TypeError(`No getTask method found on Kanbn instance`);
    }

    const task = await getFn.call(instance, taskId);

    return jsonResponse(task);
};

/**
 * Handle the "kanbn_edit_task" MCP tool call: edit fields on an existing task.
 * @param {Record<string, any>} args MCP tool arguments
 * @returns {Promise<McpResponse>} The MCP content response
 */
export const handleKanbnEditTask: ToolHandler = async (args) => {
    const { instance } = await readyBoard(args, false);
    const taskId = getRequiredString(args, "taskId");

    const taskData = buildTaskDataFromArgs(args);
    if (Object.keys(taskData).length === 0) {
        throw new Error(`No fields provided to edit`);
    }
    // Smart default: preserve existing text when subtask entries omit it
    if (Boolean(args.preserveTextOnOmit) && Array.isArray(taskData.subTasks)) {
        const getFn = instance.getTask || instance.get || instance.fetchTask;
        let existingSubTasks: any[] = [];
        if (typeof getFn === "function") {
            try {
                const existingTask = await getFn.call(instance, taskId);
                existingSubTasks = Array.isArray(existingTask?.subTasks) ? existingTask.subTasks : [];
            } catch { /* no-op: nothing to preserve */ }
        }
        if (existingSubTasks.length > 0) {
            taskData.subTasks = normalizeSubTasks(taskData.subTasks, existingSubTasks);
        }
    }

    // Shortcut processing — these are mutually exclusive with a direct subTasks array
    const completeSubTasks = Boolean(args.completeSubTasks);
    const subTaskId = args.subTaskId;
    const subTaskTextMatch = args.subTaskTextMatch;

    if (completeSubTasks || subTaskId !== undefined || subTaskTextMatch !== undefined) {
        // Validate mutual exclusivity: shortcuts can't be mixed with a direct subTasks array
        if (Array.isArray(taskData.subTasks)) {
            throw new TypeError(`Cannot use shortcut parameters (completeSubTasks, subTaskId, subTaskTextMatch) together with a subTasks array. Choose either shortcuts OR a full subTasks array.`);
        }

        // Shortcuts require reading the existing task to know its subtasks
        const getFn = instance.getTask || instance.get || instance.fetchTask;
        if (typeof getFn !== "function") {
            throw new TypeError(`No getTask method found on Kanbn instance`);
        }

        let existingTask: any;
        try {
            existingTask = await getFn.call(instance, taskId);
        } catch (err: any) {
            throw new Error(`Cannot use subtask shortcuts: failed to read task "${taskId}": ${String(err?.message || err)}`);
        }

        if (!existingTask || typeof existingTask !== "object") {
            throw new Error(`Cannot use subtask shortcuts: task "${taskId}" could not be read.`);
        }

        const existingSubTasks = Array.isArray(existingTask.subTasks) ? existingTask.subTasks : [];

        if (completeSubTasks && existingSubTasks.length > 0) {
            // Mark ALL subtasks complete
            taskData.subTasks = existingSubTasks.map((st: any) => ({ text: st.text, completed: true }));
        } else if (completeSubTasks && existingSubTasks.length === 0) {
            // No-op: nothing to complete
        } else if (subTaskId !== undefined || subTaskTextMatch !== undefined) {
            // Toggle a single subtask by index or text match
            taskData.subTasks = resolveSubTaskToggles(existingSubTasks, subTaskId, subTaskTextMatch);
        }
        // Shortcuts have built-in validation; skip the normal assertSubTasksHaveText for subTasks
        // (the shortcuts always produce valid entries with text)
    } else {
        // Normal flow: validate subtask text
        assertSubTasksHaveText(taskData);
    }
    // Capture any caller-supplied progress now: the merge below backfills the existing value, and we
    // only want to note a genuine caller override, not the routine recomputation.
    const suppliedProgress = taskData.metadata?.progress;

    const getFn = instance.getTask || instance.get || instance.fetchTask;
    // The task's column lives in the index, not the task file: getTask does not hydrate it, so ask
    // the instance which column currently holds this task.
    let existingColumn: string | undefined;
    const findColumnFn = instance.findTaskColumn;
    if (typeof findColumnFn === "function") {
        try {
            existingColumn = await findColumnFn.call(instance, taskId);
        } catch { /* no-op: fallback to default */ }
    }
    if (typeof getFn === "function") {
        try {
            const existingTask = await getFn.call(instance, taskId);
            if (existingTask && typeof existingTask === "object") {
                // Merge-back: name/description/metadata AND the relations/subTasks/comments
                // collections are backfilled from the existing task unless the caller supplied
                // them, so a partial edit never silently wipes data it didn't mention.
                // Supplying a collection still replaces that whole collection (library semantics).
                mergeExistingTaskData(taskData, existingTask);
            }
        } catch (err: any) {
            const msg = String(err?.message || err);
            // Distinguish "task file not found" from "task file unparseable"
            const isFileNotFound = msg.includes("Couldn't access task file") || msg.includes("ENOENT") || msg.includes("not found");
            const isParseError = !isFileNotFound && (
                msg.includes("parse task") ||
                msg.includes("Unable to parse") ||
                msg.toLowerCase().includes("parse") ||
                msg.includes("invalid markdown") ||
                msg.includes("invalid front matter") ||
                msg.includes("invalid metadata") ||
                msg.includes("missing a name heading") ||
                msg.includes("must contain a list") ||
                msg.includes("unable to parse") ||
                msg.includes("data is null") ||
                msg.includes("data is not a string")
            );
            if (isParseError) {
                throw new Error(`Failed to parse task file for "${taskId}": ${msg}`);
            }
            if (isFileNotFound) {
                // Task file doesn't exist but task is in index; proceed with provided fields
                // (library will validate required fields like name)
            } else {
                // Unknown error - re-throw with context
                throw new Error(`Failed to read task "${taskId}": ${msg}`);
            }
        }
    }

    // Guard after the merge: a caller-supplied description is checked, and a backfilled one is safe
    // because the parser has already stripped any reserved heading from it.
    assertDescriptionHasNoReservedHeadings(taskData);

    if (taskData.name) {
        const getIndexFn = getIndexMethod(instance);
        if (typeof getIndexFn === "function") {
            try {
                const index = await getIndexFn.call(instance);
                const cols = index?.columns || index;
                if (typeof cols === "object" && !Array.isArray(cols)) {
                    for (const colTasks of Object.values(cols)) {
                        const taskIds = Array.isArray(colTasks) ? colTasks : (colTasks as any)?.tasks || [];
                        if (Array.isArray(taskIds)) {
                            for (const id of taskIds) {
                                if (typeof id === "string" && id.toLowerCase() === taskData.name.toLowerCase().replace(/\s+/g, "-")) {
                                    if (id !== taskId) {
                                        throw new Error(`Cannot rename task: a task with name "${taskData.name}" already exists`);
                                    }
                                }
                            }
                        }
                    }
                }
            } catch (err: any) {
                if (err.message?.startsWith("Cannot rename task:")) {
                    throw err;
                }
                // Index error is non-fatal; let editTask handle it
            }
        }
    }

    const editFn = instance.editTask || instance.updateTask || instance.edit || instance.update;
    if (typeof editFn !== "function") {
        throw new TypeError(`No editTask method found on Kanbn instance`);
    }

    // Recompute progress from the merged sub-tasks and the task's column, so an edit can never leave
    // progress stale (and a ticket resting in a completed column reports if it isn't really done).
    let inCompletedColumn = false;
    const getIndexFn = getIndexMethod(instance);
    if (typeof getIndexFn === "function") {
        try {
            inCompletedColumn = isCompletedColumn(await getIndexFn.call(instance), existingColumn);
        } catch { /* no-op: fallback to default */ }
    }
    const progress = applyDerivedProgress(taskData, inCompletedColumn);

    await editFn.call(instance, taskId, taskData);

    const notes: string[] = [];
    if (inCompletedColumn) {
        const warning = progressWarning(taskId, progress, taskData.subTasks);
        if (warning) notes.push(warning);
    }
    const overrideNote = progressOverrideNote(suppliedProgress, progress);
    if (overrideNote) notes.push(overrideNote);

    const extra = notes.length ? `\n\n${notes.join("\n")}` : "";
    return textResponse(`Edited task "${taskId}"${extra}`);
};

/**
 * Normalise a relation type the same way Kanbn does: trimmed, lowercased and kebab-cased.
 * @param {string} type The relation type text
 * @returns {string} The normalised relation type
 */
export function normaliseRelationType(type: string): string {
    return String(type || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "-");
}

/**
 * Slugify a task reference for tolerant relation matching (spaces vs hyphens, case).
 * @param {string} taskId A task id or name
 * @returns {string} The slugified reference
 */
function slugifyTaskId(taskId: string): string {
    return String(taskId || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "-");
}

/**
 * Whether two task references refer to the same task (exact match or slug match).
 * @param {string} a Reference a
 * @param {string} b Reference b
 * @returns {boolean} True when the references match
 */
function sameTask(a: string, b: string): boolean {
    return String(a) === String(b) || slugifyTaskId(a) === slugifyTaskId(b);
}

/**
 * Read the current relations array for a task, defaulting to an empty list.
 * @param {any} instance A Kanbn instance
 * @param {string} taskId The task id
 * @returns {Promise<any[]>} The task's relations
 */
async function getTaskRelations(instance: any, taskId: string): Promise<any[]> {
    const getFn = instance.getTask || instance.get || instance.fetchTask;
    if (typeof getFn !== "function") {
        throw new TypeError(`No getTask method found on Kanbn instance`);
    }
    const task = await getFn.call(instance, taskId);
    return Array.isArray(task?.relations) ? structuredClone(task.relations) : [];
}

/**
 * Throw a clear "missing task" error mirroring Kanbn's own dependency validation, used when a
 * relation points at something that doesn't exist on the board.
 * @param {string} sourceTaskId The task being edited
 * @param {string} targetTaskId The relation target that couldn't be found
 * @returns {never}
 */
function throwMissingRelationTarget(sourceTaskId: string, targetTaskId: string): never {
    throw new Error(`Task "${sourceTaskId}" relates to missing task "${targetTaskId}"`);
}

/**
 * Verify a relation target exists on the board, throwing a clear error when it doesn't.
 * @param {any} instance A Kanbn instance
 * @param {string} sourceTaskId The task being edited
 * @param {string} targetTaskId The relation target to check
 * @returns {Promise<void>}
 */
async function ensureRelationTargetExists(instance: any, sourceTaskId: string, targetTaskId: string): Promise<void> {
    const getFn = instance.getTask || instance.get || instance.fetchTask;
    if (typeof getFn === "function") {
        try {
            await getFn.call(instance, targetTaskId);
        } catch {
            throwMissingRelationTarget(sourceTaskId, targetTaskId);
        }
    }
}

/**
 * Handle the "kanbn_add_relation" MCP tool call: append a relation unless an identical one already
 * exists. Read-modify-write: the full relations array is re-supplied to editTask, which preserves
 * every other task field.
 * @param {Record<string, any>} args MCP tool arguments
 * @returns {Promise<McpResponse>} The MCP content response
 */
export const handleKanbnAddRelation: ToolHandler = async (args) => {
    const taskId = getRequiredString(args, "taskId");
    const targetTask = getRequiredString(args, "task");
    const type = getRequiredString(args, "type");

    const { instance } = await readyBoard(args, false);
    await ensureRelationTargetExists(instance, taskId, targetTask);

    const current = await getTaskRelations(instance, taskId);
    const normalisedType = normaliseRelationType(type);

    const alreadyPresent = current.some(
        (relation) =>
            relation &&
            sameTask(relation.task, targetTask) &&
            normaliseRelationType(relation.type) === normalisedType
    );
    if (alreadyPresent) {
        return textResponse(`Relation ${normalisedType} -> ${targetTask} already exists on task "${taskId}"`);
    }

    await handleKanbnEditTask({ path: args.path, taskId, relations: [...current, { task: targetTask, type: normalisedType }] });
    return textResponse(`Added relation ${normalisedType} -> ${targetTask} to task "${taskId}"`);
};

/**
 * Handle the "kanbn_remove_relation" MCP tool call: drop matching relation edges. A type filters
 * the removal; omitting it removes every relation to the given task.
 * @param {Record<string, any>} args MCP tool arguments
 * @returns {Promise<McpResponse>} The MCP content response
 */
export const handleKanbnRemoveRelation: ToolHandler = async (args) => {
    const taskId = getRequiredString(args, "taskId");
    const targetTask = getRequiredString(args, "task");

    const { instance } = await readyBoard(args, false);
    const current = await getTaskRelations(instance, taskId);

    const typeMatch = args.type !== undefined && args.type !== null && String(args.type).trim() !== ""
        ? normaliseRelationType(String(args.type))
        : null;

    const kept = current.filter(
        (relation) =>
            !(relation && sameTask(relation.task, targetTask) &&
                (typeMatch === null || normaliseRelationType(relation.type) === typeMatch))
    );

    const removed = current.length - kept.length;
    if (removed === 0) {
        return textResponse(`No matching relations to remove from task "${taskId}"`);
    }

    await handleKanbnEditTask({ path: args.path, taskId, relations: kept });
    return textResponse(`Removed ${removed} relation${removed === 1 ? "" : "s"} from task "${taskId}"`);
};

/**
 * Handle the "kanbn_set_relations" MCP tool call: authoritatively replace a task's whole relations
 * collection. Passing an empty array clears all relations.
 * @param {Record<string, any>} args MCP tool arguments
 * @returns {Promise<McpResponse>} The MCP content response
 */
export const handleKanbnSetRelations: ToolHandler = async (args) => {
    const taskId = getRequiredString(args, "taskId");
    if (!Array.isArray(args.relations)) {
        throw new TypeError(`Missing required parameter: relations (array of {task, type})`);
    }

    const { instance } = await readyBoard(args, false);

    const relations = args.relations.map((relation: any, index: number) => {
        const task = relation?.task;
        const type = relation?.type;
        if (typeof task !== "string" || task.trim() === "" || typeof type !== "string" || type.trim() === "") {
            throw new TypeError(`Invalid relation at index ${index}: expected {task: string, type: string}`);
        }
        return { task: task.trim(), type: normaliseRelationType(type) };
    });

    for (const relation of relations) {
        await ensureRelationTargetExists(instance, taskId, relation.task);
    }

    await handleKanbnEditTask({ path: args.path, taskId, relations });
    return textResponse(`Set ${relations.length} relation${relations.length === 1 ? "" : "s"} on task "${taskId}"`);
};

/**
 * Re-sync a task's derived progress after it changed columns.
 *
 * Fetches the task's sub-tasks and the board's completed columns, derives the progress it should
 * carry in `column`, writes it via the edit path, and returns the inputs so the caller can warn
 * when incomplete work has been parked in a completed column.
 * @param {any} instance A Kanbn instance
 * @param {string | undefined} path The board path (for the edit call)
 * @param {string} taskId The task id
 * @param {string} column The column the task now sits in
 * @returns {Promise<{ progress: number; subTasks: any; inCompletedColumn: boolean }>} The resync inputs
 */
async function resyncProgressAfterMove(instance: any, path: string | undefined, taskId: string, column: string) {
    const getFn = instance.getTask || instance.get || instance.fetchTask;
    let subTasks: any;
    if (typeof getFn === "function") {
        try {
            subTasks = (await getFn.call(instance, taskId))?.subTasks;
        } catch { /* no-op: fallback to default */ }
    }
    let inCompletedColumn = false;
    const getIndexFn = getIndexMethod(instance);
    if (typeof getIndexFn === "function") {
        try {
            inCompletedColumn = isCompletedColumn(await getIndexFn.call(instance), column);
        } catch { /* no-op: fallback to default */ }
    }
    const progress = deriveProgress(subTasks, inCompletedColumn);
    await handleKanbnEditTask({ path, taskId, progress });
    return { progress, subTasks, inCompletedColumn };
}

/**
 * Handle the "kanbn_move_task" MCP tool call: move a task between columns.
 * @param {Record<string, any>} args MCP tool arguments
 * @returns {Promise<McpResponse>} The MCP content response
 */
export const handleKanbnMoveTask: ToolHandler = async (args) => {
    const { instance } = await readyBoard(args, false);
    const taskId = args.taskId as string;
    const targetColumn = args.targetColumn || args.column || args.col;
    if (typeof taskId !== "string" || taskId.length === 0) {
        throw new TypeError(`Missing required parameter: taskId`);
    }
    if (typeof targetColumn !== "string" || targetColumn.length === 0) {
        throw new TypeError(`Missing required parameter: targetColumn`);
    }

    const moveFn = instance.moveTask || instance.move;
    if (typeof moveFn !== "function") {
        throw new TypeError(`No moveTask method found on Kanbn instance`);
    }

    const resolvedColumn = await resolveColumnName(instance, targetColumn);

    await moveFn.call(instance, taskId, resolvedColumn);

    // Re-sync the derived progress for the new column, and warn when incomplete work has just been
    // parked in a completed column (a common "Done at 0%" accident).
    const { progress, subTasks, inCompletedColumn } = await resyncProgressAfterMove(instance, args.path, taskId, resolvedColumn);

    const warning = inCompletedColumn ? progressWarning(taskId, progress, subTasks) : null;
    const extra = warning ? `\n\n${warning}` : "";
    return textResponse(`Moved task ${taskId} to column "${resolvedColumn}"${extra}`);
};

/**
 * Handle the "kanbn_rename_task" MCP tool call: rename a task, optionally moving it.
 * @param {Record<string, any>} args MCP tool arguments
 * @returns {Promise<McpResponse>} The MCP content response
 */
export const handleKanbnRenameTask: ToolHandler = async (args) => {
    const { instance } = await readyBoard(args, false);
    const taskId = getRequiredString(args, "taskId");
    const newName = args.newName as string;
    if (typeof newName !== "string" || newName.trim().length === 0) {
        throw new TypeError(`Missing required parameter: newName`);
    }

    const renameFn = instance.renameTask || instance.rename;
    if (typeof renameFn !== "function") {
        throw new TypeError(`No renameTask method found on Kanbn instance`);
    }

    const newTaskId = await renameFn.call(instance, taskId, newName);

    const targetColumn = args.column as string | undefined;
    if (targetColumn) {
        const moveFn = instance.moveTask || instance.move;
        if (typeof moveFn !== "function") {
            throw new TypeError(`No moveTask method found on Kanbn instance`);
        }
        const resolvedColumn = await resolveColumnName(instance, targetColumn);
        await moveFn.call(instance, newTaskId, resolvedColumn, args.position ?? null);
        await resyncProgressAfterMove(instance, args.path, newTaskId, resolvedColumn);
    }

    return textResponse(`Renamed task ${taskId} to "${newName}" (new id: ${newTaskId})`);
};

const taskTools: ToolDefinition[] = [
    defineTool(
        "kanbn_create_task",
        "Create a new task on the Kanbn board. The 'name' field is required; all other fields are optional.",
        handleKanbnCreateTask,
        {
            path: PATH_PROPERTY,
            taskData: { type: "object", description: "Kanbn task metadata object" },
            column: { type: "string", description: "Target column for the new task (optional; defaults to the board's first column)" },
            name: { type: "string", description: "Task title (required)" },
            description: { type: "string", description: "Task detailed description" },
            assigned: { type: "string", description: "Assignee" },
            subTasks: SUBTASKS_PROPERTY,
            comments: COMMENTS_PROPERTY,
            relations: RELATIONS_PROPERTY,
        },
        ["name"],
    ),
    defineTool(
        "kanbn_move_task",
        "Move an existing task to a different column.",
        handleKanbnMoveTask,
        {
            path: PATH_PROPERTY,
            taskId: { type: "string", description: "ID or filename of the task" },
            targetColumn: { type: "string", description: "Column to move the task into" },
        },
        ["taskId", "targetColumn"],
    ),
    defineTool(
        "kanbn_rename_task",
        "Rename an existing task on the Kanbn board.",
        handleKanbnRenameTask,
        {
            path: PATH_PROPERTY,
            taskId: { type: "string", description: "ID or filename of the task to rename" },
            newName: { type: "string", description: "New task title" },
            column: { type: "string", description: "Optional column to move the task into after renaming" },
            position: { type: "number", description: "Optional position within the target column" },
        },
        ["taskId", "newName"],
    ),
    defineTool(
        "kanbn_delete_task",
        "Delete a task from the Kanbn board.",
        handleKanbnDeleteTask,
        {
            path: PATH_PROPERTY,
            taskId: { type: "string", description: "ID or filename of the task to delete" },
            force: { type: "boolean", description: "Force deletion without confirmation" },
        },
        ["taskId"],
    ),
    defineTool(
        "kanbn_archive_task",
        "Archive a task on the Kanbn board.",
        handleKanbnArchiveTask,
        {
            path: PATH_PROPERTY,
            taskId: { type: "string", description: "ID or filename of the task to archive" },
        },
        ["taskId"],
    ),
    defineTool(
        "kanbn_get_task",
        "Retrieve details of a specific task from the Kanbn board.",
        handleKanbnGetTask,
        {
            path: PATH_PROPERTY,
            taskId: { type: "string", description: "ID or filename of the task to retrieve" },
        },
        ["taskId"],
    ),
    defineTool(
        "kanbn_edit_task",
        "Edit an existing task on the Kanbn board.",
        handleKanbnEditTask,
        {
            path: PATH_PROPERTY,
            taskId: { type: "string", description: "ID or filename of the task to edit" },
            name: { type: "string", description: "Task title" },
            description: { type: "string", description: "Task detailed description" },
            assigned: { type: "string", description: "Assignee" },
            due: { type: "string", description: "Due date (ISO string)" },
            started: { type: "string", description: "Start date (ISO string)" },
            completed: { type: "string", description: "Completion date (ISO string)" },
            progress: { type: "number", description: "Progress (0-1)" },
            plannedStart: { type: "string", description: "Planned start date (ISO string)" },
            plannedFinish: { type: "string", description: "Planned finish date (ISO string)" },
            tags: { type: "array", items: { type: "string" }, description: "Tags array" },
            subTasks: SUBTASKS_PROPERTY,
            comments: COMMENTS_PROPERTY,
            relations: RELATIONS_PROPERTY,
            completeSubTasks: { type: "boolean", description: "When true, marks ALL subtasks as complete without requiring a subTasks array. Covers the common case of finishing all work on a task." },
            subTaskId: { type: "string", description: "Complete a specific subtask by its 0-based index position (e.g. '0', '1'). Mutually exclusive with completeSubTasks and subTaskTextMatch." },
            subTaskTextMatch: { type: "string", description: "Complete the first subtask whose text contains this string (case-insensitive). Mutually exclusive with completeSubTasks and subTaskId." },
            preserveTextOnOmit: { type: "boolean", description: "When true and text is omitted from a subtask entry, auto-fill it from the existing task's subtask at that position instead of throwing an error." },
        },
        ["taskId"],
    ),
    defineTool(
        "kanbn_add_relation",
        "Add a relation edge (e.g. {task, type: 'depends-on'}) to a task. Merges: existing relations are preserved and only the new edge is appended.",
        handleKanbnAddRelation,
        {
            path: PATH_PROPERTY,
            taskId: { type: "string", description: "ID or filename of the task to add the relation to" },
            task: { type: "string", description: "Target task ID the relation points to" },
            type: { type: "string", description: "Relation type, e.g. 'depends-on' or 'blocks' (normalised to kebab-case)" },
        },
        ["taskId", "task", "type"],
    ),
    defineTool(
        "kanbn_remove_relation",
        "Remove relation edge(s) from a task. A type filters the removal; omitting it removes every relation to the given task.",
        handleKanbnRemoveRelation,
        {
            path: PATH_PROPERTY,
            taskId: { type: "string", description: "ID or filename of the task to remove the relation from" },
            task: { type: "string", description: "Target task ID to drop relations to" },
            type: { type: "string", description: "Optional relation type to filter which edges are removed" },
        },
        ["taskId", "task"],
    ),
    defineTool(
        "kanbn_set_relations",
        "Authoritatively replace a task's entire relations collection with the supplied array. An empty array clears all relations. This is replace-all: supply every desired edge.",
        handleKanbnSetRelations,
        {
            path: PATH_PROPERTY,
            taskId: { type: "string", description: "ID or filename of the task to set relations on" },
            relations: RELATIONS_PROPERTY,
        },
        ["taskId", "relations"],
    ),
];

const unarchiveTaskTool = defineTool(
    "kanbn_unarchive_task",
    "Unarchive a task on the Kanbn board.",
    handleKanbnUnarchiveTask,
    {
        path: PATH_PROPERTY,
        taskId: { type: "string", description: "ID or filename of the task to unarchive" },
    },
    ["taskId"],
);

const archiveTools: ToolDefinition[] = [
    unarchiveTaskTool,
    aliasTool(unarchiveTaskTool, "kanbn_restore_task", "Alias for kanbn_unarchive_task."),
];

export { taskTools };
export { archiveTools };