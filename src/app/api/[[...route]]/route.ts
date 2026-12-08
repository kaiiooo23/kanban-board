import { asc, eq, and } from "drizzle-orm";
import { Hono } from "hono";
import { handle } from "hono/vercel";
import { zValidator } from "@hono/zod-validator";
import { getDatabase } from "@/db";
import { tasks as taskTable } from "@/db/schema";
import { getAuth } from "@/lib/auth";
import {
  taskCreateSchema,
  taskImportSchema,
  taskUpdateSchema,
} from "@/types/task";
import type { Task, UpdateTaskPayload } from "@/types/task";

type ApiEnvironment = {
  Variables: {
    userId: string;
  };
};

const app = new Hono<ApiEnvironment>().basePath("/api");

app.use("*", async (c, next) => {
  const session = await getAuth().api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Autentikasi diperlukan." }, 401);

  c.set("userId", session.user.id);
  await next();
});

app.onError((error, c) => {
  console.error("Task API request failed", error);
  return c.json({ error: "Terjadi kesalahan saat memproses permintaan." }, 500);
});

function toTask(row: typeof taskTable.$inferSelect): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    ...(row.assignee ? { assignee: row.assignee } : {}),
    ...(row.dueDate ? { dueDate: row.dueDate } : {}),
    ...(row.label ? { label: row.label } : {}),
    ...(row.checklist ? { checklist: row.checklist } : {}),
    ...(row.comments !== null ? { comments: row.comments } : {}),
  };
}

function taskValues(input: Omit<Task, "id">, id: string, userId: string) {
  return {
    id,
    userId,
    title: input.title.trim(),
    description: input.description.trim(),
    status: input.status,
    priority: input.priority,
    assignee: input.assignee ?? null,
    dueDate: input.dueDate ?? null,
    label: input.label ?? null,
    checklist: input.checklist ?? null,
    comments: input.comments ?? null,
  };
}

function taskChanges(input: UpdateTaskPayload) {
  const changes: Partial<typeof taskTable.$inferInsert> = {};
  if (input.title !== undefined) changes.title = input.title;
  if (input.description !== undefined) changes.description = input.description;
  if (input.status !== undefined) changes.status = input.status;
  if (input.priority !== undefined) changes.priority = input.priority;
  if ("assignee" in input) changes.assignee = input.assignee ?? null;
  if ("dueDate" in input) changes.dueDate = input.dueDate ?? null;
  if ("label" in input) changes.label = input.label ?? null;
  if ("checklist" in input) changes.checklist = input.checklist ?? null;
  if ("comments" in input) changes.comments = input.comments ?? null;
  return changes;
}

async function getUserTasks(userId: string) {
  const rows = await getDatabase()
    .select()
    .from(taskTable)
    .where(eq(taskTable.userId, userId))
    .orderBy(asc(taskTable.createdAt), asc(taskTable.id));
  return rows.map(toTask);
}

app.get("/tasks", async (c) => {
  return c.json({ data: await getUserTasks(c.get("userId")) }, 200);
});

app.post(
  "/tasks/import",
  zValidator("json", taskImportSchema, (result, c) => {
    if (!result.success) return c.json({ error: "Data impor tugas tidak valid." }, 400);
  }),
  async (c) => {
    const userId = c.get("userId");
    const { data } = c.req.valid("json");

    if (data.length > 0) {
      await getDatabase()
        .insert(taskTable)
        .values(data.map((task) => taskValues(task, task.id, userId)))
        .onConflictDoNothing();
    }

    return c.json({ data: await getUserTasks(userId) }, 200);
  },
);

app.post(
  "/tasks",
  zValidator("json", taskCreateSchema, (result, c) => {
    if (!result.success) return c.json({ error: "Detail tugas tidak valid." }, 400);
  }),
  async (c) => {
    const input = c.req.valid("json");
    const [row] = await getDatabase()
      .insert(taskTable)
      .values({
        id: crypto.randomUUID(),
        userId: c.get("userId"),
        title: input.title,
        description: input.description ?? "",
        status: input.status ?? "todo",
        priority: input.priority ?? "medium",
        assignee: input.assignee ?? null,
        dueDate: input.dueDate ?? null,
        label: input.label ?? null,
        checklist: input.checklist ?? null,
        comments: input.comments ?? null,
      })
      .returning();

    return c.json({ data: toTask(row) }, 201);
  },
);

app.patch(
  "/tasks/:id",
  zValidator("json", taskUpdateSchema, (result, c) => {
    if (!result.success) return c.json({ error: "Detail tugas tidak valid." }, 400);
  }),
  async (c) => {
    const [row] = await getDatabase()
      .update(taskTable)
      .set(taskChanges(c.req.valid("json")))
      .where(and(
        eq(taskTable.id, c.req.param("id")),
        eq(taskTable.userId, c.get("userId")),
      ))
      .returning();

    if (!row) return c.json({ error: "Tugas tidak ditemukan." }, 404);
    return c.json({ data: toTask(row) }, 200);
  },
);

app.delete("/tasks/:id", async (c) => {
  const [deleted] = await getDatabase()
    .delete(taskTable)
    .where(and(
      eq(taskTable.id, c.req.param("id")),
      eq(taskTable.userId, c.get("userId")),
    ))
    .returning({ id: taskTable.id });

  if (!deleted) return c.json({ error: "Tugas tidak ditemukan." }, 404);
  return c.json({ message: "Tugas berhasil dihapus." }, 200);
});

export const GET = handle(app);
export const POST = handle(app);
export const PATCH = handle(app);
export const PUT = handle(app);
export const DELETE = handle(app);
