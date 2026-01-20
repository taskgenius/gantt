/**
 * CascadeScheduler unit tests
 *
 * Tests for cascade move operations, push dependencies,
 * and constraint validation.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { CascadeScheduler } from "../src/core/CascadeScheduler";
import { TaskStore } from "../src/core/TaskStore";
import { DependencyGraph } from "../src/core/DependencyGraph";
import { NativeDateAdapter } from "../src/adapters/NativeDateAdapter";
import type { GanttTask } from "../src/types";

describe("CascadeScheduler", () => {
  let scheduler: CascadeScheduler;
  let taskStore: TaskStore;
  let dependencyGraph: DependencyGraph;
  let adapter: NativeDateAdapter;

  /**
   * Helper to create a chain of dependent tasks
   * Task 1 -> Task 2 -> Task 3
   */
  function createLinearChain(): GanttTask[] {
    return [
      { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
      { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", dependencies: ["1"] },
      { id: "3", name: "Task 3", start: "2024-01-11", end: "2024-01-15", dependencies: ["2"] },
    ];
  }

  /**
   * Helper to create a diamond dependency structure
   *     1
   *    / \
   *   2   3
   *    \ /
   *     4
   */
  function createDiamondDependency(): GanttTask[] {
    return [
      { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
      { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", dependencies: ["1"] },
      { id: "3", name: "Task 3", start: "2024-01-06", end: "2024-01-08", dependencies: ["1"] },
      { id: "4", name: "Task 4", start: "2024-01-11", end: "2024-01-15", dependencies: ["2", "3"] },
    ];
  }

  beforeEach(() => {
    taskStore = new TaskStore();
    dependencyGraph = new DependencyGraph();
    adapter = new NativeDateAdapter();
    scheduler = new CascadeScheduler(taskStore, dependencyGraph, adapter);
  });

  // ===========================================================================
  // moveWithCascade
  // ===========================================================================

  describe("moveWithCascade", () => {
    beforeEach(() => {
      const tasks = createLinearChain();
      tasks.forEach((t) => taskStore.addTask(t));
      dependencyGraph.buildFromTasks(tasks);
    });

    it("should return empty result for zero delta", () => {
      const snapshot = taskStore.createSnapshot();
      const result = scheduler.moveWithCascade("1", 0, snapshot);

      expect(result.updates).toEqual([]);
      expect(result.affectedIds).toEqual([]);
    });

    it("should move task and all downstream tasks forward", () => {
      const snapshot = taskStore.createSnapshot();
      const result = scheduler.moveWithCascade("1", 5, snapshot);

      expect(result.affectedIds).toContain("1");
      expect(result.affectedIds).toContain("2");
      expect(result.affectedIds).toContain("3");

      // Apply updates
      taskStore.batchUpdateTasks(result.updates);

      // Verify new dates
      expect(taskStore.getById("1")?.start).toBe("2024-01-06");
      expect(taskStore.getById("1")?.end).toBe("2024-01-10");
      expect(taskStore.getById("2")?.start).toBe("2024-01-11");
      expect(taskStore.getById("2")?.end).toBe("2024-01-15");
      expect(taskStore.getById("3")?.start).toBe("2024-01-16");
      expect(taskStore.getById("3")?.end).toBe("2024-01-20");
    });

    it("should move task and all downstream tasks backward", () => {
      const snapshot = taskStore.createSnapshot();
      const result = scheduler.moveWithCascade("1", -1, snapshot);

      taskStore.batchUpdateTasks(result.updates);

      expect(taskStore.getById("1")?.start).toBe("2023-12-31");
      expect(taskStore.getById("2")?.start).toBe("2024-01-05");
      expect(taskStore.getById("3")?.start).toBe("2024-01-10");
    });

    it("should preserve gaps between tasks (gap-preserving cascade)", () => {
      // Task 2 has a 1-day gap after Task 1 ends
      const snapshot = taskStore.createSnapshot();
      const result = scheduler.moveWithCascade("1", 5, snapshot);

      taskStore.batchUpdateTasks(result.updates);

      // The gap should be preserved
      const task1End = new Date(taskStore.getById("1")!.end);
      const task2Start = new Date(taskStore.getById("2")!.start);
      const gapDays = (task2Start.getTime() - task1End.getTime()) / (24 * 60 * 60 * 1000);

      expect(gapDays).toBe(1); // Original gap was 1 day
    });

    it("should only move downstream tasks, not upstream", () => {
      const snapshot = taskStore.createSnapshot();
      const result = scheduler.moveWithCascade("2", 5, snapshot);

      // Task 1 should not be affected
      expect(result.affectedIds).not.toContain("1");

      // Task 2 and 3 should be affected
      expect(result.affectedIds).toContain("2");
      expect(result.affectedIds).toContain("3");
    });

    it("should handle diamond dependencies correctly", () => {
      // Reset with diamond structure
      const tasks = createDiamondDependency();
      taskStore.setTasks(tasks);
      dependencyGraph.buildFromTasks(tasks);

      const snapshot = taskStore.createSnapshot();
      const result = scheduler.moveWithCascade("1", 5, snapshot);

      // All 4 tasks should be affected
      expect(result.affectedIds.length).toBe(4);

      taskStore.batchUpdateTasks(result.updates);

      // All should move by 5 days
      expect(taskStore.getById("1")?.start).toBe("2024-01-06");
      expect(taskStore.getById("2")?.start).toBe("2024-01-11");
      expect(taskStore.getById("3")?.start).toBe("2024-01-11");
      expect(taskStore.getById("4")?.start).toBe("2024-01-16");
    });

    it("should handle moving middle task in chain", () => {
      const snapshot = taskStore.createSnapshot();
      const result = scheduler.moveWithCascade("2", 3, snapshot);

      // Only Task 2 and 3 should move
      expect(result.affectedIds).toEqual(["2", "3"]);

      taskStore.batchUpdateTasks(result.updates);

      // Task 1 unchanged
      expect(taskStore.getById("1")?.start).toBe("2024-01-01");

      // Task 2 and 3 moved
      expect(taskStore.getById("2")?.start).toBe("2024-01-09");
      expect(taskStore.getById("3")?.start).toBe("2024-01-14");
    });

    it("should handle moving leaf task (no downstream)", () => {
      const snapshot = taskStore.createSnapshot();
      const result = scheduler.moveWithCascade("3", 5, snapshot);

      // Only Task 3 should be affected
      expect(result.affectedIds).toEqual(["3"]);

      taskStore.batchUpdateTasks(result.updates);

      expect(taskStore.getById("3")?.start).toBe("2024-01-16");
      expect(taskStore.getById("3")?.end).toBe("2024-01-20");
    });
  });

  // ===========================================================================
  // resizeWithPush
  // ===========================================================================

  describe("resizeWithPush", () => {
    beforeEach(() => {
      const tasks = createLinearChain();
      tasks.forEach((t) => taskStore.addTask(t));
      dependencyGraph.buildFromTasks(tasks);
    });

    it("should resize task without pushing if no overlap", () => {
      // Extend Task 1 end but not enough to overlap with Task 2
      const result = scheduler.resizeWithPush("1", "2024-01-05");

      expect(result.affectedIds).toEqual(["1"]);
    });

    it("should push dependent task when resize creates overlap", () => {
      // Extend Task 1 to overlap with Task 2 start
      const result = scheduler.resizeWithPush("1", "2024-01-07");

      // Task 1 and Task 2 should be affected
      expect(result.affectedIds).toContain("1");
      expect(result.affectedIds).toContain("2");

      taskStore.batchUpdateTasks(result.updates);

      // Task 2 should be pushed to day after new Task 1 end
      expect(taskStore.getById("2")?.start).toBe("2024-01-08");
    });

    it("should cascade push through multiple dependents", () => {
      // Extend Task 1 to heavily overlap
      const result = scheduler.resizeWithPush("1", "2024-01-10");

      taskStore.batchUpdateTasks(result.updates);

      // Task 2 pushed
      expect(taskStore.getById("2")?.start).toBe("2024-01-11");
      
      // Task 3 should also be pushed (since Task 2 moved)
      expect(result.affectedIds).toContain("3");
    });

    it("should not push when end date moves backward", () => {
      // Shrink Task 1 end
      const result = scheduler.resizeWithPush("1", "2024-01-03");

      // Only Task 1 should be affected
      expect(result.affectedIds).toEqual(["1"]);
    });

    it("should preserve task duration when pushing", () => {
      const originalTask2 = taskStore.getById("2")!;
      const originalDuration =
        new Date(originalTask2.end).getTime() - new Date(originalTask2.start).getTime();

      const result = scheduler.resizeWithPush("1", "2024-01-08");
      taskStore.batchUpdateTasks(result.updates);

      const newTask2 = taskStore.getById("2")!;
      const newDuration =
        new Date(newTask2.end).getTime() - new Date(newTask2.start).getTime();

      expect(newDuration).toBe(originalDuration);
    });

    it("should return empty result for non-existent task", () => {
      const result = scheduler.resizeWithPush("non-existent", "2024-01-10");

      expect(result.updates).toEqual([]);
      expect(result.affectedIds).toEqual([]);
    });
  });

  // ===========================================================================
  // resizeStartWithPush
  // ===========================================================================

  describe("resizeStartWithPush", () => {
    beforeEach(() => {
      const tasks = createLinearChain();
      tasks.forEach((t) => taskStore.addTask(t));
      dependencyGraph.buildFromTasks(tasks);
    });

    it("should only update the resized task", () => {
      const result = scheduler.resizeStartWithPush("2", "2024-01-04");

      expect(result.affectedIds).toEqual(["2"]);

      taskStore.batchUpdateTasks(result.updates);
      expect(taskStore.getById("2")?.start).toBe("2024-01-04");
    });

    it("should return empty result for non-existent task", () => {
      const result = scheduler.resizeStartWithPush("non-existent", "2024-01-01");

      expect(result.updates).toEqual([]);
      expect(result.affectedIds).toEqual([]);
    });
  });

  // ===========================================================================
  // validateMove
  // ===========================================================================

  describe("validateMove", () => {
    beforeEach(() => {
      const tasks = createLinearChain();
      tasks.forEach((t) => taskStore.addTask(t));
      dependencyGraph.buildFromTasks(tasks);
    });

    it("should return true for valid move (after predecessor ends)", () => {
      const isValid = scheduler.validateMove("2", "2024-01-06");

      expect(isValid).toBe(true);
    });

    it("should return false for invalid move (before predecessor ends)", () => {
      const isValid = scheduler.validateMove("2", "2024-01-05");

      expect(isValid).toBe(false);
    });

    it("should return false for move to same day as predecessor ends", () => {
      const isValid = scheduler.validateMove("2", "2024-01-05");

      expect(isValid).toBe(false);
    });

    it("should return true for task with no predecessors", () => {
      const isValid = scheduler.validateMove("1", "2024-02-01");

      expect(isValid).toBe(true);
    });

    it("should return false for non-existent task", () => {
      const isValid = scheduler.validateMove("non-existent", "2024-01-01");

      expect(isValid).toBe(false);
    });

    it("should validate against all predecessors", () => {
      // Use diamond structure
      const tasks = createDiamondDependency();
      taskStore.setTasks(tasks);
      dependencyGraph.buildFromTasks(tasks);

      // Task 4 depends on both Task 2 (ends 2024-01-10) and Task 3 (ends 2024-01-08)
      // Move to 2024-01-09 would violate Task 2's end date
      const isValid = scheduler.validateMove("4", "2024-01-09");

      expect(isValid).toBe(false);
    });
  });

  // ===========================================================================
  // getEarliestStart
  // ===========================================================================

  describe("getEarliestStart", () => {
    beforeEach(() => {
      const tasks = createLinearChain();
      tasks.forEach((t) => taskStore.addTask(t));
      dependencyGraph.buildFromTasks(tasks);
    });

    it("should return null for task with no predecessors", () => {
      const earliest = scheduler.getEarliestStart("1");

      expect(earliest).toBeNull();
    });

    it("should return day after predecessor ends", () => {
      const earliest = scheduler.getEarliestStart("2");

      expect(earliest).toBe("2024-01-06");
    });

    it("should return day after latest predecessor for multiple dependencies", () => {
      // Use diamond structure
      const tasks = createDiamondDependency();
      taskStore.setTasks(tasks);
      dependencyGraph.buildFromTasks(tasks);

      // Task 4 depends on Task 2 (ends 2024-01-10) and Task 3 (ends 2024-01-08)
      const earliest = scheduler.getEarliestStart("4");

      expect(earliest).toBe("2024-01-11"); // Day after Task 2 ends
    });
  });

  // ===========================================================================
  // Edge Cases
  // ===========================================================================

  describe("Edge Cases", () => {
    it("should handle empty task store", () => {
      const result = scheduler.moveWithCascade("1", 5, []);

      expect(result.updates).toEqual([]);
    });

    it("should handle task with no dependencies in graph", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
        { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10" },
      ];
      tasks.forEach((t) => taskStore.addTask(t));
      dependencyGraph.buildFromTasks(tasks);

      const snapshot = taskStore.createSnapshot();
      const result = scheduler.moveWithCascade("1", 5, snapshot);

      // Only Task 1 should be affected (no dependencies)
      expect(result.affectedIds).toEqual(["1"]);
    });

    it("should handle orphaned tasks in snapshot", () => {
      const tasks = createLinearChain();
      tasks.forEach((t) => taskStore.addTask(t));
      dependencyGraph.buildFromTasks(tasks);

      // Create snapshot with different tasks
      const differentSnapshot: GanttTask[] = [
        { id: "1", name: "Different Task", start: "2024-02-01", end: "2024-02-05" },
      ];

      const result = scheduler.moveWithCascade("1", 5, differentSnapshot);

      // Should use snapshot dates
      taskStore.batchUpdateTasks(result.updates);
      expect(taskStore.getById("1")?.start).toBe("2024-02-06");
    });

    it("should handle year boundary correctly", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-12-28", end: "2024-12-31" },
        { id: "2", name: "Task 2", start: "2025-01-01", end: "2025-01-05", dependencies: ["1"] },
      ];
      tasks.forEach((t) => taskStore.addTask(t));
      dependencyGraph.buildFromTasks(tasks);

      const snapshot = taskStore.createSnapshot();
      const result = scheduler.moveWithCascade("1", 5, snapshot);

      taskStore.batchUpdateTasks(result.updates);

      expect(taskStore.getById("1")?.start).toBe("2025-01-02");
      expect(taskStore.getById("2")?.start).toBe("2025-01-06");
    });
  });
});
