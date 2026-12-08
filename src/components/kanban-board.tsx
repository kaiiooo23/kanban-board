"use client";

import { useEffect, useMemo, useState } from "react";
import type { DragEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  ArrowDownUp,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  Clock3,
  Command,
  ListTodo,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings2,
  Target,
  Trash2,
  Users,
  X,
} from "lucide-react";
import AuthScreen from "@/components/auth-screen";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { dropTaskIntoColumn, handleTaskDragOver } from "@/components/kanban-drag-drop";
import { authClient } from "@/lib/auth-client";
import { taskFormSchema } from "@/types/task";
import type { Task, TaskFormValues, TaskPriority, TaskStatus } from "@/types/task";
import { useKanbanStore } from "@/store/useKanbanStore";

const columns: { id: TaskStatus; title: string; tone: string }[] = [
  { id: "todo", title: "Belum dikerjakan", tone: "todo" },
  { id: "in-progress", title: "Sedang dikerjakan", tone: "progress" },
  { id: "done", title: "Selesai", tone: "done" },
];

const priorityLabels: Record<TaskPriority, string> = {
  high: "Tinggi",
  medium: "Sedang",
  low: "Rendah",
};

const teamMembers = ["Akbar", "Husein", "Yoga"];

const emptyDraft: TaskFormValues = {
  title: "",
  description: "",
  status: "todo",
  priority: "medium",
  assignee: "",
  dueDate: "",
  label: "",
};

function formatDueDate(value?: string) {
  if (!value) return "Tanpa tenggat";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
  }).format(new Date(`${value}T00:00:00`));
}

function initials(name?: string) {
  if (!name) return "—";
  if (name.toLowerCase().includes("yoga")) return "YG";
  if (name.toLowerCase().includes("husein")) return "HS";
  if (name.toLowerCase().includes("akbar")) return "AK";
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function KanbanBoard() {
  const session = authClient.useSession();

  if (session.isPending) {
    return (
      <main className="route-loading auth-loading" role="status">
        <span className="brand-mark" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </span>
        <p>Memeriksa sesi...</p>
      </main>
    );
  }

  if (!session.data) {
    return (
      <AuthScreen
        onAuthenticated={session.refetch}
        sessionError={session.error
          ? session.error.message || "Layanan autentikasi tidak tersedia. Periksa konfigurasi server."
          : undefined}
      />
    );
  }

  return (
    <KanbanWorkspace
      key={session.data.user.id}
      onSessionRefresh={session.refetch}
      user={session.data.user}
    />
  );
}

function KanbanWorkspace({
  user,
  onSessionRefresh,
}: {
  user: { id: string; name: string; email: string };
  onSessionRefresh: () => Promise<void>;
}) {
  const {
    tasks: storedTasks,
    taskOwnerId,
    isLoading: isStoreLoading,
    error: storeError,
    clearTasks,
    fetchTasks,
    addTask,
    updateTask,
    deleteTask,
  } = useKanbanStore();
  const tasks = useMemo(
    () => taskOwnerId === user.id ? storedTasks : [],
    [storedTasks, taskOwnerId, user.id],
  );
  const isLoading = isStoreLoading || taskOwnerId !== user.id;
  const error = taskOwnerId === user.id ? storeError : null;
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<TaskStatus | null>(null);
  const [dragAnnouncement, setDragAnnouncement] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [formError, setFormError] = useState("");
  const [authError, setAuthError] = useState("");
  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: emptyDraft,
  });

  useEffect(() => {
    const shell = document.querySelector<HTMLElement>(".app-shell");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!shell) return;

    let frame = 0;
    const updateParallax = () => {
      if (reducedMotion.matches) {
        shell.style.removeProperty("--parallax-y");
        return;
      }

      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const offset = Math.max(-72, Math.min(0, window.scrollY * -0.06));
        shell.style.setProperty("--parallax-y", `${offset}px`);
      });
    };

    updateParallax();
    window.addEventListener("scroll", updateParallax, { passive: true });
    reducedMotion.addEventListener("change", updateParallax);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", updateParallax);
      reducedMotion.removeEventListener("change", updateParallax);
      shell.style.removeProperty("--parallax-y");
    };
  }, []);

  useEffect(() => {
    void fetchTasks(user.id);
  }, [fetchTasks, user.id]);

  const visibleTasks = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id");
    return tasks.filter((task) => {
      const matchesSearch =
        !query ||
        `${task.title} ${task.description} ${task.label ?? ""}`
          .toLocaleLowerCase("id")
          .includes(query);
      const matchesPriority =
        priorityFilter === "all" || task.priority === priorityFilter;
      const matchesAssignee =
        assigneeFilter === "all" ||
        (assigneeFilter === "unassigned" ? !task.assignee : task.assignee === assigneeFilter);
      return matchesSearch && matchesPriority && matchesAssignee;
    });
  }, [assigneeFilter, priorityFilter, search, tasks]);

  const completedTasks = tasks.filter((task) => task.status === "done").length;
  const activeTasks = tasks.filter(
    (task) => task.status === "in-progress",
  ).length;
  const completionRate = tasks.length
    ? Math.round((completedTasks / tasks.length) * 100)
    : 0;

  function openCreateDialog(status: TaskStatus = "todo") {
    setEditingTask(null);
    form.reset({ ...emptyDraft, status });
    setFormError("");
    setIsDialogOpen(true);
  }

  function openEditDialog(task: Task) {
    setEditingTask(task);
    form.reset({
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      assignee: task.assignee ?? "",
      dueDate: task.dueDate ?? "",
      label: task.label ?? "",
    });
    setFormError("");
    setIsDialogOpen(true);
  }

  async function saveTask(values: TaskFormValues) {
    setFormError("");
    const taskInput = {
      ...values,
      assignee: values.assignee || undefined,
      dueDate: values.dueDate || undefined,
      label: values.label || undefined,
    };
    if (editingTask) {
      await updateTask(editingTask.id, {
        ...taskInput,
        assignee: taskInput.assignee ?? null,
        dueDate: taskInput.dueDate ?? null,
        label: taskInput.label ?? null,
      });
    } else {
      await addTask(taskInput);
    }

    const saveError = useKanbanStore.getState().error;
    if (saveError) {
      setFormError(saveError);
      return;
    }
    setIsDialogOpen(false);
  }

  async function signOut() {
    setAuthError("");
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setAuthError(result.error.message ?? "Gagal keluar dari akun.");
        return;
      }
      clearTasks();
      await onSessionRefresh();
    } catch (signOutError) {
      setAuthError(signOutError instanceof Error ? signOutError.message : "Gagal keluar dari akun.");
    }
  }

  async function moveTask(taskId: string, status: TaskStatus) {
    if (tasks.find((task) => task.id === taskId)?.status === status) return true;
    await updateTask(taskId, { status });
    return !useKanbanStore.getState().error;
  }

  function handleTaskDragStart(event: DragEvent<HTMLElement>, taskId: string) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", taskId);
    setDraggedTaskId(taskId);
    const task = tasks.find((item) => item.id === taskId);
    setDragAnnouncement(
      `Memindahkan ${task?.title ?? "tugas"}. Arahkan ke kolom tujuan dan lepaskan, atau gunakan menu status pada kartu untuk keyboard dan sentuh.`,
    );
  }

  async function handleTaskDrop(event: DragEvent<HTMLElement>, status: TaskStatus) {
    const result = await dropTaskIntoColumn(event, status, draggedTaskId, moveTask);
    if (result) {
      const task = tasks.find((item) => item.id === result.taskId);
      const column = columns.find((item) => item.id === status);
      setDragAnnouncement(result.moved
        ? `${task?.title ?? "Tugas"} dipindahkan ke ${column?.title ?? "kolom tujuan"}.`
        : `${task?.title ?? "Tugas"} gagal dipindahkan. Periksa sinkronisasi lalu coba lagi.`);
    }
    setDraggedTaskId(null);
    setDropTarget(null);
  }

  async function removeTask() {
    if (!editingTask) return;
    await deleteTask(editingTask.id);
    const deleteError = useKanbanStore.getState().error;
    if (deleteError) {
      setFormError(deleteError);
      return;
    }
    setIsDialogOpen(false);
  }

  return (
    <div className="app-shell">
      {isMenuOpen && (
        <button
          aria-label="Tutup menu"
          className="sidebar-backdrop"
          onClick={() => setIsMenuOpen(false)}
          type="button"
        />
      )}
      <aside className={`sidebar${isMenuOpen ? " sidebar-open" : ""}`}>
        <a className="brand" href="#dashboard" aria-label="Ruang home">
          <span className="brand-mark">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span>Ruang</span>
        </a>

        <nav className="sidebar-nav" aria-label="Navigasi utama">
          <p className="nav-heading">NAVIGASI</p>
          <a className="nav-link nav-link-active" href="#board">
            <ListTodo size={18} />
            <span>Papan Tugas</span>
            <span className="nav-count">{tasks.length}</span>
          </a>
          <a className="nav-link" href="#team">
            <Users size={18} />
            <span>Anggota tim</span>
          </a>
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-profile">
            <div className="sidebar-team-avatars" role="group" aria-label="Anggota tim">
              {teamMembers.map((member) => (
                <span
                  className={`avatar avatar-${member.toLowerCase()}`}
                  key={member}
                  title={member}
                >
                  {initials(member)}
                </span>
              ))}
            </div>
            <span className="profile-copy">
              <strong>Tim Ruang</strong>
              <small>Akbar · Husein · Yoga</small>
            </span>
          </div>
        </div>
      </aside>

      <div className="main-panel">
        <header className="topbar">
          <div className="topbar-context">
            <button
              aria-label="Buka menu"
              className="mobile-menu-button"
              onClick={() => setIsMenuOpen(true)}
              type="button"
            >
              <Menu size={20} />
            </button>
            <span>Proyek</span>
            <ChevronRight size={15} />
            <strong>Kanban Sprint</strong>
          </div>
          <div className="topbar-actions">
            <label className="global-search">
              <Search size={17} />
              <input
                aria-label="Cari tugas"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari tugas..."
                value={search}
              />
              <span className="search-shortcut">
                <Command size={12} /> K
              </span>
            </label>
            <button aria-label="Notifikasi" className="icon-button notification-button" type="button">
              <Bell size={18} />
              <span className="notification-dot" />
            </button>
            <div className="avatar-stack topbar-team" role="group" aria-label="Tim: Akbar, Husein, dan Yoga">
              {teamMembers.map((member) => (
                <span
                  className={`avatar avatar-${member.toLowerCase()}`}
                  key={member}
                  title={member}
                >
                  {initials(member)}
                </span>
              ))}
            </div>
            <button
              aria-label={`Keluar dari akun ${user.email}`}
              className="account-button"
              onClick={() => void signOut()}
              type="button"
            >
              <span>{user.name || user.email}</span>
              <LogOut size={15} />
            </button>
          </div>
        </header>

        <main className="dashboard-content" id="dashboard">
          <section className="welcome-section" id="overview">
            <div className="welcome-copy">
              <div className="eyebrow">
                <span className="eyebrow-indicator" />
                SPRINT AKTIF • 3 ANGGOTA
              </div>
              <h1>Papan tugas</h1>
              <p>Kelola progres sprint di ruang kerja akun Anda.</p>
            </div>
            <button
              className="button-primary"
              onClick={() => openCreateDialog()}
              type="button"
            >
              <Plus size={18} />
              Buat tugas
            </button>
          </section>

          <section className="stats-grid" aria-label="Ringkasan tugas">
            <article className="stat-card stat-card-total">
              <div className="stat-card-top">
                <span className="stat-icon stat-icon-lilac"><Target size={18} /></span>
                <span className="stat-trend">Sprint aktif</span>
              </div>
              <div className="stat-number">{tasks.length}</div>
              <div className="stat-caption">Total tugas di project ini</div>
              <div className="stat-bottom"><span className="stat-mini-bar"><i /></span> Kanban Sprint</div>
            </article>
            <article className="stat-card">
              <div className="stat-card-top">
                <span className="stat-icon stat-icon-amber"><Clock3 size={18} /></span>
                <span className="stat-label">Sedang berjalan</span>
              </div>
              <div className="stat-number">{activeTasks}</div>
              <div className="stat-caption">Tugas yang sedang dikerjakan</div>
              <div className="stat-bottom"><span className="stat-dots"><i /><i /><i /></span> Tetap semangat!</div>
            </article>
            <article className="stat-card">
              <div className="stat-card-top">
                <span className="stat-icon stat-icon-green"><Check size={18} /></span>
                <span className="stat-label">Progress selesai</span>
              </div>
              <div className="stat-number">{completionRate}<span className="stat-percent">%</span></div>
              <div className="stat-caption">{completedTasks} dari {tasks.length} tugas sudah selesai</div>
              <div className="progress-track"><span style={{ width: `${completionRate}%` }} /></div>
            </article>
          </section>

          {error && (
            <p className="storage-notice" role="alert">
              Sinkronisasi gagal: {error}{" "}
              <button onClick={() => void fetchTasks(user.id)} type="button">
                Coba lagi
              </button>
            </p>
          )}
          {authError && <p className="storage-notice" role="alert">{authError}</p>}

          <section className="board-section" id="board">
            <div className="board-heading">
              <div>
                <div className="board-title-row">
                  <h2>Papan tugas</h2>
                  <span className="board-count">{tasks.length}</span>
                </div>
                <p>Seret kartu antar kolom, atau gunakan menu status untuk memindahkan dengan keyboard dan sentuh.</p>
              </div>
              <div className="board-heading-actions" id="team">
                <div className="avatar-stack" role="group" aria-label="Anggota tim">
                  {teamMembers.map((member) => (
                    <span
                      className={`avatar avatar-${member.toLowerCase()}`}
                      key={member}
                      title={member}
                    >
                      {initials(member)}
                    </span>
                  ))}
                </div>
                <button className="button-outline" type="button">
                  <Users size={16} />
                  Bagikan
                </button>
              </div>
            </div>

            <div className="board-toolbar">
              <div className="board-tabs" aria-label="Tugas di ruang kerja akun ini">
                <span className="board-tab board-tab-active">Semua tugas</span>
              </div>
              <div className="board-tools">
                <label className="filter-select-wrap">
                  <Users size={15} />
                  <select
                    aria-label="Filter anggota"
                    onChange={(event) => setAssigneeFilter(event.target.value)}
                    value={assigneeFilter}
                  >
                    <option value="all">Semua anggota</option>
                    {teamMembers.map((member) => (
                      <option key={member} value={member}>{member}</option>
                    ))}
                    <option value="unassigned">Belum ditugaskan</option>
                  </select>
                  <ChevronDown size={14} />
                </label>
                <label className="filter-select-wrap">
                  <Settings2 size={15} />
                  <select
                    aria-label="Filter prioritas"
                    onChange={(event) => setPriorityFilter(event.target.value)}
                    value={priorityFilter}
                  >
                    <option value="all">Semua prioritas</option>
                    <option value="high">Prioritas tinggi</option>
                    <option value="medium">Prioritas sedang</option>
                    <option value="low">Prioritas rendah</option>
                  </select>
                  <ChevronDown size={14} />
                </label>
                <button className="icon-button sort-button" aria-label="Urutkan tugas" type="button">
                  <ArrowDownUp size={16} />
                </button>
              </div>
            </div>

            <p className="sr-only" id="task-move-instructions">
              Gunakan drag-and-drop atau menu status pada setiap kartu untuk memindahkan tugas.
            </p>
            <p aria-atomic="true" aria-live="polite" className="sr-only" role="status">
              {dragAnnouncement}
            </p>

            <div className="kanban-columns">
              {columns.map((column) => {
                const columnTasks = visibleTasks.filter(
                  (task) => task.status === column.id,
                );
                return (
                  <section
                    aria-label={column.title}
                    className={`kanban-column column-${column.tone}${dropTarget === column.id ? " is-drop-target" : ""}`}
                    key={column.id}
                    aria-describedby="task-move-instructions"
                    onDragOver={(event) =>
                      handleTaskDragOver(event, Boolean(draggedTaskId), dropTarget === column.id, () => {
                        setDropTarget(column.id);
                        const task = tasks.find((item) => item.id === draggedTaskId);
                        setDragAnnouncement(`${column.title} adalah tujuan untuk ${task?.title ?? "tugas"}. Lepaskan untuk memindahkan.`);
                      })
                    }
                    onDrop={(event) => handleTaskDrop(event, column.id)}
                  >
                    <div className="column-heading">
                      <div className="column-title-wrap">
                        <span className={`column-indicator indicator-${column.tone}`}>
                          {column.id === "done" ? <Check size={12} /> : null}
                        </span>
                        <h3>{column.title}</h3>
                        <span className="column-count">{columnTasks.length}</span>
                      </div>
                      <button
                        aria-label={`Tambah tugas ${column.title}`}
                        className="column-add"
                        onClick={() => openCreateDialog(column.id)}
                        type="button"
                      >
                        <Plus size={17} />
                      </button>
                    </div>
                    <div className="task-list">
                      {isLoading && tasks.length === 0 ? (
                        <div aria-label="Memuat tugas" className="task-skeleton-list" role="status">
                          <article className="task-skeleton">
                            <span />
                            <span />
                            <span />
                          </article>
                          <article className="task-skeleton">
                            <span />
                            <span />
                            <span />
                          </article>
                        </div>
                      ) : columnTasks.map((task) => (
                        <article
                          className={`task-card${draggedTaskId === task.id ? " is-dragging" : ""}`}
                          draggable
                          key={task.id}
                          onDragEnd={() => {
                            setDraggedTaskId(null);
                            setDropTarget(null);
                          }}
                          onDragStart={(event) => handleTaskDragStart(event, task.id)}
                        >
                          <div className="task-card-top">
                            {task.label && <span className="task-label">{task.label}</span>}
                            <button
                              aria-label={`Edit ${task.title}`}
                              className="task-edit-button"
                              onClick={() => openEditDialog(task)}
                              type="button"
                            >
                              <span>•••</span>
                            </button>
                          </div>
                          <button
                            className="task-title-button"
                            onClick={() => openEditDialog(task)}
                            type="button"
                          >
                            <h4>{task.title}</h4>
                          </button>
                          {task.description && <p className="task-description">{task.description}</p>}
                          <div className="task-meta-row">
                            <span className={`priority-badge priority-${task.priority}`}>
                              <span />
                              {priorityLabels[task.priority]}
                            </span>
                            <span className="task-due-date">
                              <CalendarDays size={13} />
                              {formatDueDate(task.dueDate)}
                            </span>
                          </div>
                          <div className="task-card-footer">
                            <div className="task-activity">
                              <span className="task-assignee-person">
                                <span
                                  className="avatar task-assignee"
                                  title={task.assignee ? `Ditugaskan ke ${task.assignee}` : "Belum ditugaskan"}
                                >
                                  {initials(task.assignee)}
                                </span>
                                <span className="task-assignee-name">{task.assignee ?? "Belum ditugaskan"}</span>
                              </span>
                              {task.checklist && (
                                <span className="task-activity-item">
                                  <Check size={13} />
                                  {task.checklist.completed}/{task.checklist.total}
                                </span>
                              )}
                              {task.comments ? (
                                <span className="task-activity-item">
                                  <MessageSquare size={13} />
                                  {task.comments}
                                </span>
                              ) : null}
                            </div>
                            <label className="task-status-control">
                              <span className="sr-only">Pindahkan status tugas</span>
                              <select
                                aria-label={`Status ${task.title}`}
                                aria-describedby="task-move-instructions"
                                onChange={(event) =>
                                  moveTask(task.id, event.target.value as TaskStatus)
                                }
                                value={task.status}
                              >
                                {columns.map((option) => (
                                  <option key={option.id} value={option.id}>
                                    {option.title}
                                  </option>
                                ))}
                              </select>
                              <ChevronDown size={12} />
                            </label>
                          </div>
                        </article>
                      ))}
                      {columnTasks.length === 0 && !isLoading && (
                        <div className="empty-column">
                          <CircleDashed size={20} />
                          <span>{search || assigneeFilter !== "all" || priorityFilter !== "all" ? "Tidak ada tugas yang cocok" : "Belum ada tugas di sini"}</span>
                        </div>
                      )}
                      <button
                        className="add-task-button"
                        onClick={() => openCreateDialog(column.id)}
                        type="button"
                      >
                        <Plus size={15} />
                        Tambah tugas
                      </button>
                    </div>
                  </section>
                );
              })}
            </div>
          </section>
          <footer className="page-footer">
            <span>Perubahan dikirim ke server aktif</span>
            <span className="footer-status">
              <span />
              {error ? "Belum tersinkron" : isLoading ? "Menyinkronkan..." : "Tersinkron ke server"}
            </span>
          </footer>
        </main>
      </div>

      <Dialog
        onOpenChange={(open) => {
          setIsDialogOpen(open);
          if (!open) setFormError("");
        }}
        open={isDialogOpen}
      >
        <DialogContent className="task-dialog" showCloseButton={false}>
          <DialogHeader className="task-dialog-header">
            <div className="dialog-icon"><ListTodo size={19} /></div>
            <div>
              <DialogTitle>{editingTask ? "Edit tugas" : "Buat tugas baru"}</DialogTitle>
              <DialogDescription>
                {editingTask
                  ? "Perbarui detail tugas agar semua tetap selaras."
                  : "Tambahkan detail tugas ke papan sprint."}
              </DialogDescription>
            </div>
            <button
              aria-label="Tutup dialog"
              className="dialog-close"
              onClick={() => setIsDialogOpen(false)}
              type="button"
            >
              <X size={18} />
            </button>
          </DialogHeader>
          <form className="task-form" onSubmit={form.handleSubmit(saveTask)}>
            <label className="form-field">
              <span>Nama tugas <b>*</b></span>
              <input
                autoFocus
                maxLength={100}
                placeholder="Contoh: Rancang halaman utama"
                aria-invalid={Boolean(form.formState.errors.title)}
                aria-describedby={form.formState.errors.title ? "task-title-error" : undefined}
                {...form.register("title")}
              />
              {form.formState.errors.title && (
                <small className="form-field-error" id="task-title-error">
                  {form.formState.errors.title.message}
                </small>
              )}
            </label>
            <label className="form-field">
              <span>Deskripsi <small>Opsional</small></span>
              <textarea
                maxLength={2000}
                placeholder="Jelaskan apa yang perlu dikerjakan..."
                rows={3}
                aria-invalid={Boolean(form.formState.errors.description)}
                {...form.register("description")}
              />
              {form.formState.errors.description && (
                <small className="form-field-error">{form.formState.errors.description.message}</small>
              )}
            </label>
            <div className="form-field-row">
              <label className="form-field">
                <span>Status</span>
                <select {...form.register("status")}>
                  {columns.map((column) => (
                    <option key={column.id} value={column.id}>{column.title}</option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Prioritas</span>
                <select {...form.register("priority")}>
                  <option value="low">Rendah</option>
                  <option value="medium">Sedang</option>
                  <option value="high">Tinggi</option>
                </select>
              </label>
            </div>
            <label className="form-field">
              <span>Penanggung jawab <small>Opsional</small></span>
              <select {...form.register("assignee")}>
                <option value="">Belum ditugaskan</option>
                {teamMembers.map((member) => (
                  <option key={member} value={member}>{member}</option>
                ))}
              </select>
            </label>
            <div className="form-field-row">
              <label className="form-field">
                <span>Label <small>Opsional</small></span>
                <input
                  maxLength={30}
                  placeholder="Desain, riset, produk..."
                  aria-invalid={Boolean(form.formState.errors.label)}
                  {...form.register("label")}
                />
                {form.formState.errors.label && (
                  <small className="form-field-error">{form.formState.errors.label.message}</small>
                )}
              </label>
              <label className="form-field">
                <span>Tenggat waktu</span>
                <input
                  type="date"
                  aria-invalid={Boolean(form.formState.errors.dueDate)}
                  {...form.register("dueDate")}
                />
                {form.formState.errors.dueDate && (
                  <small className="form-field-error">{form.formState.errors.dueDate.message}</small>
                )}
              </label>
            </div>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <DialogFooter className="task-dialog-footer">
              {editingTask && (
                <button
                  className="button-dialog-cancel"
                  onClick={() => void removeTask()}
                  type="button"
                >
                  <Trash2 size={14} />
                  Hapus tugas
                </button>
              )}
              <button
                className="button-dialog-cancel"
                onClick={() => setIsDialogOpen(false)}
                type="button"
              >
                Batal
              </button>
              <button
                className="button-primary button-dialog-save"
                disabled={form.formState.isSubmitting}
                type="submit"
              >
                <Plus size={16} />
                {form.formState.isSubmitting
                  ? "Menyimpan..."
                  : editingTask
                    ? "Simpan perubahan"
                    : "Buat tugas"}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
