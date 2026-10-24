export const PRIORITIES = ["low", "medium", "high"];
export const STATUSES = ["todo", "in_progress", "done"];
export const RECURRENCES = ["none", "daily", "weekly", "monthly", "yearly"];

export const PRIORITY_LABELS = {
  low: "Low",
  medium: "Medium",
  high: "High",
};

export const STATUS_LABELS = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
};

export const RECURRENCE_LABELS = {
  none: "Does not repeat",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};

export function getToday() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

export function isOverdue(task, today = getToday()) {
  return Boolean(task.dueDate) && task.status !== "done" && task.dueDate < today;
}

export function getTaskStats(tasks, today = getToday()) {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === "done").length;
  const pending = total - completed;
  const overdue = tasks.filter((t) => isOverdue(t, today)).length;
  return { total, completed, pending, overdue };
}

export function filterTasks(
  tasks,
  { search = "", status = "all", priority = "all" } = {}
) {
  const query = search.trim().toLowerCase();

  return tasks.filter((task) => {
    if (query && !task.title.toLowerCase().includes(query)) return false;
    if (status !== "all" && task.status !== status) return false;
    if (priority !== "all" && task.priority !== priority) return false;
    return true;
  });
}

export function addRecurrenceInterval(dateString, recurrence) {
  if (!dateString || recurrence === "none") return "";

  const date = new Date(`${dateString}T12:00:00`);

  if (Number.isNaN(date.getTime())) return "";

  switch (recurrence) {
    case "daily":
      date.setDate(date.getDate() + 1);
      break;
    case "weekly":
      date.setDate(date.getDate() + 7);
      break;
    case "monthly": {
      const originalDay = date.getDate();
      date.setDate(1);
      date.setMonth(date.getMonth() + 1);
      const lastDay = new Date(
        date.getFullYear(),
        date.getMonth() + 1,
        0
      ).getDate();
      date.setDate(Math.min(originalDay, lastDay));
      break;
    }
    case "yearly": {
      const month = date.getMonth();
      const day = date.getDate();
      date.setDate(1);
      date.setFullYear(date.getFullYear() + 1);
      date.setMonth(month);
      const lastDay = new Date(
        date.getFullYear(),
        month + 1,
        0
      ).getDate();
      date.setDate(Math.min(day, lastDay));
      break;
    }
    default:
      return "";
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function fromRow(row) {
  return {
    id: row.id,
    title: row.title,
    priority: row.priority,
    status: row.status,
    dueDate: row.due_date ?? "",
    createdAt: row.created_at ?? "",
    recurrence: row.recurrence ?? "none",
    recurringParentId: row.recurring_parent_id ?? null,
  };
}

export function toRow(values) {
  return {
    title: values.title,
    priority: values.priority,
    status: values.status,
    due_date: values.dueDate || null,
    recurrence: values.recurrence || "none",
    recurring_parent_id: values.recurringParentId || null,
  };
}
