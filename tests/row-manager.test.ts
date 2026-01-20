import { describe, it, expect, beforeEach } from "vitest";
import { RowManager } from "../src/layout/RowManager";
import { TaskStore } from "../src/core/TaskStore";
import { TimeAxis } from "../src/timeline/TimeAxis";
import { NativeDateAdapter } from "../src/adapters/NativeDateAdapter";
import { VIEW_PRESETS } from "../src/timeline/ViewPreset";
import type { GanttTask, TaskGroup, ResolvedGanttConfig, TimeRange } from "../src/types";

describe("RowManager", () => {
  let taskStore: TaskStore;
  let rowManager: RowManager;
  let adapter: NativeDateAdapter;
  let timeAxis: TimeAxis;

  const defaultConfig: ResolvedGanttConfig = {
    tasks: [],
    groups: [],
    viewPreset: VIEW_PRESETS.day,
    dateRange: {
      start: new Date("2024-01-01"),
      end: new Date("2024-01-31"),
      duration: 30 * 24 * 60 * 60 * 1000,
    },
    draggable: { enabled: true, cascade: true, snapToGrid: true, constrainToView: false, minDuration: 1 },
    dependencies: { enabled: true, lineType: "bezier", color: "#cbd5e1", strokeWidth: 2, showArrows: true },
    selectable: true,
    showTodayLine: true,
    showNonWorkingTime: true,
    theme: {
      primaryColor: "#3b82f6",
      rowHeight: 48,
      groupHeaderHeight: 36,
      taskBarHeight: 28,
      fontSize: { header: "14px", task: "12px", sidebar: "13px" },
      statusColors: { pending: "#94a3b8", "in-progress": "#3b82f6", completed: "#10b981", delayed: "#f43f5e" },
    },
    sidebar: { width: 320, visible: true, columns: [], showAddButton: true, addButtonLabel: "+ Add Task" },
  };

  const sampleTasks: GanttTask[] = [
    { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
    { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", group: "g1" },
    { id: "3", name: "Task 3", start: "2024-01-11", end: "2024-01-15", group: "g1" },
    { id: "4", name: "Task 4", start: "2024-01-16", end: "2024-01-20", group: "g2" },
  ];

  const sampleGroups: TaskGroup[] = [
    { id: "g1", name: "Group 1", order: 1 },
    { id: "g2", name: "Group 2", order: 2 },
  ];

  function createTimeRange(startStr: string, endStr: string): TimeRange {
    const start = new Date(startStr);
    const end = new Date(endStr);
    return { start, end, duration: end.getTime() - start.getTime() };
  }

  beforeEach(() => {
    taskStore = new TaskStore(sampleTasks, sampleGroups);
    adapter = new NativeDateAdapter();
    const timeRange = createTimeRange("2024-01-01", "2024-01-31");
    timeAxis = new TimeAxis(adapter, timeRange, VIEW_PRESETS.day);
    rowManager = new RowManager(taskStore, defaultConfig);
  });

  describe("rebuild with static grouping", () => {
    it("should create rows for groups and their tasks", () => {
      const rows = rowManager.getRows();
      const groupRows = rows.filter((r) => r.type === "group");
      const taskRows = rows.filter((r) => r.type === "task");

      expect(groupRows.length).toBe(2);
      expect(taskRows.length).toBe(4);
    });

    it("should place ungrouped tasks at the end", () => {
      const rows = rowManager.getRows();
      const lastTaskRow = rows.filter((r) => r.type === "task").pop();

      expect(lastTaskRow?.task?.id).toBe("1");
    });

    it("should calculate correct Y positions", () => {
      const rows = rowManager.getRows();
      let expectedY = 0;

      for (const row of rows) {
        expect(row.y).toBe(expectedY);
        expectedY += row.height;
      }
    });

    it("should use correct heights for groups and tasks", () => {
      const rows = rowManager.getRows();
      const groupRow = rows.find((r) => r.type === "group");
      const taskRow = rows.find((r) => r.type === "task");

      expect(groupRow?.height).toBe(defaultConfig.theme.groupHeaderHeight);
      expect(taskRow?.height).toBe(defaultConfig.theme.rowHeight);
    });
  });

  describe("rebuild with dynamic grouping", () => {
    it("should group tasks by field value", () => {
      const configWithGrouping: ResolvedGanttConfig = {
        ...defaultConfig,
        grouping: { field: "status" },
      };

      const tasksWithStatus: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05", status: "pending" },
        { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", status: "pending" },
        { id: "3", name: "Task 3", start: "2024-01-11", end: "2024-01-15", status: "completed" },
      ];

      const store = new TaskStore(tasksWithStatus);
      const manager = new RowManager(store, configWithGrouping);
      const rows = manager.getRows();

      const groupRows = rows.filter((r) => r.type === "group");
      expect(groupRows.length).toBe(2);
    });

    it("should handle nested field paths", () => {
      const configWithGrouping: ResolvedGanttConfig = {
        ...defaultConfig,
        grouping: { field: "metadata.priority" },
      };

      const tasksWithMetadata: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05", metadata: { priority: "high" } },
        { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", metadata: { priority: "low" } },
      ];

      const store = new TaskStore(tasksWithMetadata);
      const manager = new RowManager(store, configWithGrouping);
      const rows = manager.getRows();

      const groupRows = rows.filter((r) => r.type === "group");
      expect(groupRows.length).toBe(2);
    });

    it("should handle function-based grouping", () => {
      const configWithGrouping: ResolvedGanttConfig = {
        ...defaultConfig,
        grouping: {
          field: (task) => task.start.substring(0, 7),
        },
      };

      const tasksAcrossMonths: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-15", end: "2024-01-20" },
        { id: "2", name: "Task 2", start: "2024-02-01", end: "2024-02-05" },
      ];

      const store = new TaskStore(tasksAcrossMonths);
      const manager = new RowManager(store, configWithGrouping);
      const rows = manager.getRows();

      const groupRows = rows.filter((r) => r.type === "group");
      expect(groupRows.length).toBe(2);
      expect(groupRows.map((r) => r.group?.id).sort()).toEqual(["2024-01", "2024-02"]);
    });

    it("should place ungrouped tasks based on config", () => {
      const configWithUngrouped: ResolvedGanttConfig = {
        ...defaultConfig,
        grouping: {
          field: "status",
          ungrouped: { position: "start", label: "No Status" },
        },
      };

      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
        { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", status: "pending" },
      ];

      const store = new TaskStore(tasks);
      const manager = new RowManager(store, configWithUngrouped);
      const rows = manager.getRows();

      const firstGroup = rows.find((r) => r.type === "group");
      expect(firstGroup?.group?.name).toBe("No Status");
    });
  });

  describe("group collapsing", () => {
    it("should hide tasks when group is collapsed", () => {
      taskStore.updateGroup("g1", { collapsed: true });
      rowManager.rebuild();

      const rows = rowManager.getRows();
      const g1Tasks = rows.filter((r) => r.type === "task" && r.task?.group === "g1");

      expect(g1Tasks.length).toBe(0);
    });

    it("should toggle group collapsed state", () => {
      const initialRows = rowManager.getRows().length;

      rowManager.toggleGroup("g1");
      const afterCollapseRows = rowManager.getRows().length;

      expect(afterCollapseRows).toBeLessThan(initialRows);

      rowManager.toggleGroup("g1");
      const afterExpandRows = rowManager.getRows().length;

      expect(afterExpandRows).toBe(initialRows);
    });

    it("should return undefined for non-existent group", () => {
      const result = rowManager.toggleGroup("non-existent");
      expect(result).toBeUndefined();
    });
  });

  describe("getTaskCoordinates", () => {
    it("should return correct coordinates for a task", () => {
      const coords = rowManager.getTaskCoordinates("2", timeAxis);

      expect(coords).not.toBeNull();
      expect(coords!.x).toBeGreaterThanOrEqual(0);
      expect(coords!.y).toBeGreaterThan(0);
      expect(coords!.width).toBeGreaterThan(0);
      expect(coords!.height).toBe(defaultConfig.theme.taskBarHeight);
    });

    it("should return null for non-existent task", () => {
      const coords = rowManager.getTaskCoordinates("non-existent", timeAxis);
      expect(coords).toBeNull();
    });

    it("should center task bar vertically within row", () => {
      const coords = rowManager.getTaskCoordinates("2", timeAxis);
      const rowHeight = defaultConfig.theme.rowHeight;
      const barHeight = defaultConfig.theme.taskBarHeight;

      const expectedPadding = (rowHeight - barHeight) / 2;
      const row = rowManager.getRows().find((r) => r.task?.id === "2");

      expect(coords!.y).toBe(row!.y + expectedPadding);
    });
  });

  describe("getAllTaskCoordinates", () => {
    it("should return coordinates for all tasks", () => {
      const allCoords = rowManager.getAllTaskCoordinates(timeAxis);

      expect(allCoords.size).toBe(4);
      expect(allCoords.has("1")).toBe(true);
      expect(allCoords.has("2")).toBe(true);
      expect(allCoords.has("3")).toBe(true);
      expect(allCoords.has("4")).toBe(true);
    });
  });

  describe("getTaskAtY and getRowAtY", () => {
    it("should find task at Y position", () => {
      const rows = rowManager.getRows();
      const taskRow = rows.find((r) => r.type === "task");
      const task = rowManager.getTaskAtY(taskRow!.y + 5);

      expect(task).not.toBeNull();
      expect(task!.id).toBe(taskRow!.task!.id);
    });

    it("should return null for Y position outside rows", () => {
      const task = rowManager.getTaskAtY(10000);
      expect(task).toBeNull();
    });

    it("should find row at Y position", () => {
      const rows = rowManager.getRows();
      const firstRow = rows[0]!;
      const foundRow = rowManager.getRowAtY(firstRow.y + 5);

      expect(foundRow).not.toBeNull();
      expect(foundRow!.y).toBe(firstRow.y);
    });
  });

  describe("task provider (filtering)", () => {
    it("should use task provider when set", () => {
      rowManager.setTaskProvider(() => [sampleTasks[0]!]);
      rowManager.rebuild();

      const taskRows = rowManager.getRows().filter((r) => r.type === "task");
      expect(taskRows.length).toBe(1);
    });

    it("should use taskStore when provider is null", () => {
      rowManager.setTaskProvider(null);
      rowManager.rebuild();

      const taskRows = rowManager.getRows().filter((r) => r.type === "task");
      expect(taskRows.length).toBe(4);
    });
  });

  describe("utility methods", () => {
    it("should return correct total height", () => {
      const rows = rowManager.getRows();
      const lastRow = rows[rows.length - 1]!;
      const expectedHeight = lastRow.y + lastRow.height;

      expect(rowManager.getTotalHeight()).toBe(expectedHeight);
    });

    it("should return correct row count", () => {
      expect(rowManager.getRowCount()).toBe(rowManager.getRows().length);
    });

    it("should return correct task row count", () => {
      const taskRowCount = rowManager.getRows().filter((r) => r.type === "task").length;
      expect(rowManager.getTaskRowCount()).toBe(taskRowCount);
    });

    it("should return task row index", () => {
      const index = rowManager.getTaskRowIndex("2");
      expect(index).toBeGreaterThan(-1);

      const nonExistent = rowManager.getTaskRowIndex("non-existent");
      expect(nonExistent).toBe(-1);
    });

    it("should return task Y position", () => {
      const y = rowManager.getTaskY("2");
      expect(y).toBeGreaterThan(-1);

      const nonExistent = rowManager.getTaskY("non-existent");
      expect(nonExistent).toBe(-1);
    });
  });

  describe("updateConfig", () => {
    it("should rebuild with new config", () => {
      const newConfig: ResolvedGanttConfig = {
        ...defaultConfig,
        theme: { ...defaultConfig.theme, rowHeight: 60 },
      };

      rowManager.updateConfig(newConfig);
      const rows = rowManager.getRows();
      const taskRow = rows.find((r) => r.type === "task");

      expect(taskRow?.height).toBe(60);
    });
  });
});
