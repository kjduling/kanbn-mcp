import { describe, it, expect } from "vitest";
import {
    defaultAnswers,
    skillPlaceholderAnswers,
    promptLoop,
    collectAnswers,
} from "../src/setup/questions.js";

// ---- helpers ---------------------------------------------------------------

interface MockPromptRunner {
    ask: (question: string) => Promise<string>;
    write?: (text: string) => void;
    note?: (text: string) => void;
}

function makeRunner(answers: string[]): MockPromptRunner {
    let idx = 0;
    return {
        ask: async () => answers[idx++] ?? "",
        write: () => {},
        note: () => {},
    };
}

// ---- defaultAnswers / skillPlaceholderAnswers ------------------------------

describe("defaultAnswers", () => {
    it("returns sensible defaults for a board root", () => {
        const answers = defaultAnswers("/tmp/my-board");
        expect(answers.boardRoot).toBe("/tmp/my-board");
        expect(answers.projectName).toBe("my-board");
        expect(answers.columns.length).toBe(5);
        expect(answers.typeTags.length).toBe(4);
        expect(answers.priorityTags.length).toBe(4);
        expect(answers.tagStyle).toBe("prefixed");
        expect(answers.enforceTags).toBe(false);
        expect(answers.wipLimits).toEqual({});
        expect(answers.customFields).toEqual([]);
        expect(answers.mirrorRelations).toBe(true);
    });

    it("uses 'Kanbn' when the directory name is empty", () => {
        const answers = defaultAnswers("/");
        expect(answers.projectName).toBe("Kanbn");
    });
});

describe("skillPlaceholderAnswers", () => {
    it("returns defaults with placeholder boardRoot and projectName", () => {
        const answers = skillPlaceholderAnswers();
        expect(answers.boardRoot).toBe("the project root containing the .kanbn directory");
        expect(answers.projectName).toBe("Kanbn");
    });
});

// ---- promptLoop ------------------------------------------------------------

describe("promptLoop — happy paths (keep defaults)", () => {
    it("accepts all defaults via empty strings", async () => {
        const runner = makeRunner(["", "", "", "", "", "", "", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        // All defaults preserved
        expect(answers.columns.length).toBe(5);
        expect(answers.typeTags.length).toBe(4);
        expect(answers.priorityTags.length).toBe(4);
        expect(answers.tagStyle).toBe("prefixed");
        expect(answers.enforceTags).toBe(false);
        expect(answers.wipLimits).toEqual({});
        expect(answers.customFields).toEqual([]);
        expect(answers.mirrorRelations).toBe(true);
    });
});

describe("promptLoop — custom values", () => {
    it("accepts custom columns", async () => {
        const runner = makeRunner(["Backlog=queued|Done=complete", "", "", "", "", "", "", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.columns).toEqual([
            { name: "Backlog", meaning: "queued" },
            { name: "Done", meaning: "complete" },
        ]);
    });

    it("accepts custom type tags", async () => {
        const runner = makeRunner(["", "bug=defect|feature=new stuff", "", "", "", "", "", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.typeTags).toEqual([
            { name: "bug", description: "defect" },
            { name: "feature", description: "new stuff" },
        ]);
    });

    it("accepts custom priority tags without descriptions", async () => {
        const runner = makeRunner(["", "", "critical|high|medium", "", "", "", "", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.priorityTags).toEqual([
            { name: "critical", description: "" },
            { name: "high", description: "" },
            { name: "medium", description: "" },
        ]);
    });

    it("accepts tag style plain", async () => {
        const runner = makeRunner(["", "", "", "plain", "", "", "", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.tagStyle).toBe("plain");
    });

    it("accepts enforceTags yes", async () => {
        const runner = makeRunner(["", "", "", "prefixed", "yes", "", "", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.enforceTags).toBe(true);
    });

    it("accepts WIP limits (line 294 coverage)", async () => {
        const runner = makeRunner(["", "", "", "prefixed", "no", "Backlog=3|Done=5", "", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.wipLimits).toEqual({ Backlog: 3, Done: 5 });
    });

    it("accepts custom fields (line 304 coverage)", async () => {
        // Simple single field to isolate the issue
        const runner = makeRunner([
            "",       // columns: empty → keep default
            "",       // typeTags: empty → keep default
            "",       // priorityTags: empty → keep default
            "plain",  // style: valid
            "no",     // enforce: valid
            "",       // wip: empty → keep default
            "epic:string",   // customFields: single field (line 304)
            "",       // mirror: empty → keep default
        ]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.customFields).toEqual([
            { name: "epic", type: "string", required: false },
        ]);
    });

    it("accepts custom fields without required flag", async () => {
        const runner = makeRunner(["", "", "", "prefixed", "no", "", "epic:string", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.customFields).toEqual([
            { name: "epic", type: "string", required: false },
        ]);
    });

    it("accepts mirrorRelations no", async () => {
        const runner = makeRunner(["", "", "", "prefixed", "no", "", "", "no"]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.mirrorRelations).toBe(false);
    });

    it("accepts mirrorRelations yes", async () => {
        const runner = makeRunner(["", "", "", "prefixed", "no", "", "", "yes"]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.mirrorRelations).toBe(true);
    });
});

describe("promptLoop — error recovery", () => {
    it("retries on invalid column format then accepts", async () => {
        // First answer invalid ("no equals"), second answer valid
        const runner = makeRunner(["invalid", "Backlog=queued|Done=complete", "", "", "", "", "", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.columns).toEqual([
            { name: "Backlog", meaning: "queued" },
            { name: "Done", meaning: "complete" },
        ]);
    });

    it("retries on invalid WIP format then accepts", async () => {
        const runner = makeRunner(["", "", "", "prefixed", "no", "bad", "Backlog=3|Done=5", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.wipLimits).toEqual({ Backlog: 3, Done: 5 });
    });

    it("retries on invalid tag style then accepts", async () => {
        const runner = makeRunner(["", "", "", "invalid", "plain", "", "", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.tagStyle).toBe("plain");
    });

    it("keeps default after 3 failed attempts on columns (non-empty allowed)", async () => {
        // All 3 attempts are invalid column format — should fall back to default
        const runner = makeRunner(["nope", "also no", "still no", "", "", "", "", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.columns.length).toBe(5); // defaults preserved
    });

    it("handles empty input for optional fields (typeTags)", async () => {
        const runner = makeRunner(["", "", "", "prefixed", "no", "", "", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        // typeTags stays at default (4 tags) since empty input with allowEmpty=true returns default
        expect(answers.typeTags.length).toBe(4);
    });
});

describe("promptLoop — parse edge cases", () => {
    it("handles whitespace in column names and meanings", async () => {
        const runner = makeRunner(["  Backlog  =  queued  |  Done  =  complete  ", "", "", "", "", "", "", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.columns).toEqual([
            { name: "Backlog", meaning: "queued" },
            { name: "Done", meaning: "complete" },
        ]);
    });

    it("handles tags with and without descriptions mixed", async () => {
        const runner = makeRunner(["", "bug|feature=enhancement|docs", "", "", "", "", "", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.typeTags).toEqual([
            { name: "bug", description: "" },
            { name: "feature", description: "enhancement" },
            { name: "docs", description: "" },
        ]);
    });

    it("handles custom fields with required=1", async () => {
        const runner = makeRunner(["", "", "", "prefixed", "no", "", "epic:string:1", ""]);
        const answers = defaultAnswers("/tmp/test");
        await promptLoop(runner as any, answers);
        expect(answers.customFields[0].required).toBe(true);
    });
});

// ---- collectAnswers --------------------------------------------------------

describe("collectAnswers", () => {
    it("returns defaults when yes=true", async () => {
        const answers = await collectAnswers({ root: "/tmp/test", yes: true, interactive: false });
        expect(answers.boardRoot).toBe("/tmp/test");
        expect(answers.columns.length).toBe(5);
    });

    it("returns defaults when yes=false and interactive=false", async () => {
        const answers = await collectAnswers({ root: "/tmp/test", yes: false, interactive: false });
        expect(answers.boardRoot).toBe("/tmp/test");
    });

    it("imports from JSON file and merges onto defaults", async () => {
        const jsonFile = "/tmp/kanbn-test-answers.json";
        require("node:fs").writeFileSync(jsonFile, JSON.stringify({
            tagStyle: "plain",
            enforceTags: true,
        }));
        const answers = await collectAnswers({ root: "/tmp/test", yes: false, jsonFile, interactive: false });
        expect(answers.tagStyle).toBe("plain");
        expect(answers.enforceTags).toBe(true);
        // Other defaults preserved
        expect(answers.columns.length).toBe(5);
        require("node:fs").unlinkSync(jsonFile);
    });

    it("resolves boardRoot even when imported JSON overrides it", async () => {
        const jsonFile = "/tmp/kanbn-test-answers2.json";
        require("node:fs").writeFileSync(jsonFile, JSON.stringify({
            boardRoot: "/wrong/path",
        }));
        const answers = await collectAnswers({ root: "/correct/path", yes: false, jsonFile, interactive: false });
        expect(answers.boardRoot).toBe("/correct/path");
        require("node:fs").unlinkSync(jsonFile);
    });
});
