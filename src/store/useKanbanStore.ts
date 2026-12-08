import { create } from 'zustand';
import { taskSchema } from '@/types/task';
import type { CreateTaskInput, Task, UpdateTaskPayload } from '@/types/task';

interface KanbanState {
  tasks: Task[];
  taskOwnerId: string | null;
  isLoading: boolean;
  error: string | null;

  clearTasks: () => void;
  fetchTasks: (userId: string) => Promise<void>;
  addTask: (payload: CreateTaskInput) => Promise<void>;
  updateTask: (id: string, payload: UpdateTaskPayload) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
}

const STORAGE_KEY = 'ruang-kanban-tasks-v3';

function isTask(value: unknown): value is Task {
  return taskSchema.safeParse(value).success;
}

async function responseError(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
    return body.error;
  }
  return `HTTP Error: ${response.status}`;
}

async function getTasks(response: Response): Promise<Task[]> {
  if (!response.ok) throw new Error(await responseError(response));
  const result: unknown = await response.json();
  if (!result || typeof result !== 'object' || !('data' in result) || !Array.isArray(result.data)) {
    throw new Error('Format respons tugas tidak valid');
  }
  const tasks = result.data.map((task) => taskSchema.safeParse(task));
  if (tasks.some((task) => !task.success)) throw new Error('Format respons tugas tidak valid');
  const parsedTasks: Task[] = [];
  for (const task of tasks) {
    if (!task.success) throw new Error('Format respons tugas tidak valid');
    parsedTasks.push(task.data);
  }
  return parsedTasks;
}

async function getTask(response: Response): Promise<Task> {
  if (!response.ok) throw new Error(await responseError(response));
  const result: unknown = await response.json();
  if (!result || typeof result !== 'object' || !('data' in result)) {
    throw new Error('Format respons tugas tidak valid');
  }
  const task = taskSchema.safeParse(result.data);
  if (!task.success) throw new Error('Format respons tugas tidak valid');
  return task.data;
}

export const useKanbanStore = create<KanbanState>((set, get) => ({
  tasks: [],
  taskOwnerId: null,
  isLoading: false,
  error: null,

  clearTasks: () => set({ tasks: [], taskOwnerId: null, isLoading: false, error: null }),

  fetchTasks: async (userId) => {
    set((state) => ({
      tasks: state.taskOwnerId === userId ? state.tasks : [],
      taskOwnerId: userId,
      isLoading: true,
      error: null,
    }));
    try {
      const legacySnapshot = window.localStorage.getItem(STORAGE_KEY);
      let response: Response;

      if (legacySnapshot !== null) {
        const legacyTasks: unknown = JSON.parse(legacySnapshot);
        if (!Array.isArray(legacyTasks) || !legacyTasks.every(isTask)) {
          throw new Error('Data tugas tersimpan tidak memiliki format yang valid.');
        }
        response = await fetch('/api/tasks/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: legacyTasks }),
        });
      } else {
        response = await fetch('/api/tasks');
      }

      const tasks = await getTasks(response);
      if (legacySnapshot !== null) window.localStorage.removeItem(STORAGE_KEY);
      set({ tasks, isLoading: false, error: null });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Gagal memuat data tugas',
        isLoading: false,
      });
    }
  },

  addTask: async (payload) => {
    set({ error: null });
    try {
      const response = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const task = await getTask(response);
      set({ tasks: [...get().tasks, task], error: null });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Gagal menambah tugas' });
    }
  },

  updateTask: async (id, payload) => {
    set({ error: null });
    try {
      const response = await fetch(`/api/tasks/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const task = await getTask(response);
      set({ tasks: get().tasks.map((current) => current.id === id ? task : current), error: null });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Gagal memperbarui tugas' });
    }
  },

  deleteTask: async (id) => {
    set({ error: null });
    try {
      const response = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error(await responseError(response));
      set({ tasks: get().tasks.filter((task) => task.id !== id), error: null });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Gagal menghapus tugas' });
    }
  },
}));
