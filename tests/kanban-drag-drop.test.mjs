import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import ts from "typescript";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const helperPath = path.join(projectRoot, "src/components/kanban-drag-drop.ts");
const compiled = ts.transpileModule(readFileSync(helperPath, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const helperModule = new Module(helperPath);
helperModule.filename = helperPath;
helperModule.paths = Module._nodeModulePaths(path.dirname(helperPath));
helperModule._compile(compiled.outputText, helperPath);
const { dropTaskIntoColumn, handleTaskDragOver } = helperModule.exports;

test("drops the dragged task into the target status and prevents browser navigation", async () => {
  let defaultPrevented = false;
  const moves = [];
  const event = {
    preventDefault() { defaultPrevented = true; },
    dataTransfer: { getData: () => "task-42" },
  };

  const result = await dropTaskIntoColumn(event, "done", null, (taskId, status) => moves.push([taskId, status]));

  assert.equal(defaultPrevented, true);
  assert.deepEqual(result, { taskId: "task-42", moved: true });
  assert.deepEqual(moves, [["task-42", "done"]]);
});

test("uses the active drag task when the browser omits transferred data", async () => {
  const moves = [];
  const event = {
    preventDefault() {},
    dataTransfer: { getData: () => "" },
  };

  const result = await dropTaskIntoColumn(event, "in-progress", "task-7", (taskId, status) => moves.push([taskId, status]));

  assert.deepEqual(result, { taskId: "task-7", moved: true });
  assert.deepEqual(moves, [["task-7", "in-progress"]]);
});

test("reports a failed move without claiming the task changed columns", async () => {
  const event = {
    preventDefault() {},
    dataTransfer: { getData: () => "task-9" },
  };

  const result = await dropTaskIntoColumn(event, "done", null, async () => false);

  assert.deepEqual(result, { taskId: "task-9", moved: false });
});

test("keeps every active dragover event eligible as a drop target", () => {
  let prevented = 0;
  let changed = 0;
  const event = { preventDefault() { prevented += 1; } };

  handleTaskDragOver(event, true, true, () => { changed += 1; });
  handleTaskDragOver(event, true, true, () => { changed += 1; });

  assert.equal(prevented, 2);
  assert.equal(changed, 0);
});
