import { z } from "zod";

export const taskStatusSchema = z.enum(["todo", "in-progress", "done"]);
export const taskPrioritySchema = z.enum(["low", "medium", "high"]);

const checklistSchema = z.object({
  completed: z.number().int().min(0),
  total: z.number().int().min(0),
}).refine((value) => value.completed <= value.total);

const optionalTaskFields = {
  assignee: z.string().trim().max(100).nullable().optional(),
  dueDate: z.iso.date().nullable().optional(),
  label: z.string().trim().max(30).nullable().optional(),
  checklist: checklistSchema.nullable().optional(),
  comments: z.number().int().min(0).nullable().optional(),
};

export const taskCreateSchema = z.object({
  title: z.string().trim().min(1).max(100),
  description: z.string().trim().max(2000).optional(),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  ...optionalTaskFields,
}).strict();

export const taskUpdateSchema = z.object({
  title: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(2000).optional(),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  ...optionalTaskFields,
}).strict().refine((value) => Object.keys(value).length > 0);

export const taskSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(1).max(100),
  description: z.string().max(2000),
  status: taskStatusSchema,
  priority: taskPrioritySchema,
  assignee: z.string().max(100).optional(),
  dueDate: z.iso.date().optional(),
  label: z.string().max(30).optional(),
  checklist: checklistSchema.optional(),
  comments: z.number().int().min(0).optional(),
}).strict();

export const taskImportSchema = z.object({
  data: z.array(taskSchema).max(500),
}).strict();

export const taskFormSchema = z.object({
  title: z.string().trim().min(1, "Tambahkan judul agar tugas mudah ditemukan.").max(100, "Judul maksimal 100 karakter."),
  description: z.string().trim().max(2000, "Deskripsi maksimal 2.000 karakter."),
  status: taskStatusSchema,
  priority: taskPrioritySchema,
  assignee: z.string().max(100, "Nama penanggung jawab maksimal 100 karakter."),
  dueDate: z.union([z.literal(""), z.iso.date()]),
  label: z.string().trim().max(30, "Label maksimal 30 karakter."),
});

export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type TaskPriority = z.infer<typeof taskPrioritySchema>;
export type Task = z.infer<typeof taskSchema>;
export type CreateTaskInput = z.infer<typeof taskCreateSchema>;
export type UpdateTaskPayload = z.infer<typeof taskUpdateSchema>;
export type TaskFormValues = z.infer<typeof taskFormSchema>;
