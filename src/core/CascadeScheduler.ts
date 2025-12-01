/**
 * CascadeScheduler - Handles cascading updates for task dependencies
 *
 * When a task is moved or resized, this scheduler calculates the
 * necessary updates to all dependent (downstream) tasks.
 */
import type { GanttTask, DateAdapter } from "../types";
import type { TaskStore } from "./TaskStore";
import type { DependencyGraph } from "./DependencyGraph";

/**
 * Result of a cascade calculation
 */
export interface CascadeResult {
  /** Tasks that need to be updated */
  updates: Array<{ id: string; updates: Partial<GanttTask> }>;
  /** IDs of tasks that were affected */
  affectedIds: string[];
}

/**
 * CascadeScheduler handles propagation of task changes through dependencies
 *
 * @example
 * ```typescript
 * const scheduler = new CascadeScheduler(taskStore, dependencyGraph, adapter);
 *
 * // Move a task and get cascade updates
 * const result = scheduler.moveWithCascade('task-1', 5, snapshot);
 *
 * // Apply updates
 * taskStore.batchUpdateTasks(result.updates);
 * ```
 */
export class CascadeScheduler<T = Date> {
  private taskStore: TaskStore;
  private dependencyGraph: DependencyGraph;
  private adapter: DateAdapter<T>;

  constructor(
    taskStore: TaskStore,
    dependencyGraph: DependencyGraph,
    adapter: DateAdapter<T>
  ) {
    this.taskStore = taskStore;
    this.dependencyGraph = dependencyGraph;
    this.adapter = adapter;
  }

  /**
   * Calculate cascade updates when moving a task
   *
   * This implements "gap-preserving" cascade:
   * - All downstream tasks move by the same delta
   * - Original gaps between tasks are preserved
   *
   * @param taskId - ID of the task being moved
   * @param deltaDays - Number of days to move (positive = forward, negative = backward)
   * @param snapshot - Snapshot of tasks at drag start
   * @returns Cascade result with updates
   */
  moveWithCascade(
    taskId: string,
    deltaDays: number,
    snapshot: GanttTask[]
  ): CascadeResult {
    if (deltaDays === 0) {
      return { updates: [], affectedIds: [] };
    }

    // Get all downstream tasks (including the moved task)
    const downstream = this.dependencyGraph.getDownstream(taskId);
    const affectedIds = [taskId, ...downstream];

    // Calculate updates based on snapshot
    const updates: Array<{ id: string; updates: Partial<GanttTask> }> = [];

    for (const id of affectedIds) {
      const originalTask = snapshot.find((t) => t.id === id);
      if (!originalTask) continue;

      const newStart = this.addDays(originalTask.start, deltaDays);
      const newEnd = this.addDays(originalTask.end, deltaDays);

      updates.push({
        id,
        updates: {
          start: newStart,
          end: newEnd,
        },
      });
    }

    return { updates, affectedIds };
  }

  /**
   * Calculate cascade updates when resizing a task (changing end date)
   *
   * This implements "push" cascade:
   * - If the new end date overlaps with a dependent task's start,
   *   push the dependent task forward
   * - Recursively push downstream tasks
   *
   * @param taskId - ID of the task being resized
   * @param newEnd - New end date string (ISO format)
   * @returns Cascade result with updates
   */
  resizeWithPush(taskId: string, newEnd: string): CascadeResult {
    const task = this.taskStore.getById(taskId);
    if (!task) {
      return { updates: [], affectedIds: [] };
    }

    const updates: Array<{ id: string; updates: Partial<GanttTask> }> = [];
    const affectedIds: string[] = [taskId];

    // Update the resized task first
    updates.push({
      id: taskId,
      updates: { end: newEnd },
    });

    // Check if we need to push dependent tasks
    const oldEnd = new Date(task.end);
    const newEndDate = new Date(newEnd);

    // Only push if end date moved forward
    if (newEndDate > oldEnd) {
      this.pushDependents(taskId, newEnd, updates, affectedIds);
    }

    return { updates, affectedIds };
  }

  /**
   * Calculate cascade updates when resizing a task's start date
   *
   * @param taskId - ID of the task being resized
   * @param newStart - New start date string (ISO format)
   * @returns Cascade result with updates
   */
  resizeStartWithPush(taskId: string, newStart: string): CascadeResult {
    const task = this.taskStore.getById(taskId);
    if (!task) {
      return { updates: [], affectedIds: [] };
    }

    const updates: Array<{ id: string; updates: Partial<GanttTask> }> = [];

    // Update the resized task
    updates.push({
      id: taskId,
      updates: { start: newStart },
    });

    return { updates, affectedIds: [taskId] };
  }

  /**
   * Recursively push dependent tasks forward
   */
  private pushDependents(
    taskId: string,
    taskEndStr: string,
    updates: Array<{ id: string; updates: Partial<GanttTask> }>,
    affectedIds: string[]
  ): void {
    const taskEnd = new Date(taskEndStr);
    const directDependents = this.dependencyGraph.getDirectSuccessors(taskId);

    for (const depId of directDependents) {
      // Skip if already processed
      if (affectedIds.includes(depId)) continue;

      const depTask = this.taskStore.getById(depId);
      if (!depTask) continue;

      const depStart = new Date(depTask.start);

      // If predecessor ends on or after dependent's start, push the dependent
      if (taskEnd >= depStart) {
        // New start is day after predecessor ends
        const newDepStart = this.addDays(taskEndStr, 1);
        const duration = this.getDaysDiff(depTask.start, depTask.end);
        const newDepEnd = this.addDays(newDepStart, duration);

        updates.push({
          id: depId,
          updates: {
            start: newDepStart,
            end: newDepEnd,
          },
        });

        affectedIds.push(depId);

        // Recursively push this task's dependents
        this.pushDependents(depId, newDepEnd, updates, affectedIds);
      }
    }
  }

  /**
   * Validate that moving a task wouldn't violate dependency constraints
   *
   * @param taskId - Task ID to validate
   * @param newStart - Proposed new start date
   * @returns true if move is valid
   */
  validateMove(taskId: string, newStart: string): boolean {
    const task = this.taskStore.getById(taskId);
    if (!task) return false;

    const newStartDate = new Date(newStart);

    // Check that new start is not before any predecessor ends
    const predecessors = this.dependencyGraph.getDirectPredecessors(taskId);

    for (const predId of predecessors) {
      const predTask = this.taskStore.getById(predId);
      if (!predTask) continue;

      const predEnd = new Date(predTask.end);
      if (newStartDate <= predEnd) {
        // Would violate dependency constraint
        return false;
      }
    }

    return true;
  }

  /**
   * Get the earliest valid start date for a task based on dependencies
   *
   * @param taskId - Task ID
   * @returns Earliest valid start date string, or null if no constraints
   */
  getEarliestStart(taskId: string): string | null {
    const predecessors = this.dependencyGraph.getDirectPredecessors(taskId);

    if (predecessors.length === 0) {
      return null;
    }

    let latestPredEnd: Date | null = null;

    for (const predId of predecessors) {
      const predTask = this.taskStore.getById(predId);
      if (!predTask) continue;

      const predEnd = new Date(predTask.end);
      if (!latestPredEnd || predEnd > latestPredEnd) {
        latestPredEnd = predEnd;
      }
    }

    if (!latestPredEnd) {
      return null;
    }

    // Earliest start is day after latest predecessor ends
    return this.addDays(this.formatDate(latestPredEnd), 1);
  }

  // ==========================================================================
  // Helper Methods
  // ==========================================================================

  /**
   * Add days to a date string and return new date string
   */
  private addDays(dateStr: string, days: number): string {
    const date = this.adapter.create(dateStr);
    const newDate = this.adapter.add(date, days, "day");
    return this.adapter.format(newDate, "yyyy-MM-dd");
  }

  /**
   * Get difference in days between two date strings
   */
  private getDaysDiff(startStr: string, endStr: string): number {
    const start = this.adapter.create(startStr);
    const end = this.adapter.create(endStr);
    return this.adapter.diff(end, start, "day");
  }

  /**
   * Format a Date object to ISO date string
   */
  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
}
