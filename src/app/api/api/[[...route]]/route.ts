import { Hono } from "hono";
import { handle } from 'hono/vercel';
import { Task, TaskPriority, TaskStatus } from '@/types/task';

const app = new Hono().basePath('/api');

let tasks: Task[] = [
    {
        id: 'task-1',
        title: 'Implementasi autentikasi & sesi pengguna',
        description: 'Siapkan schema auth dan proteksi route untuk anggota tim.',
        status: 'todo',
        priority: 'high',
    },
    {
        id: 'task-2',
        title: 'Refaktor UI Kanban ke tema utilitarian',
        description: 'Bersihkan komponen sidebar dan optimalkan alur kerja tim.',
        status: 'in-progress',
        priority: 'medium',
    },
    {
        id: 'task-3',
        title: 'Inisialisasi repositori & konfigurasi Tailwind',
        description: 'Setup Next.js 16, TypeScript, dan fondasi state management.',
        status: 'done',
        priority: 'low',
    },
];

// GET
app.get('/tasks', (c) => {
    return c.json({ data: tasks }, 200);
});

// POST
app.post('/tasks', async (c) => {
    try {
        const body = await c.req.json<{
            title?: string;
            description?: string;
            status?: TaskStatus;
            priority?: TaskPriority;
        }>();
    if (!body.title || body.title.trim() === '') {
        return c.json({ error: 'Judul tugas wajib diisi' }, 400)
    }

    const newTask: Task = {
        id: crypto.randomUUID(),
        title: body.title.trim(),
        description: body.description?.trim() || '',
        status: body.status || 'todo',
        priority: body.priority || 'medium',
    };

    tasks.push(newTask);
    return c.json({data: newTask}, 201);
    } catch {
        return c.json({ error: 'Format JSON tidak valid'}, 400);
    }
});

// PATCH 
app.patch('/tasks/:id', async (c) => {
    const id = c.req.param('id');
    const index = tasks.findIndex((t) => t.id === id);

    if (index === -1) {
        return c.json({ error: 'Tugas tidak ditemukan'}, 400);
    }

    try {
        const body = await c.req.json<Partial<Omit<Task, 'id'>>>();
        tasks[index] = {...tasks[index], ...body };
        return c.json ({ data: tasks[index] }, 200);
    } catch {
        return c.json ({error: 'Format JSON tidak valid'}, 400);
    }
});

// DELETE
app.delete('/tasks/:id', (c) => {
    const id = c.req.param('id');
    const exists = tasks.some((t) => t.id === id);

    if (!exists) {
        return c.json ({ error: 'Tugas tidak ditemukan'}, 404);
    }

    tasks = tasks.filter((t) => t.id !== id);
    return c.json ({ message: 'Tugas berhasil disimpan'}, 200);
});

export const GET = handle(app);
export const POST = handle(app);
export const PATCH = handle(app);
export const PUT = handle(app);
export const DELETE = handle(app);