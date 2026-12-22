// ---------- Types ----------
type Status = "todo" | "in-progress" | "done";
type Priority = "low" | "medium" | "high";

interface Task {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  status: Status;
  createdAt: number;
}

interface Column {
  status: Status;
  label: string;
  icon: string; 
}

const ICON_CLIPBOARD =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 2h6v4H9z" fill="currentColor"/><path d="M9 12h6M9 16h6"/></svg>';

const ICON_SPINNER =
  '<svg class="spin" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="4" r="1.9"/><circle cx="17.7" cy="6.3" r="1.9"/><circle cx="20" cy="12" r="1.9"/><circle cx="17.7" cy="17.7" r="1.9"/><circle cx="12" cy="20" r="1.9"/><circle cx="6.3" cy="17.7" r="1.9"/><circle cx="4" cy="12" r="1.9"/><circle cx="6.3" cy="6.3" r="1.9"/></svg>';

const ICON_CHECK =
  '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const COLUMNS: Column[] = [
  { status: "todo", label: "To Do", icon: ICON_CLIPBOARD },
  { status: "in-progress", label: "In Progress", icon: ICON_SPINNER },
  { status: "done", label: "Completed", icon: ICON_CHECK },
];

// ---------- Storage (LocalStorage) ----------
class TaskStorage {
  private static readonly KEY = "kanban-tasks";

  static load(): Task[] {
    try {
      const raw = localStorage.getItem(TaskStorage.KEY);
      return raw ? (JSON.parse(raw) as Task[]) : [];
    } catch {
      return [];
    }
  }

  static save(tasks: Task[]): void {
    localStorage.setItem(TaskStorage.KEY, JSON.stringify(tasks));
  }
}

// ---------- Helpers ----------
function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Element #${id} not found`);
  return element as T;
}

function create<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// ---------- Board ----------
class KanbanBoard {
  private tasks: Task[] = TaskStorage.load();
  private editingId: string | null = null;

  private readonly board = byId<HTMLElement>("board");
  private readonly dialog = byId<HTMLDialogElement>("taskDialog");
  private readonly form = byId<HTMLFormElement>("taskForm");
  private readonly dialogTitle = byId<HTMLElement>("dialogTitle");
  private readonly titleInput = byId<HTMLInputElement>("titleInput");
  private readonly descInput = byId<HTMLTextAreaElement>("descInput");
  private readonly priorityInput = byId<HTMLSelectElement>("priorityInput");
  private readonly statusInput = byId<HTMLSelectElement>("statusInput");

  constructor() {
    byId<HTMLButtonElement>("addBtn").addEventListener("click", () => this.openDialog());
    byId<HTMLButtonElement>("cancelBtn").addEventListener("click", () => this.dialog.close());
    this.form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.saveFromForm();
    });
    this.render();
  }

  // ----- CRUD -----
  private addTask(data: Omit<Task, "id" | "createdAt">): void {
    this.tasks.push({ ...data, id: crypto.randomUUID(), createdAt: Date.now() });
    this.commit();
  }

  private updateTask(id: string, data: Partial<Omit<Task, "id" | "createdAt">>): void {
    this.tasks = this.tasks.map((t) => (t.id === id ? { ...t, ...data } : t));
    this.commit();
  }

  private deleteTask(id: string): void {
    if (!confirm("Delete this task?")) return;
    this.tasks = this.tasks.filter((t) => t.id !== id);
    this.commit();
  }

  private commit(): void {
    TaskStorage.save(this.tasks);
    this.render();
  }

  // ----- Dialog -----
  private openDialog(task?: Task): void {
    this.editingId = task ? task.id : null;
    this.dialogTitle.textContent = task ? "Edit Task" : "New Task";
    this.titleInput.value = task?.title ?? "";
    this.descInput.value = task?.description ?? "";
    this.priorityInput.value = task?.priority ?? "medium";
    this.statusInput.value = task?.status ?? "todo";
    this.dialog.showModal();
    this.titleInput.focus();
  }

  private saveFromForm(): void {
    const title = this.titleInput.value.trim();
    if (!title) return;

    const data = {
      title,
      description: this.descInput.value.trim(),
      priority: this.priorityInput.value as Priority,
      status: this.statusInput.value as Status,
    };

    if (this.editingId) this.updateTask(this.editingId, data);
    else this.addTask(data);

    this.dialog.close();
  }

  // ----- Rendering -----
  private render(): void {
    this.board.replaceChildren();
    COLUMNS.forEach((col) => this.board.appendChild(this.renderColumn(col)));
  }

  private renderColumn(col: Column): HTMLElement {
    const tasks = this.tasks
      .filter((t) => t.status === col.status)
      .sort((a, b) => a.createdAt - b.createdAt);

    const section = create("section", "column");

    const head = create("div", "col-head");
    const iconBox = create("div", `col-icon ${col.status}`);
    iconBox.innerHTML = col.icon; 
    const titles = create("div");
    titles.appendChild(create("h2", undefined, col.label));
    titles.appendChild(
      create("span", "count", `${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}`)
    );
    head.append(iconBox, titles);
    section.appendChild(head);

    const list = create("div", "list");
    this.enableDrop(list, col.status);

    if (tasks.length === 0) list.appendChild(create("div", "empty", "No tasks yet"));
    tasks.forEach((t) => list.appendChild(this.renderCard(t)));

    section.appendChild(list);
    return section;
  }

  private renderCard(task: Task): HTMLElement {
    const card = create("article", `card ${task.priority}`);
    card.draggable = true;

    card.addEventListener("dragstart", (e) => {
      e.dataTransfer?.setData("text/plain", task.id);
      card.classList.add("dragging");
    });
    card.addEventListener("dragend", () => card.classList.remove("dragging"));

    card.appendChild(create("h3", undefined, task.title));
    if (task.description) card.appendChild(create("p", undefined, task.description));

    const meta = create("div", "meta");
    meta.appendChild(create("span", undefined, `${task.priority} priority`));

    const tools = create("div", "tools");
    const editBtn = create("button", undefined, "✏️");
    editBtn.title = "Edit";
    editBtn.addEventListener("click", () => this.openDialog(task));
    const deleteBtn = create("button", undefined, "🗑️");
    deleteBtn.title = "Delete";
    deleteBtn.addEventListener("click", () => this.deleteTask(task.id));
    tools.append(editBtn, deleteBtn);

    meta.appendChild(tools);
    card.appendChild(meta);
    return card;
  }

  // ----- Drag & Drop -----
  private enableDrop(list: HTMLElement, status: Status): void {
    list.addEventListener("dragover", (e) => {
      e.preventDefault();
      list.classList.add("drag-over");
    });
    list.addEventListener("dragleave", () => list.classList.remove("drag-over"));
    list.addEventListener("drop", (e) => {
      e.preventDefault();
      list.classList.remove("drag-over");
      const id = e.dataTransfer?.getData("text/plain");
      if (id) this.updateTask(id, { status });
    });
  }
}

new KanbanBoard();
