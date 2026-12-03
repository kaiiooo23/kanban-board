export type TaskStatus = "todo" | "in-progress" | "done";
export type TaskPriority = "low" | "medium" | "high";

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignee?: string;
  dueDate?: string;
  label?: string;
  checklist?: { completed: number; total: number };
  comments?: number;
}

export type UpdateTaskPayload = Partial<Omit<
  Task,
  "id" | "assignee" | "dueDate" | "label" | "checklist" | "comments"
>> & {
  assignee?: string | null;
  dueDate?: string | null;
  label?: string | null;
  checklist?: Task["checklist"] | null;
  comments?: number | null;
};
