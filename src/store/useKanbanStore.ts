import { create } from 'zustand';
import type { Task, TaskPriority, TaskStatus, UpdateTaskPayload } from '@/types/task';

type CreateTaskPayload = Pick<Task, 'title'> & Partial<Omit<Task, 'id' | 'title'>>;

interface KanbanState {
  tasks: Task[];
  isLoading: boolean;
  error: string | null;

  fetchTasks: () => Promise<void>;
  addTask: (payload: CreateTaskPayload) => Promise<void>;
  updateTask: (id: string, payload: UpdateTaskPayload) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
}

const STORAGE_KEY = 'ruang-kanban-tasks-v3';
const statuses: TaskStatus[] = ['todo', 'in-progress', 'done'];
const priorities: TaskPriority[] = ['low', 'medium', 'high'];

function isTask(value: unknown): value is Task {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const task = value as Partial<Task>;
  return (
    typeof task.id === 'string' &&
    typeof task.title === 'string' &&
    typeof task.description === 'string' &&
    statuses.includes(task.status as TaskStatus) &&
    priorities.includes(task.priority as TaskPriority)
  );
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
  const result: { data?: unknown } = await response.json();
  if (!Array.isArray(result.data) || !result.data.every(isTask)) {
    throw new Error('Format respons tugas tidak valid');
  }
  return result.data;
}

async function getTask(response: Response): Promise<Task> {
  if (!response.ok) throw new Error(await responseError(response));
  const result: { data?: unknown } = await response.json();
  if (!isTask(result.data)) throw new Error('Format respons tugas tidak valid');
  return result.data;
}

export const useKanbanStore = create<KanbanState>((set, get) => ({
  tasks: [],
  isLoading: false,
  error: null,

  fetchTasks: async () => {
    set({ isLoading: true, error: null });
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
