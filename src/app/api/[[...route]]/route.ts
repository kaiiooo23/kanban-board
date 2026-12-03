import { Hono } from "hono";
import { handle } from "hono/vercel";
import type { Task, TaskPriority, TaskStatus } from "@/types/task";

const app = new Hono().basePath('/api');

let tasks: Task[] = [
    {
        id: "task-1",
        title: "Implementasi autentikasi & sesi pengguna",
        description: "Siapkan schema auth dan proteksi route untuk anggota tim.",
        status: "todo",
        priority: "high",
        assignee: "Akbar",
        dueDate: "2026-11-28",
        label: "Backend",
        checklist: { completed: 1, total: 3 },
        comments: 2,
    },
    {
        id: "task-2",
        title: "Refaktor UI Kanban ke tema utilitarian",
        description: "Bersihkan komponen sidebar dan optimalkan alur kerja tim.",
        status: "in-progress",
        priority: "medium",
        assignee: "Husein",
        dueDate: "2026-11-26",
        label: "Frontend",
        checklist: { completed: 2, total: 4 },
        comments: 1,
    },
    {
        id: "task-3",
        title: "Inisialisasi repositori & konfigurasi Tailwind",
        description: "Setup Next.js 16, TypeScript, dan fondasi state management.",
        status: "done",
        priority: "low",
        assignee: "Yoga",
        dueDate: "2026-11-20",
        label: "DevOps",
        checklist: { completed: 3, total: 3 },
    },
]; 
let hasImportedLegacySnapshot = false;
let hasTaskMutations = false;

const statuses: TaskStatus[] = ["todo", "in-progress", "done"];
const priorities: TaskPriority[] = ["low", "medium", "high"];
const optionalTaskFields = new Set(["assignee", "dueDate", "label", "checklist", "comments"]);

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOptionalString(value: unknown) {
    return value === undefined || typeof value === "string";
}

function isValidTask(value: unknown): value is Task {
    if (!isRecord(value)) return false;
    const checklist = value.checklist;
    return (
        typeof value.id === "string" && value.id.length > 0 &&
        typeof value.title === "string" && value.title.trim().length > 0 &&
        typeof value.description === "string" &&
        statuses.includes(value.status as TaskStatus) &&
        priorities.includes(value.priority as TaskPriority) &&
        isOptionalString(value.assignee) &&
        isOptionalString(value.dueDate) &&
        isOptionalString(value.label) &&
        (value.comments === undefined || (Number.isInteger(value.comments) && (value.comments as number) >= 0)) &&
        (checklist === undefined || (
            isRecord(checklist) &&
            Number.isInteger(checklist.completed) && (checklist.completed as number) >= 0 &&
            Number.isInteger(checklist.total) && (checklist.total as number) >= 0
        ))
    );
}

function normalizeTask(task: Task): Task {
    return {
        ...task,
        title: task.title.trim(),
        description: task.description.trim(),
        assignee: task.assignee?.trim() || undefined,
        dueDate: task.dueDate || undefined,
        label: task.label?.trim() || undefined,
    };
}

app.get("/tasks", (c) => c.json({ data: tasks }, 200));

app.post("/tasks/import", async (c) => {
    try {
        const body: unknown = await c.req.json();
        if (!isRecord(body) || !Array.isArray(body.data) || !body.data.every(isValidTask)) {
            return c.json({ error: "Data impor tugas tidak valid" }, 400);
        }

        if (!hasImportedLegacySnapshot && !hasTaskMutations) tasks = [];
        for (const input of body.data) {
            const task = normalizeTask(input);
            const index = tasks.findIndex((current) => current.id === task.id);
            if (index === -1) tasks.push(task);
            else tasks[index] = task;
        }
        hasImportedLegacySnapshot = true;
        return c.json({ data: tasks }, 200);
    } catch {
        return c.json({ error: "Format JSON tidak valid" }, 400);
    }
});

app.post("/tasks", async (c) => {
    try {
        const body: unknown = await c.req.json();
        if (!isRecord(body) || typeof body.title !== "string" || !body.title.trim()) {
            return c.json({ error: "Judul tugas wajib diisi" }, 400);
        }
        if (
            !isOptionalString(body.description) ||
            !isOptionalString(body.assignee) ||
            !isOptionalString(body.dueDate) ||
            !isOptionalString(body.label) ||
            (body.status !== undefined && !statuses.includes(body.status as TaskStatus)) ||
            (body.priority !== undefined && !priorities.includes(body.priority as TaskPriority)) ||
            (body.comments !== undefined && (!Number.isInteger(body.comments) || (body.comments as number) < 0)) ||
            (body.checklist !== undefined && !isValidTask({
                id: "validation",
                title: body.title,
                description: typeof body.description === "string" ? body.description : "",
                status: body.status ?? "todo",
                priority: body.priority ?? "medium",
                assignee: body.assignee,
                dueDate: body.dueDate,
                label: body.label,
                comments: body.comments,
                checklist: body.checklist,
            }))
        ) {
            return c.json({ error: "Detail tugas tidak valid" }, 400);
        }

        const task: Task = normalizeTask({
            id: crypto.randomUUID(),
            title: body.title,
            description: typeof body.description === "string" ? body.description : "",
            status: (body.status as TaskStatus | undefined) ?? "todo",
            priority: (body.priority as TaskPriority | undefined) ?? "medium",
            assignee: body.assignee as string | undefined,
            dueDate: body.dueDate as string | undefined,
            label: body.label as string | undefined,
            checklist: body.checklist as Task["checklist"],
            comments: body.comments as number | undefined,
        });

        tasks.push(task);
        hasTaskMutations = true;
        return c.json({ data: task }, 201);
    } catch {
        return c.json({ error: "Format JSON tidak valid" }, 400);
    }
});

app.patch("/tasks/:id", async (c) => {
    const index = tasks.findIndex((task) => task.id === c.req.param("id"));
    if (index === -1) return c.json({ error: "Tugas tidak ditemukan" }, 404);

    try {
        const body: unknown = await c.req.json();
        if (!isRecord(body) || "id" in body) {
            return c.json({ error: "Detail tugas tidak valid" }, 400);
        }
        const updated: Record<string, unknown> = { ...tasks[index] };
        for (const [key, value] of Object.entries(body)) {
            if (value === null && optionalTaskFields.has(key)) delete updated[key];
            else updated[key] = value;
        }
        if (!isValidTask(updated)) return c.json({ error: "Detail tugas tidak valid" }, 400);
        tasks[index] = normalizeTask(updated);
        hasTaskMutations = true;
        return c.json({ data: tasks[index] }, 200);
    } catch {
        return c.json({ error: "Format JSON tidak valid" }, 400);
    }
});

app.delete("/tasks/:id", (c) => {
    const id = c.req.param("id");
    const exists = tasks.some((task) => task.id === id);
    if (!exists) return c.json({ error: "Tugas tidak ditemukan" }, 404);
    tasks = tasks.filter((task) => task.id !== id);
    hasTaskMutations = true;
    return c.json({ message: "Tugas berhasil dihapus" }, 200);
});

export const GET = handle(app);
export const POST = handle(app);
export const PATCH = handle(app);
export const DELETE = handle(app);
