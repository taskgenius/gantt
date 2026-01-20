import { describe, it, expect, beforeEach, vi } from "vitest";
import { GanttEngine } from "../src/core/GanttEngine";
import type { GanttTask, GanttConfig, FilterConfig, ViewPreset } from "../src/types";

describe("GanttEngine Extended", () => {
  function createConfig(tasks: GanttTask[], overrides?: Partial<GanttConfig>): GanttConfig {
    return {
      tasks,
      viewPreset: "day",
      draggable: { enabled: true, cascade: false, snapToGrid: false, minDuration: 1 },
      ...overrides,
    };
  }

  describe("Filter Operations", () => {
    const tasksWithMetadata: GanttTask[] = [
      { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05", status: "pending", group: "g1" },
      { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", status: "in-progress", group: "g1" },
      { id: "3", name: "Task 3", start: "2024-01-11", end: "2024-01-15", status: "completed", group: "g2" },
      { id: "4", name: "Task 4", start: "2024-01-16", end: "2024-01-20", status: "pending", metadata: { resource: "Alice" } },
    ];

    it("should filter tasks by status", () => {
      const engine = new GanttEngine(createConfig(tasksWithMetadata));

      engine.setFilter({ status: ["pending"] });
      const filtered = engine.getTasks();

      expect(filtered.length).toBe(2);
      expect(filtered.every((t) => t.status === "pending")).toBe(true);
    });

    it("should filter tasks by group", () => {
      const engine = new GanttEngine(createConfig(tasksWithMetadata));

      engine.setFilter({ groups: ["g1"] });
      const filtered = engine.getTasks();

      expect(filtered.length).toBe(2);
      expect(filtered.every((t) => t.group === "g1")).toBe(true);
    });

    it("should filter tasks by resource", () => {
      const engine = new GanttEngine(createConfig(tasksWithMetadata));

      engine.setFilter({ resources: ["Alice"] });
      const filtered = engine.getTasks();

      expect(filtered.length).toBe(1);
      expect(filtered[0]!.id).toBe("4");
    });

    it("should filter tasks by custom predicate", () => {
      const engine = new GanttEngine(createConfig(tasksWithMetadata));

      engine.setFilter({ predicate: (task) => task.name.includes("1") || task.name.includes("3") });
      const filtered = engine.getTasks();

      expect(filtered.length).toBe(2);
      expect(filtered.map((t) => t.id).sort()).toEqual(["1", "3"]);
    });

    it("should combine multiple filter criteria", () => {
      const engine = new GanttEngine(createConfig(tasksWithMetadata));

      engine.setFilter({ status: ["pending", "in-progress"], groups: ["g1"] });
      const filtered = engine.getTasks();

      expect(filtered.length).toBe(2);
    });

    it("should clear filter", () => {
      const engine = new GanttEngine(createConfig(tasksWithMetadata));

      engine.setFilter({ status: ["pending"] });
      expect(engine.getTasks().length).toBe(2);

      engine.clearFilter();
      expect(engine.getTasks().length).toBe(4);
    });

    it("should return current filter", () => {
      const engine = new GanttEngine(createConfig(tasksWithMetadata));
      const filter: FilterConfig = { status: ["pending"] };

      engine.setFilter(filter);

      expect(engine.getFilter()).toEqual(filter);
    });

    it("getAllTasks should return unfiltered tasks", () => {
      const engine = new GanttEngine(createConfig(tasksWithMetadata));

      engine.setFilter({ status: ["pending"] });

      expect(engine.getTasks().length).toBe(2);
      expect(engine.getAllTasks().length).toBe(4);
    });
  });

  describe("View Preset Operations", () => {
    const tasks: GanttTask[] = [
      { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
    ];

    it("should change view preset", () => {
      const engine = new GanttEngine(createConfig(tasks));

      engine.setViewPreset("week");
      const preset = engine.getViewPreset();

      expect(preset.type).toBe("week");
    });

    it("should emit view:change event on preset change", () => {
      const engine = new GanttEngine(createConfig(tasks));
      const handler = vi.fn();

      engine.on("view:change", handler);
      engine.setViewPreset("month");

      expect(handler).toHaveBeenCalledWith(
        expect.objectContaining({ preset: expect.objectContaining({ type: "month" }) })
      );
    });

    it("should recalculate timeline width on preset change", () => {
      const engine = new GanttEngine(createConfig(tasks));

      const dayWidth = engine.getTotalWidth();
      engine.setViewPreset("week");
      const weekWidth = engine.getTotalWidth();

      expect(weekWidth).not.toBe(dayWidth);
    });
  });

  describe("Event System", () => {
    const tasks: GanttTask[] = [
      { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
    ];

    it("should subscribe and unsubscribe from events", () => {
      const engine = new GanttEngine(createConfig(tasks));
      const handler = vi.fn();

      const unsubscribe = engine.on("task:update", handler);
      engine.updateTask("1", { name: "Updated" });

      expect(handler).toHaveBeenCalledOnce();

      unsubscribe();
      engine.updateTask("1", { name: "Updated Again" });

      expect(handler).toHaveBeenCalledOnce();
    });

    it("should emit task:add event", () => {
      const engine = new GanttEngine(createConfig(tasks));
      const handler = vi.fn();

      engine.on("task:add", handler);
      engine.addTask({ id: "2", name: "New Task", start: "2024-01-10", end: "2024-01-15" });

      expect(handler).toHaveBeenCalledWith(expect.objectContaining({ task: expect.objectContaining({ id: "2" }) }));
    });

    it("should emit task:remove event", () => {
      const engine = new GanttEngine(createConfig(tasks));
      const handler = vi.fn();

      engine.on("task:remove", handler);
      engine.removeTask("1");

      expect(handler).toHaveBeenCalledWith({ taskId: "1" });
    });

    it("should emit task:select event", () => {
      const engine = new GanttEngine(createConfig(tasks));
      const handler = vi.fn();

      engine.on("task:select", handler);
      engine.selectTask("1");

      expect(handler).toHaveBeenCalledWith(expect.objectContaining({ task: expect.objectContaining({ id: "1" }) }));
    });

    it("should emit group:toggle event", () => {
      const engine = new GanttEngine({
        ...createConfig(tasks),
        groups: [{ id: "g1", name: "Group 1" }],
      });
      const handler = vi.fn();

      engine.on("group:toggle", handler);
      engine.toggleGroup("g1");

      expect(handler).toHaveBeenCalled();
    });
  });

  describe("Selection", () => {
    const tasks: GanttTask[] = [
      { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
      { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10" },
    ];

    it("should select and deselect tasks", () => {
      const engine = new GanttEngine(createConfig(tasks));

      engine.selectTask("1");
      expect(engine.getSelectedTaskId()).toBe("1");
      expect(engine.isTaskSelected("1")).toBe(true);
      expect(engine.isTaskSelected("2")).toBe(false);

      engine.selectTask(null);
      expect(engine.getSelectedTaskId()).toBeNull();
    });
  });

  describe("Navigation", () => {
    const tasks: GanttTask[] = [
      { id: "1", name: "Task 1", start: "2024-01-15", end: "2024-01-20" },
    ];

    it("should return scroll position for today", () => {
      const engine = new GanttEngine(createConfig(tasks));
      const position = engine.scrollToToday();

      expect(typeof position).toBe("number");
    });

    it("should return scroll position for specific date", () => {
      const engine = new GanttEngine(createConfig(tasks));
      const position = engine.scrollToDate("2024-01-15");

      expect(position).toBeGreaterThan(0);
    });

    it("should return today line position when enabled and today is in range", () => {
      const today = new Date();
      const start = new Date(today);
      start.setDate(start.getDate() - 7);
      const end = new Date(today);
      end.setDate(end.getDate() + 7);
      
      const tasksInRange: GanttTask[] = [
        { id: "1", name: "Current Task", start: start.toISOString().split("T")[0]!, end: end.toISOString().split("T")[0]! },
      ];
      const engine = new GanttEngine(createConfig(tasksInRange, { showTodayLine: true }));
      const position = engine.getTodayPosition();

      expect(typeof position).toBe("number");
    });

    it("should return null for today line when disabled", () => {
      const engine = new GanttEngine(createConfig(tasks, { showTodayLine: false }));
      const position = engine.getTodayPosition();

      expect(position).toBeNull();
    });
  });

  describe("Configuration", () => {
    it("should merge draggable config correctly", () => {
      const engine = new GanttEngine({ tasks: [], draggable: { enabled: false } });
      const config = engine.getConfig();

      expect(config.draggable.enabled).toBe(false);
      expect(config.draggable.cascade).toBeDefined();
    });

    it("should handle boolean draggable config", () => {
      const engine = new GanttEngine({ tasks: [], draggable: false });
      const config = engine.getConfig();

      expect(config.draggable.enabled).toBe(false);
    });

    it("should merge dependencies config correctly", () => {
      const engine = new GanttEngine({ tasks: [], dependencies: { enabled: true, lineType: "straight" } });
      const config = engine.getConfig();

      expect(config.dependencies.lineType).toBe("straight");
      expect(config.dependencies.showArrows).toBeDefined();
    });

    it("should merge theme config correctly", () => {
      const engine = new GanttEngine({ tasks: [], theme: { rowHeight: 60 } });
      const config = engine.getConfig();

      expect(config.theme.rowHeight).toBe(60);
      expect(config.theme.taskBarHeight).toBeDefined();
    });
  });

  describe("Lifecycle", () => {
    it("should cleanup on destroy", () => {
      const engine = new GanttEngine({ tasks: [] });
      const handler = vi.fn();

      engine.on("task:add", handler);
      engine.destroy();
      engine.addTask({ id: "1", name: "Test", start: "2024-01-01", end: "2024-01-05" });

      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe("Layout Information", () => {
    const tasks: GanttTask[] = [
      { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
      { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10" },
    ];

    it("should return total width", () => {
      const engine = new GanttEngine(createConfig(tasks));
      expect(engine.getTotalWidth()).toBeGreaterThan(0);
    });

    it("should return total height", () => {
      const engine = new GanttEngine(createConfig(tasks));
      expect(engine.getTotalHeight()).toBeGreaterThan(0);
    });

    it("should return header cells", () => {
      const engine = new GanttEngine(createConfig(tasks));
      const headers = engine.getHeaderCells();

      expect(headers.primary.length).toBeGreaterThan(0);
      expect(headers.secondary.length).toBeGreaterThan(0);
    });

    it("should return rows", () => {
      const engine = new GanttEngine(createConfig(tasks));
      const rows = engine.getRows();

      expect(rows.length).toBe(2);
    });
  });

  describe("Dependency Paths", () => {
    const tasksWithDeps: GanttTask[] = [
      { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
      { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", dependencies: ["1"] },
    ];

    it("should return dependency paths when enabled", () => {
      const engine = new GanttEngine(createConfig(tasksWithDeps, { dependencies: { enabled: true } }));
      const paths = engine.getDependencyPaths();

      expect(paths.length).toBe(1);
      expect(paths[0]!.fromId).toBe("1");
      expect(paths[0]!.toId).toBe("2");
    });

    it("should return empty array when dependencies disabled", () => {
      const engine = new GanttEngine(createConfig(tasksWithDeps, { dependencies: { enabled: false } }));
      const paths = engine.getDependencyPaths();

      expect(paths).toEqual([]);
    });
  });
});
