import { describe, expect, test } from "@jest/globals";
import {
  addRecurrenceInterval,
  fromRow,
  toRow,
  filterTasks,
  getTaskStats,
} from "@/lib/tasks";

describe("recurrence helpers", () => {
  test("daily advances by 1 day", () => {
    expect(addRecurrenceInterval("2026-03-01", "daily")).toBe("2026-03-02");
  });

  test("weekly advances by 7 days", () => {
    expect(addRecurrenceInterval("2026-01-05", "weekly")).toBe("2026-01-12");
  });

  test("monthly handles January 31 to February (non-leap)", () => {
    expect(addRecurrenceInterval("2026-01-31", "monthly")).toBe("2026-02-28");
  });

  test("monthly handles January 31 to February (leap year)", () => {
    expect(addRecurrenceInterval("2028-01-31", "monthly")).toBe("2028-02-29");
  });

  test("monthly clamps to last day of month", () => {
    expect(addRecurrenceInterval("2026-01-30", "monthly")).toBe("2026-02-28");
  });

  test("yearly clamps Feb 29 on non-leap year", () => {
    expect(addRecurrenceInterval("2028-02-29", "yearly")).toBe("2029-02-28");
  });

  test("none returns empty string", () => {
    expect(addRecurrenceInterval("2026-01-31", "none")).toBe("");
  });

  test("invalid date returns empty string", () => {
    expect(addRecurrenceInterval("not-a-date", "daily")).toBe("");
  });

  test("toRow/fromRow preserve recurrence and parent", () => {
    const row = toRow({
      title: "Weekly",
      priority: "high",
      status: "todo",
      dueDate: "2026-01-05",
      recurrence: "weekly",
      recurringParentId: "abc",
    });
    expect(row.recurrence).toBe("weekly");
    expect(row.recurring_parent_id).toBe("abc");

    const task = fromRow({
      id: "1",
      title: "Weekly",
      priority: "high",
      status: "todo",
      due_date: "2026-01-05",
      created_at: "2026-01-01T00:00:00Z",
      recurrence: "weekly",
      recurring_parent_id: "abc",
    });
    expect(task.recurrence).toBe("weekly");
    expect(task.recurringParentId).toBe("abc");
  });

  test("filters and stats work with recurring tasks", () => {
    const tasks = [
      { id: "1", title: "Weekly", priority: "high", status: "todo", dueDate: "2026-01-05", recurrence: "weekly" },
      { id: "2", title: "One-off", priority: "low", status: "done", dueDate: "", recurrence: "none" },
    ];
    expect(filterTasks(tasks, { search: "week" }).length).toBe(1);
    expect(filterTasks(tasks, { status: "todo" }).length).toBe(1);
    expect(getTaskStats(tasks, "2026-01-01").pending).toBe(1);
  });
});
