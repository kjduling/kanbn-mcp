import { readyBoard } from "../kanbn/instance.js";
import { jsonResponse, rethrowOperationError } from "../kanbn/response.js";
import { PATH_PROPERTY } from "../kanbn/schema.js";
import { defineTool, ToolHandler } from "../types.js";

/**
 * Result shape for a unified task lookup that may return either a simple or file task.
 */
interface UnifiedTaskResult {
    id: string;
    name: string;
    column: string;
    type: "simple" | "file";
}

/**
 * Try to find a task by name, first as a simple task then as a file task.
 * Returns a single result or null if nothing is found.
 * @param instance The Kanbn instance
 * @param input The name to search for
 * @returns A UnifiedTaskResult or null
 */
export async function findSimpleTaskWithFallback(
    instance: any,
    input: string,
): Promise<UnifiedTaskResult | null> {
    // Step 1: Try simple task lookup first
    const findFn = instance.findSimpleTasks || instance.listSimpleTasks;
    if (typeof findFn === "function") {
        const simpleResults = await findFn.call(instance, input);
        if (simpleResults && Array.isArray(simpleResults) && simpleResults.length === 1) {
            const match = simpleResults[0];
            return {
                id: match.text || match.id || "",
                name: match.text || "",
                column: match.column || "",
                type: "simple",
            };
        }
    }

    // Step 2: Fall back to file task search by name
    try {
        const matches = await instance.search({ name: input });
        if (matches && Array.isArray(matches) && matches.length === 1) {
            const match = matches[0];
            return {
                id: match.id || "",
                name: match.name || "",
                column: match.column || "",
                type: "file",
            };
        }
    } catch {
        // File task search may fail if the board isn't ready — that's fine, return null
    }

    return null;
}

/**
 * Handle the "kanbn_find_task_by_name" MCP tool call: find a task by name across both simple
 * (non-file column lines) and file-based tasks in a single call.
 * @param {Record<string, any>} args MCP tool arguments
 * @returns {Promise<McpResponse>} The MCP content response
 */
export const handleKanbnFindTaskByName: ToolHandler = async (args) => {
    const { instance } = await readyBoard(args);
    const input = args.input as string | undefined;

    if (!input || typeof input !== "string" || !input.trim()) {
        throw new Error(`Missing or empty "input" parameter`);
    }

    // Step 1: Try simple task lookup first
    const findFn = instance.findSimpleTasks || instance.listSimpleTasks;
    let simpleResults: any[] | null = null;
    if (typeof findFn === "function") {
        try {
            simpleResults = await findFn.call(instance, input);
        } catch {
            // Ignore — fall through to file task search
        }
    }

    // If exactly one simple task matches, return it immediately
    if (simpleResults && Array.isArray(simpleResults) && simpleResults.length === 1) {
        const match = simpleResults[0];
        return jsonResponse({
            id: match.text || match.id || "",
            name: match.text || "",
            column: match.column || "",
            type: "simple",
            ...match,
        });
    }

    // Step 2: Search file tasks by name
    let fileResults: any[] | null = null;
    try {
        fileResults = await instance.search({ name: input });
    } catch (error) {
        return rethrowOperationError(`Failed to search for task "${input}"`, error);
    }

    // Combine results for ambiguous cases
    const allCandidates: UnifiedTaskResult[] = [];

    if (simpleResults && Array.isArray(simpleResults)) {
        for (const match of simpleResults) {
            allCandidates.push({
                id: match.text || match.id || "",
                name: match.text || "",
                column: match.column || "",
                type: "simple",
            });
        }
    }

    if (fileResults && Array.isArray(fileResults)) {
        for (const match of fileResults) {
            allCandidates.push({
                id: match.id || "",
                name: match.name || "",
                column: match.column || "",
                type: "file",
            });
        }
    }

    // Handle results
    if (allCandidates.length === 0) {
        throw new Error(`No task found matching "${input}"`);
    }

    if (allCandidates.length === 1) {
        return jsonResponse(allCandidates[0]);
    }

    // Multiple matches — return candidates with ambiguity flag
    return jsonResponse({
        candidates: allCandidates,
        ambiguous: true,
        count: allCandidates.length,
    });
};

// Tool definitions
const findTaskByNameTool = defineTool(
    "kanbn_find_task_by_name",
    "Find a task by name across both simple (non-file column lines) and file-based tasks in a single call.",
    handleKanbnFindTaskByName,
    {
        path: PATH_PROPERTY,
        input: { type: "string", description: "Task name or title to search for" },
    },
    ["input"],
);

export { findTaskByNameTool };
