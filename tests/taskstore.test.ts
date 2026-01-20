/**
 * TaskStore unit tests
 *
 * Comprehensive tests for task and group CRUD operations,
 * event emission, and snapshot/restore functionality.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { TaskStore } from "../src/core/TaskStore";
import type { GanttTask, TaskGroup } from "../src/types";

describe("TaskStore", () => {
  let store: TaskStore;

  const sampleTasks: GanttTask[] = [
    { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
    { id: "2", name: "Task 2", start: "2024-01-03", end: "2024-01-08" },
    { id: "3", name: "Task 3", start: "2024-01-10", end: "2024-01-15", group: "g1" },
  ];

  const sampleGroups: TaskGroup[] = [
    { id: "g1", name: "Group 1", order: 1 },
    { id: "g2", name: "Group 2", order: 2 },
  ];

  beforeEach(() => {
    store = new TaskStore();
  });

  // ===========================================================================
  // Task CRUD Operations
  // ===========================================================================

  describe("Task CRUD Operations", () => {
    describe("addTask", () => {
      it("should add a new task", () => {
        store.addTask(sampleTasks[0]!);

        expect(store.taskCount).toBe(1);
        expect(store.getById("1")).toEqual(sampleTasks[0]);
      });

      it("should not add duplicate task with same ID", () => {
        const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

        store.addTask(sampleTasks[0]!);
        store.addTask(sampleTasks[0]!);

        expect(store.taskCount).toBe(1);
        expect(warnSpy).toHaveBeenCalledWith(
          expect.stringContaining("already exists")
        );

        warnSpy.mockRestore();
      });

      it("should emit task:add event", () => {
        const handler = vi.fn();
        store.on("task:add", handler);

        store.addTask(sampleTasks[0]!);

        expect(handler).toHaveBeenCalledOnce();
        expect(handler).toHaveBeenCalledWith({
          task: expect.objectContaining({ id: "1" }),
        });
      });

      it("should store a copy of the task (immutability)", () => {
        const task = { ...sampleTasks[0]! };
        store.addTask(task);

        task.name = "Modified";

        expect(store.getById("1")?.name).toBe("Task 1");
      });
    });

    describe("removeTask", () => {
      beforeEach(() => {
        store.addTask(sampleTasks[0]!);
        store.addTask(sampleTasks[1]!);
      });

      it("should remove an existing task", () => {
        const result = store.removeTask("1");

        expect(result).toBe(true);
        expect(store.taskCount).toBe(1);
        expect(store.getById("1")).toBeUndefined();
      });

      it("should return false when removing non-existent task", () => {
        const result = store.removeTask("non-existent");

        expect(result).toBe(false);
        expect(store.taskCount).toBe(2);
      });

      it("should emit task:remove event", () => {
        const handler = vi.fn();
        store.on("task:remove", handler);

        store.removeTask("1");

        expect(handler).toHaveBeenCalledOnce();
        expect(handler).toHaveBeenCalledWith({ taskId: "1" });
      });
    });

    describe("updateTask", () => {
      beforeEach(() => {
        store.addTask(sampleTasks[0]!);
      });

      it("should update an existing task", () => {
        const result = store.updateTask("1", { name: "Updated Task 1" });

        expect(result).toBe(true);
        expect(store.getById("1")?.name).toBe("Updated Task 1");
      });

      it("should return false when updating non-existent task", () => {
        const result = store.updateTask("non-existent", { name: "Test" });

        expect(result).toBe(false);
      });

      it("should not change task ID even if updates include ID", () => {
        store.updateTask("1", { id: "changed", name: "Updated" } as Partial<GanttTask>);

        expect(store.getById("1")).toBeDefined();
        expect(store.getById("changed")).toBeUndefined();
      });

      it("should emit task:update event with changes", () => {
        const handler = vi.fn();
        store.on("task:update", handler);

        store.updateTask("1", { progress: 50, status: "in-progress" });

        expect(handler).toHaveBeenCalledOnce();
        expect(handler).toHaveBeenCalledWith({
          task: expect.objectContaining({ id: "1", progress: 50 }),
          changes: { progress: 50, status: "in-progress" },
        });
      });

      it("should merge updates with existing data", () => {
        store.updateTask("1", { progress: 50 });
        store.updateTask("1", { status: "completed" });

        const task = store.getById("1");
        expect(task?.progress).toBe(50);
        expect(task?.status).toBe("completed");
        expect(task?.name).toBe("Task 1");
      });
    });

    describe("batchUpdateTasks", () => {
      beforeEach(() => {
        sampleTasks.forEach((t) => store.addTask(t));
      });

      it("should update multiple tasks at once", () => {
        store.batchUpdateTasks([
          { id: "1", updates: { progress: 25 } },
          { id: "2", updates: { progress: 50 } },
          { id: "3", updates: { progress: 75 } },
        ]);

        expect(store.getById("1")?.progress).toBe(25);
        expect(store.getById("2")?.progress).toBe(50);
        expect(store.getById("3")?.progress).toBe(75);
      });

      it("should emit task:update event for each updated task", () => {
        const handler = vi.fn();
        store.on("task:update", handler);

        store.batchUpdateTasks([
          { id: "1", updates: { progress: 25 } },
          { id: "2", updates: { progress: 50 } },
        ]);

        expect(handler).toHaveBeenCalledTimes(2);
      });

      it("should skip non-existent tasks gracefully", () => {
        store.batchUpdateTasks([
          { id: "1", updates: { progress: 25 } },
          { id: "non-existent", updates: { progress: 50 } },
        ]);

        expect(store.getById("1")?.progress).toBe(25);
      });
    });

    describe("getById", () => {
      beforeEach(() => {
        store.addTask(sampleTasks[0]!);
      });

      it("should return a copy of the task", () => {
        const task = store.getById("1");
        task!.name = "Modified";

        expect(store.getById("1")?.name).toBe("Task 1");
      });

      it("should return undefined for non-existent task", () => {
        expect(store.getById("non-existent")).toBeUndefined();
      });
    });

    describe("getTasks", () => {
      it("should return all tasks in order", () => {
        sampleTasks.forEach((t) => store.addTask(t));

        const tasks = store.getTasks();

        expect(tasks.length).toBe(3);
        expect(tasks[0]?.id).toBe("1");
        expect(tasks[1]?.id).toBe("2");
        expect(tasks[2]?.id).toBe("3");
      });

      it("should return copies (immutability)", () => {
        store.addTask(sampleTasks[0]!);

        const tasks = store.getTasks();
        tasks[0]!.name = "Modified";

        expect(store.getById("1")?.name).toBe("Task 1");
      });

      it("should return empty array when no tasks", () => {
        expect(store.getTasks()).toEqual([]);
      });
    });

    describe("setTasks", () => {
      it("should replace all existing tasks", () => {
        store.addTask(sampleTasks[0]!);
        store.addTask(sampleTasks[1]!);

        store.setTasks([sampleTasks[2]!]);

        expect(store.taskCount).toBe(1);
        expect(store.getById("3")).toBeDefined();
        expect(store.getById("1")).toBeUndefined();
      });

      it("should work with empty array", () => {
        store.addTask(sampleTasks[0]!);
        store.setTasks([]);

        expect(store.taskCount).toBe(0);
      });
    });

    describe("hasTask", () => {
      it("should return true for existing task", () => {
        store.addTask(sampleTasks[0]!);

        expect(store.hasTask("1")).toBe(true);
      });

      it("should return false for non-existent task", () => {
        expect(store.hasTask("1")).toBe(false);
      });
    });

    describe("clearTasks", () => {
      it("should remove all tasks", () => {
        sampleTasks.forEach((t) => store.addTask(t));

        store.clearTasks();

        expect(store.taskCount).toBe(0);
      });

      it("should emit task:remove for each task", () => {
        sampleTasks.forEach((t) => store.addTask(t));
        const handler = vi.fn();
        store.on("task:remove", handler);

        store.clearTasks();

        expect(handler).toHaveBeenCalledTimes(3);
      });
    });
  });

  // ===========================================================================
  // Group Operations
  // ===========================================================================

  describe("Group Operations", () => {
    describe("addGroup", () => {
      it("should add a new group", () => {
        store.addGroup(sampleGroups[0]!);

        expect(store.groupCount).toBe(1);
        expect(store.getGroupById("g1")).toEqual(sampleGroups[0]);
      });

      it("should not add duplicate group", () => {
        const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

        store.addGroup(sampleGroups[0]!);
        store.addGroup(sampleGroups[0]!);

        expect(store.groupCount).toBe(1);
        expect(warnSpy).toHaveBeenCalled();

        warnSpy.mockRestore();
      });
    });

    describe("removeGroup", () => {
      beforeEach(() => {
        store.addGroup(sampleGroups[0]!);
        store.addGroup(sampleGroups[1]!);
      });

      it("should remove an existing group", () => {
        const result = store.removeGroup("g1");

        expect(result).toBe(true);
        expect(store.groupCount).toBe(1);
        expect(store.getGroupById("g1")).toBeUndefined();
      });

      it("should return false for non-existent group", () => {
        const result = store.removeGroup("non-existent");

        expect(result).toBe(false);
      });
    });

    describe("updateGroup", () => {
      beforeEach(() => {
        store.addGroup(sampleGroups[0]!);
      });

      it("should update an existing group", () => {
        const result = store.updateGroup("g1", { name: "Updated Group" });

        expect(result).toBe(true);
        expect(store.getGroupById("g1")?.name).toBe("Updated Group");
      });

      it("should return false for non-existent group", () => {
        const result = store.updateGroup("non-existent", { name: "Test" });

        expect(result).toBe(false);
      });
    });

    describe("toggleGroupCollapsed", () => {
      beforeEach(() => {
        store.addGroup(sampleGroups[0]!);
      });

      it("should toggle collapsed state from false to true", () => {
        const result = store.toggleGroupCollapsed("g1");

        expect(result).toBe(true);
        expect(store.getGroupById("g1")?.collapsed).toBe(true);
      });

      it("should toggle collapsed state from true to false", () => {
        store.updateGroup("g1", { collapsed: true });

        const result = store.toggleGroupCollapsed("g1");

        expect(result).toBe(false);
        expect(store.getGroupById("g1")?.collapsed).toBe(false);
      });

      it("should return undefined for non-existent group", () => {
        const result = store.toggleGroupCollapsed("non-existent");

        expect(result).toBeUndefined();
      });

      it("should emit group:toggle event", () => {
        const handler = vi.fn();
        store.on("group:toggle", handler);

        store.toggleGroupCollapsed("g1");

        expect(handler).toHaveBeenCalledOnce();
        expect(handler).toHaveBeenCalledWith({
          group: expect.objectContaining({ id: "g1" }),
          collapsed: true,
        });
      });
    });

    describe("getGroups", () => {
      it("should return groups sorted by order", () => {
        store.addGroup({ id: "g3", name: "Group 3", order: 3 });
        store.addGroup({ id: "g1", name: "Group 1", order: 1 });
        store.addGroup({ id: "g2", name: "Group 2", order: 2 });

        const groups = store.getGroups();

        expect(groups[0]?.id).toBe("g1");
        expect(groups[1]?.id).toBe("g2");
        expect(groups[2]?.id).toBe("g3");
      });
    });

    describe("setGroups", () => {
      it("should replace all existing groups", () => {
        store.addGroup(sampleGroups[0]!);

        store.setGroups([sampleGroups[1]!]);

        expect(store.groupCount).toBe(1);
        expect(store.getGroupById("g2")).toBeDefined();
        expect(store.getGroupById("g1")).toBeUndefined();
      });
    });

    describe("getTasksByGroup", () => {
      beforeEach(() => {
        store.addGroup(sampleGroups[0]!);
        sampleTasks.forEach((t) => store.addTask(t));
      });

      it("should return tasks belonging to the group", () => {
        const tasks = store.getTasksByGroup("g1");

        expect(tasks.length).toBe(1);
        expect(tasks[0]?.id).toBe("3");
      });

      it("should return empty array for group with no tasks", () => {
        const tasks = store.getTasksByGroup("g2");

        expect(tasks).toEqual([]);
      });
    });

    describe("getUngroupedTasks", () => {
      beforeEach(() => {
        sampleTasks.forEach((t) => store.addTask(t));
      });

      it("should return tasks without a group", () => {
        const tasks = store.getUngroupedTasks();

        expect(tasks.length).toBe(2);
        expect(tasks.map((t) => t.id)).toContain("1");
        expect(tasks.map((t) => t.id)).toContain("2");
      });
    });
  });

  // ===========================================================================
  // Snapshot and Restore
  // ===========================================================================

  describe("Snapshot and Restore", () => {
    beforeEach(() => {
      sampleTasks.forEach((t) => store.addTask(t));
    });

    describe("createSnapshot", () => {
      it("should create a copy of all tasks", () => {
        const snapshot = store.createSnapshot();

        expect(snapshot.length).toBe(3);
        expect(snapshot[0]?.id).toBe("1");
      });

      it("should be independent from store (immutability)", () => {
        const snapshot = store.createSnapshot();
        store.updateTask("1", { name: "Modified" });

        expect(snapshot[0]?.name).toBe("Task 1");
      });
    });

    describe("restoreSnapshot", () => {
      it("should restore tasks from snapshot", () => {
        const snapshot = store.createSnapshot();

        store.updateTask("1", { name: "Modified" });
        store.removeTask("2");

        store.restoreSnapshot(snapshot);

        expect(store.taskCount).toBe(3);
        expect(store.getById("1")?.name).toBe("Task 1");
        expect(store.getById("2")).toBeDefined();
      });
    });
  });

  // ===========================================================================
  // Event System
  // ===========================================================================

  describe("Event System", () => {
    describe("on/off", () => {
      it("should subscribe to events", () => {
        const handler = vi.fn();
        store.on("task:add", handler);

        store.addTask(sampleTasks[0]!);

        expect(handler).toHaveBeenCalledOnce();
      });

      it("should return unsubscribe function", () => {
        const handler = vi.fn();
        const unsubscribe = store.on("task:add", handler);

        unsubscribe();
        store.addTask(sampleTasks[0]!);

        expect(handler).not.toHaveBeenCalled();
      });

      it("should unsubscribe with off method", () => {
        const handler = vi.fn();
        store.on("task:add", handler);

        store.off("task:add", handler);
        store.addTask(sampleTasks[0]!);

        expect(handler).not.toHaveBeenCalled();
      });

      it("should allow multiple handlers for same event", () => {
        const handler1 = vi.fn();
        const handler2 = vi.fn();
        store.on("task:add", handler1);
        store.on("task:add", handler2);

        store.addTask(sampleTasks[0]!);

        expect(handler1).toHaveBeenCalledOnce();
        expect(handler2).toHaveBeenCalledOnce();
      });
    });

    describe("clearEventListeners", () => {
      it("should remove all event listeners", () => {
        const handler = vi.fn();
        store.on("task:add", handler);
        store.on("task:update", handler);

        store.clearEventListeners();
        store.addTask(sampleTasks[0]!);
        store.updateTask("1", { name: "Modified" });

        expect(handler).not.toHaveBeenCalled();
      });
    });

    describe("error handling in event handlers", () => {
      it("should catch errors in event handlers and continue", () => {
        const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
        const handler1 = vi.fn(() => {
          throw new Error("Handler error");
        });
        const handler2 = vi.fn();

        store.on("task:add", handler1);
        store.on("task:add", handler2);

        store.addTask(sampleTasks[0]!);

        expect(handler1).toHaveBeenCalled();
        expect(handler2).toHaveBeenCalled();
        expect(errorSpy).toHaveBeenCalled();

        errorSpy.mockRestore();
      });
    });
  });

  // ===========================================================================
  // Constructor
  // ===========================================================================

  describe("Constructor", () => {
    it("should accept initial tasks", () => {
      const store = new TaskStore(sampleTasks);

      expect(store.taskCount).toBe(3);
    });

    it("should accept initial groups", () => {
      const store = new TaskStore(undefined, sampleGroups);

      expect(store.groupCount).toBe(2);
    });

    it("should accept both tasks and groups", () => {
      const store = new TaskStore(sampleTasks, sampleGroups);

      expect(store.taskCount).toBe(3);
      expect(store.groupCount).toBe(2);
    });
  });
});
