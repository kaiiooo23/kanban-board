import type { TaskStatus } from "@/types/task";

type TaskDropEvent = {
  preventDefault: () => void;
  dataTransfer: Pick<DataTransfer, "getData">;
};

type TaskDragOverEvent = Pick<DragEvent, "preventDefault">;

export function handleTaskDragOver(
  event: TaskDragOverEvent,
  isDragging: boolean,
  isCurrentTarget: boolean,
  onTargetChange: () => void,
) {
  if (!isDragging) return;
  event.preventDefault();
  if (!isCurrentTarget) onTargetChange();
}

export async function dropTaskIntoColumn(
  event: TaskDropEvent,
  status: TaskStatus,
  fallbackTaskId: string | null,
  moveTask: (taskId: string, status: TaskStatus) => boolean | void | Promise<boolean | void>,
): Promise<{ taskId: string; moved: boolean } | null> {
  event.preventDefault();
  const taskId = event.dataTransfer.getData("text/plain") || fallbackTaskId;
  if (!taskId) return null;
  const result = await moveTask(taskId, status);
  return { taskId, moved: result !== false };
}
