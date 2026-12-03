import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test, { afterEach, beforeEach } from "node:test";
import ts from "typescript";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const storePath = path.join(projectRoot, "src/store/useKanbanStore.ts");
const source = readFileSync(storePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const storeModule = new Module(storePath);
storeModule.filename = storePath;
storeModule.paths = Module._nodeModulePaths(path.dirname(storePath));
storeModule._compile(compiled.outputText, storePath);
const { useKanbanStore } = storeModule.exports;

const legacyKey = "ruang-kanban-tasks-v3";
const legacyTask = {
  id: "legacy-1",
  title: "Legacy task",
  description: "Imported from this browser",
  status: "todo",
  priority: "high",
  assignee: "Akbar",
  dueDate: "2026-12-01",
  label: "Migration",
  checklist: { completed: 1, total: 2 },
  comments: 2,
};

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    has: (key) => values.has(key),
    get: (key) => values.get(key),
  };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

let storage;
let originalFetch;
let originalWindow;

beforeEach(() => {
  storage = createStorage();
  originalFetch = globalThis.fetch;
  originalWindow = globalThis.window;
  globalThis.window = { localStorage: storage };
  useKanbanStore.setState({ tasks: [], isLoading: false, error: null });
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;
});

test("fetchTasks imports local tasks and clears the legacy key after server confirmation", async () => {
  storage.setItem(legacyKey, JSON.stringify([legacyTask]));
  let requestPath;
  let requestBody;
  const serverTasks = [{ ...legacyTask, title: "Server task" }];
  globalThis.fetch = async (input, init) => {
    requestPath = String(input);
    requestBody = JSON.parse(init.body);
    return jsonResponse({ data: serverTasks });
  };

  await useKanbanStore.getState().fetchTasks();

  assert.equal(requestPath, "/api/tasks/import");
  assert.deepEqual(requestBody, { data: [legacyTask] });
  assert.deepEqual(useKanbanStore.getState().tasks, serverTasks);
  assert.equal(storage.has(legacyKey), false);
  assert.equal(useKanbanStore.getState().error, null);
});

test("fetchTasks keeps legacy data and current tasks when import fails", async () => {
  storage.setItem(legacyKey, JSON.stringify([legacyTask]));
  const currentTasks = [{ ...legacyTask, id: "server-1" }];
  useKanbanStore.setState({ tasks: currentTasks, isLoading: false, error: null });
  let requestPath;
  globalThis.fetch = async (input) => {
    requestPath = String(input);
    return jsonResponse({ error: "server unavailable" }, 503);
  };

  await useKanbanStore.getState().fetchTasks();

  assert.equal(requestPath, "/api/tasks/import");
  assert.equal(storage.has(legacyKey), true);
  assert.deepEqual(useKanbanStore.getState().tasks, currentTasks);
  assert.match(useKanbanStore.getState().error, /503|server unavailable/i);
  assert.equal(useKanbanStore.getState().isLoading, false);
});

test("task mutations use API responses and preserve state after a failed update", async () => {
  const createdTask = { ...legacyTask, id: "created-1" };
  const updatedTask = { ...createdTask, status: "done", assignee: "Yoga" };
  const paths = [];
  let updateBody;
  globalThis.fetch = async (input, init) => {
    const requestPath = String(input);
    paths.push([requestPath, init.method]);
    if (init.method === "POST") return jsonResponse({ data: createdTask }, 201);
    if (init.method === "PATCH") {
      updateBody = JSON.parse(init.body);
      return jsonResponse({ data: updatedTask }, 200);
    }
    if (init.method === "DELETE") return jsonResponse({ message: "deleted" }, 200);
    return jsonResponse({ error: "unexpected request" }, 500);
  };

  await useKanbanStore.getState().addTask({ title: createdTask.title });
  assert.deepEqual(useKanbanStore.getState().tasks, [createdTask]);
  await useKanbanStore.getState().updateTask(createdTask.id, { status: "done", assignee: "Yoga" });
  assert.deepEqual(useKanbanStore.getState().tasks, [updatedTask]);
  assert.deepEqual(updateBody, { status: "done", assignee: "Yoga" });

  globalThis.fetch = async () => jsonResponse({ error: "offline" }, 503);
  await useKanbanStore.getState().updateTask(createdTask.id, { status: "todo" });
  assert.deepEqual(useKanbanStore.getState().tasks, [updatedTask]);
  assert.match(useKanbanStore.getState().error, /503|offline/i);

  globalThis.fetch = async (input, init) => {
    paths.push([String(input), init.method]);
    return jsonResponse({ message: "deleted" }, 200);
  };
  await useKanbanStore.getState().deleteTask(createdTask.id);
  assert.deepEqual(useKanbanStore.getState().tasks, []);
  assert.deepEqual(paths, [
    ["/api/tasks", "POST"],
    ["/api/tasks/created-1", "PATCH"],
    ["/api/tasks/created-1", "DELETE"],
  ]);
});
