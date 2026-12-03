import assert from "node:assert/strict";

const baseUrl = process.argv[2] ?? "http://localhost:3101";
const failures = [];
let createdTaskId;

async function request(path, options) {
  const response = await fetch(new URL(path, baseUrl), options);
  const body = await response.json().catch(() => null);
  return { response, body };
}

async function check(name, run) {
  try {
    await run();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures.push(name);
    console.error(`FAIL ${name}: ${error.message}`);
  }
}

await check("home page renders the React Kanban board", async () => {
  const response = await fetch(new URL("/", baseUrl));
  const body = await response.text();
  assert.equal(response.status, 200);
  assert.ok(body.includes("Papan Tugas Tim"), "HTML does not contain the React board heading");
  assert.ok(!/<iframe\b/i.test(body), "home page still renders the HTML iframe");
});

await check("GET returns tasks with the shared task shape", async () => {
  const { response, body } = await request("/api/tasks");
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(body?.data));
  assert.ok(body.data.every((task) =>
    typeof task.id === "string" &&
    typeof task.title === "string" &&
    typeof task.description === "string" &&
    ["todo", "in-progress", "done"].includes(task.status) &&
    ["low", "medium", "high"].includes(task.priority)
  ));
});

await check("first legacy import replaces untouched demo tasks", async () => {
  const { body: before } = await request("/api/tasks");
  const existing = before.data[0];
  assert.ok(existing, "API should have at least one task");
  const imported = { ...existing, title: "First browser snapshot" };
  const result = await request("/api/tasks/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: [imported] }),
  });
  assert.equal(result.response.status, 200);
  assert.equal(result.body.data.length, 1);
  assert.equal(result.body.data[0]?.title, imported.title);

  await request("/api/tasks/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: [existing] }),
  });
});

await check("POST creates a task and preserves board metadata", async () => {
  const { response, body } = await request("/api/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: "Smoke test task",
      description: "Created by the API smoke test",
      status: "todo",
      priority: "high",
      assignee: "Akbar",
      dueDate: "2026-12-01",
      label: "Smoke",
      checklist: { completed: 1, total: 2 },
      comments: 1,
    }),
  });
  createdTaskId = body?.data?.id;
  assert.equal(response.status, 201);
  assert.equal(body?.data?.title, "Smoke test task");
  assert.deepEqual(body?.data?.checklist, { completed: 1, total: 2 });
  assert.equal(body?.data?.assignee, "Akbar");
});

await check("PATCH updates a task at /api/tasks/:id", async () => {
  assert.ok(createdTaskId, "create task test must succeed first");
  const { response, body } = await request(`/api/tasks/${createdTaskId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "in-progress", label: "Updated", assignee: "Yoga" }),
  });
  assert.equal(response.status, 200);
  assert.equal(body?.data?.status, "in-progress");
  assert.equal(body?.data?.label, "Updated");
  assert.equal(body?.data?.assignee, "Yoga");
});

await check("PATCH clears optional fields when sent as null", async () => {
  assert.ok(createdTaskId, "create task test must succeed first");
  const { response, body } = await request(`/api/tasks/${createdTaskId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dueDate: null, label: null }),
  });
  assert.equal(response.status, 200);
  assert.equal("dueDate" in body.data, false);
  assert.equal("label" in body.data, false);
});

await check("legacy import upserts by id without duplicating tasks", async () => {
  const { body: before } = await request("/api/tasks");
  const existing = before.data[0];
  assert.ok(existing, "API should have at least one task");
  const imported = { ...existing, title: "Imported legacy task" };

  const first = await request("/api/tasks/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: [imported] }),
  });
  assert.equal(first.response.status, 200);
  assert.equal(first.body.data.length, before.data.length);
  assert.equal(first.body.data.find((task) => task.id === existing.id)?.title, imported.title);

  const second = await request("/api/tasks/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: [imported] }),
  });
  assert.equal(second.response.status, 200);
  assert.equal(second.body.data.length, before.data.length);

  await request("/api/tasks/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: [existing] }),
  });
});

await check("invalid import is rejected without changing task count", async () => {
  const { body: before } = await request("/api/tasks");
  const invalid = await request("/api/tasks/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: [{ id: "bad", title: "", status: "unknown" }] }),
  });
  assert.equal(invalid.response.status, 400);
  const { body: after } = await request("/api/tasks");
  assert.equal(after.data.length, before.data.length);
});

await check("PATCH and DELETE return 404 for missing task IDs", async () => {
  const missingId = `missing-${crypto.randomUUID()}`;
  const patch = await request(`/api/tasks/${missingId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Missing" }),
  });
  const remove = await request(`/api/tasks/${missingId}`, { method: "DELETE" });
  assert.equal(patch.response.status, 404);
  assert.equal(remove.response.status, 404);
});

await check("DELETE removes the created task", async () => {
  assert.ok(createdTaskId, "create task test must succeed first");
  const deleted = await request(`/api/tasks/${createdTaskId}`, { method: "DELETE" });
  assert.equal(deleted.response.status, 200);
  const { body } = await request("/api/tasks");
  assert.ok(body.data.every((task) => task.id !== createdTaskId));
});

if (failures.length) {
  console.error(`\n${failures.length} smoke check(s) failed.`);
  process.exitCode = 1;
} else {
  console.log("\nAll Kanban API smoke checks passed.");
}
