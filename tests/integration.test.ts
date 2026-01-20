import { describe, it, expect, beforeEach, vi } from "vitest";
import { GanttEngine } from "../src/core/GanttEngine";
import type { GanttTask, GanttConfig } from "../src/types";

describe("Integration Tests", () => {
  function createEngine(tasks: GanttTask[], overrides?: Partial<GanttConfig>): GanttEngine {
    return new GanttEngine({
      tasks,
      viewPreset: "day",
      draggable: { enabled: true, cascade: true, snapToGrid: false, minDuration: 1 },
      dependencies: { enabled: true },
      ...overrides,
    });
  }

  describe("End-to-End Drag Flow", () => {
    it("should complete full drag lifecycle", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
      ];
      const engine = createEngine(tasks);

      const dragStartHandler = vi.fn();
      const dragMoveHandler = vi.fn();
      const dragEndHandler = vi.fn();

      engine.on("drag:start", dragStartHandler);
      engine.on("drag:move", dragMoveHandler);
      engine.on("drag:end", dragEndHandler);

      expect(engine.isDragging()).toBe(false);

      engine.startDrag("1", "move", 0, 0);
      expect(engine.isDragging()).toBe(true);
      expect(dragStartHandler).toHaveBeenCalled();

      const columnWidth = engine.getViewPreset().columnWidth;
      engine.updateDrag(columnWidth * 2, 0);
      expect(dragMoveHandler).toHaveBeenCalled();

      engine.endDrag();
      expect(engine.isDragging()).toBe(false);
      expect(dragEndHandler).toHaveBeenCalled();

      const task = engine.getTaskById("1");
      expect(task?.start).toBe("2024-01-03");
    });

    it("should cancel drag and restore state", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
      ];
      const engine = createEngine(tasks);
      const cancelHandler = vi.fn();

      engine.on("drag:cancel", cancelHandler);

      engine.startDrag("1", "move", 0, 0);
      const columnWidth = engine.getViewPreset().columnWidth;
      engine.updateDrag(columnWidth * 5, 0);

      engine.cancelDrag();

      expect(cancelHandler).toHaveBeenCalled();
      expect(engine.isDragging()).toBe(false);

      const task = engine.getTaskById("1");
      expect(task?.start).toBe("2024-01-01");
    });
  });

  describe("Cascade Updates", () => {
    it("should cascade move to downstream tasks", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
        { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", dependencies: ["1"] },
        { id: "3", name: "Task 3", start: "2024-01-11", end: "2024-01-15", dependencies: ["2"] },
      ];
      const engine = createEngine(tasks);

      engine.startDrag("1", "move", 0, 0);
      const columnWidth = engine.getViewPreset().columnWidth;
      engine.updateDrag(columnWidth * 5, 0);
      engine.endDrag();

      expect(engine.getTaskById("1")?.start).toBe("2024-01-06");
      expect(engine.getTaskById("2")?.start).toBe("2024-01-11");
      expect(engine.getTaskById("3")?.start).toBe("2024-01-16");
    });

    it("should not cascade when cascade is disabled", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
        { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", dependencies: ["1"] },
      ];
      const engine = createEngine(tasks, { draggable: { enabled: true, cascade: false } });

      engine.startDrag("1", "move", 0, 0);
      const columnWidth = engine.getViewPreset().columnWidth;
      engine.updateDrag(columnWidth * 5, 0);
      engine.endDrag();

      expect(engine.getTaskById("1")?.start).toBe("2024-01-06");
      expect(engine.getTaskById("2")?.start).toBe("2024-01-06");
    });
  });

  describe("Multi-Component Coordination", () => {
    it("should update dependency graph on task add", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
      ];
      const engine = createEngine(tasks);

      engine.addTask({ id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", dependencies: ["1"] });

      const paths = engine.getDependencyPaths();
      expect(paths.length).toBe(1);
      expect(paths[0]!.fromId).toBe("1");
      expect(paths[0]!.toId).toBe("2");
    });

    it("should update dependency graph on task remove", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
        { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", dependencies: ["1"] },
      ];
      const engine = createEngine(tasks);

      expect(engine.getDependencyPaths().length).toBe(1);

      engine.removeTask("1");

      expect(engine.getDependencyPaths().length).toBe(0);
    });

    it("should update row layout on group toggle", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05", group: "g1" },
        { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", group: "g1" },
      ];
      const engine = createEngine(tasks, { groups: [{ id: "g1", name: "Group 1" }] });

      const initialHeight = engine.getTotalHeight();

      engine.toggleGroup("g1");
      const collapsedHeight = engine.getTotalHeight();

      expect(collapsedHeight).toBeLessThan(initialHeight);

      engine.toggleGroup("g1");
      const expandedHeight = engine.getTotalHeight();

      expect(expandedHeight).toBe(initialHeight);
    });

    it("should update time range on task add", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
      ];
      const engine = createEngine(tasks);

      const initialWidth = engine.getTotalWidth();

      engine.addTask({ id: "2", name: "Far Future Task", start: "2025-06-01", end: "2025-06-30" });

      const newWidth = engine.getTotalWidth();
      expect(newWidth).toBeGreaterThanOrEqual(initialWidth);
    });

    it("should update coordinates on view preset change", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
      ];
      const engine = createEngine(tasks);

      const dayCoords = engine.getTaskCoordinates("1");

      engine.setViewPreset("week");
      const weekCoords = engine.getTaskCoordinates("1");

      expect(weekCoords!.width).not.toBe(dayCoords!.width);
    });
  });

  describe("Filter and Layout Interaction", () => {
    it("should update layout when filter changes", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05", status: "pending" },
        { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", status: "completed" },
      ];
      const engine = createEngine(tasks);

      const initialRows = engine.getRows().length;

      engine.setFilter({ status: ["pending"] });
      const filteredRows = engine.getRows().length;

      expect(filteredRows).toBeLessThan(initialRows);
    });

    it("should maintain filter when adding new tasks", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05", status: "pending" },
      ];
      const engine = createEngine(tasks);

      engine.setFilter({ status: ["pending"] });
      engine.addTask({ id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", status: "completed" });

      const visible = engine.getTasks();
      expect(visible.length).toBe(1);
      expect(visible[0]!.id).toBe("1");
    });
  });

  describe("Complex Dependency Scenarios", () => {
    it("should handle diamond dependency pattern", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Start", start: "2024-01-01", end: "2024-01-05" },
        { id: "2", name: "Path A", start: "2024-01-06", end: "2024-01-10", dependencies: ["1"] },
        { id: "3", name: "Path B", start: "2024-01-06", end: "2024-01-08", dependencies: ["1"] },
        { id: "4", name: "End", start: "2024-01-11", end: "2024-01-15", dependencies: ["2", "3"] },
      ];
      const engine = createEngine(tasks);

      const paths = engine.getDependencyPaths();
      expect(paths.length).toBe(4);

      engine.startDrag("1", "move", 0, 0);
      const columnWidth = engine.getViewPreset().columnWidth;
      engine.updateDrag(columnWidth * 5, 0);
      engine.endDrag();

      expect(engine.getTaskById("1")?.start).toBe("2024-01-06");
      expect(engine.getTaskById("2")?.start).toBe("2024-01-11");
      expect(engine.getTaskById("3")?.start).toBe("2024-01-11");
      expect(engine.getTaskById("4")?.start).toBe("2024-01-16");
    });
  });
});
