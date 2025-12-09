/**
 * RowManager - Layout calculation for task rows
 *
 * Handles row positioning, grouping, and collapsing.
 * This is a pure calculation class with no DOM dependencies.
 */
import type {
  GanttTask,
  RowItem,
  TaskCoordinates,
  ResolvedGanttConfig,
} from "../types";
import type { TaskStore } from "../core/TaskStore";
import type { TimeAxis } from "../timeline/TimeAxis";

/**
 * RowManager handles vertical layout calculations for the Gantt chart
 *
 * @example
 * ```typescript
 * const manager = new RowManager(taskStore, config);
 *
 * // Build row layout
 * manager.rebuild();
 *
 * // Get all rows for rendering
 * const rows = manager.getRows();
 *
 * // Get coordinates for a specific task
 * const coords = manager.getTaskCoordinates('task-1', timeAxis);
 * ```
 */
export class RowManager {
  private taskStore: TaskStore;
  private config: ResolvedGanttConfig;
  private rows: RowItem[] = [];
  private taskRowMap: Map<string, number> = new Map(); // taskId -> rowIndex
  private totalHeight: number = 0;
  private taskProvider: (() => GanttTask[]) | null = null; // Feature 7: Custom task provider for filtering

  constructor(taskStore: TaskStore, config: ResolvedGanttConfig) {
    this.taskStore = taskStore;
    this.config = config;
    this.rebuild();
  }

  /**
   * Set a custom task provider function (used for filtering)
   * When set, this function is called instead of taskStore.getTasks()
   */
  setTaskProvider(provider: (() => GanttTask[]) | null): void {
    this.taskProvider = provider;
  }

  /**
   * Rebuild the row layout from current task store data
   * Uses taskProvider if set (for filtering), otherwise uses taskStore directly
   */
  rebuild(): void {
    this.rows = [];
    this.taskRowMap.clear();

    const groups = this.taskStore.getGroups();
    // Use custom task provider if set (for filtering support)
    const tasks = this.taskProvider
      ? this.taskProvider()
      : this.taskStore.getTasks();

    let currentY = 0;
    let rowIndex = 0;

    // Group tasks by group ID
    const tasksByGroup = new Map<string, GanttTask[]>();
    const ungroupedTasks: GanttTask[] = [];

    for (const task of tasks) {
      if (task.group) {
        if (!tasksByGroup.has(task.group)) {
          tasksByGroup.set(task.group, []);
        }
        tasksByGroup.get(task.group)!.push(task);
      } else {
        ungroupedTasks.push(task);
      }
    }

    // Process groups in order
    for (const group of groups) {
      // Add group header row
      this.rows.push({
        type: "group",
        group,
        y: currentY,
        height: this.config.theme.groupHeaderHeight,
        depth: 0,
      });
      currentY += this.config.theme.groupHeaderHeight;
      rowIndex++;

      // Add tasks in this group (if not collapsed)
      if (!group.collapsed) {
        const groupTasks = tasksByGroup.get(group.id) || [];
        for (const task of groupTasks) {
          this.rows.push({
            type: "task",
            task,
            y: currentY,
            height: this.config.theme.rowHeight,
            depth: 1,
          });
          this.taskRowMap.set(task.id, rowIndex);
          currentY += this.config.theme.rowHeight;
          rowIndex++;
        }
      }
    }

    // Add ungrouped tasks at the end
    for (const task of ungroupedTasks) {
      this.rows.push({
        type: "task",
        task,
        y: currentY,
        height: this.config.theme.rowHeight,
        depth: 0,
      });
      this.taskRowMap.set(task.id, rowIndex);
      currentY += this.config.theme.rowHeight;
      rowIndex++;
    }

    this.totalHeight = currentY;
  }

  /**
   * Get all rows for rendering
   *
   * @returns Array of row items
   */
  getRows(): RowItem[] {
    return [...this.rows];
  }

  /**
   * Get visible rows (excluding collapsed group children)
   *
   * @returns Array of visible row items
   */
  getVisibleRows(): RowItem[] {
    return this.rows.filter((row) => {
      if (row.type === "group") {
        return true;
      }
      // Task rows are already filtered during rebuild
      return true;
    });
  }

  /**
   * Get row index for a task
   *
   * @param taskId - Task ID
   * @returns Row index or -1 if not found
   */
  getTaskRowIndex(taskId: string): number {
    return this.taskRowMap.get(taskId) ?? -1;
  }

  /**
   * Get Y position for a task
   *
   * @param taskId - Task ID
   * @returns Y position in pixels, or -1 if not found
   */
  getTaskY(taskId: string): number {
    const rowIndex = this.taskRowMap.get(taskId);
    if (rowIndex === undefined) {
      return -1;
    }
    const row = this.rows[rowIndex];
    return row?.y ?? -1;
  }

  /**
   * Calculate complete coordinates for a task
   *
   * @param taskId - Task ID
   * @param timeAxis - TimeAxis instance for X calculations
   * @returns TaskCoordinates or null if task not found
   */
  getTaskCoordinates<T>(
    taskId: string,
    timeAxis: TimeAxis<T>,
  ): TaskCoordinates | null {
    const task = this.taskStore.getById(taskId);
    if (!task) {
      return null;
    }

    const rowIndex = this.taskRowMap.get(taskId);
    if (rowIndex === undefined) {
      return null;
    }

    const row = this.rows[rowIndex];
    if (!row || row.type !== "task") {
      return null;
    }

    const x = timeAxis.dateToPixel(task.start);
    const endX = timeAxis.dateToPixel(task.end);
    const width = Math.max(endX - x, this.config.theme.taskBarHeight); // Minimum width

    // Center task bar vertically within row
    const barHeight = this.config.theme.taskBarHeight;
    const verticalPadding = (row.height - barHeight) / 2;

    return {
      x,
      y: row.y + verticalPadding,
      width,
      height: barHeight,
      rowIndex,
      visible: width > 0,
    };
  }

  /**
   * Get coordinates for all tasks
   *
   * @param timeAxis - TimeAxis instance for X calculations
   * @returns Map of taskId to TaskCoordinates
   */
  getAllTaskCoordinates<T>(
    timeAxis: TimeAxis<T>,
  ): Map<string, TaskCoordinates> {
    const result = new Map<string, TaskCoordinates>();

    for (const [taskId] of this.taskRowMap) {
      const coords = this.getTaskCoordinates(taskId, timeAxis);
      if (coords) {
        result.set(taskId, coords);
      }
    }

    return result;
  }

  /**
   * Find task at a given Y position
   *
   * @param y - Y position in pixels
   * @returns Task at that position or null
   */
  getTaskAtY(y: number): GanttTask | null {
    for (const row of this.rows) {
      if (row.type === "task" && row.task) {
        if (y >= row.y && y < row.y + row.height) {
          return row.task;
        }
      }
    }
    return null;
  }

  /**
   * Find row at a given Y position
   *
   * @param y - Y position in pixels
   * @returns RowItem at that position or null
   */
  getRowAtY(y: number): RowItem | null {
    for (const row of this.rows) {
      if (y >= row.y && y < row.y + row.height) {
        return row;
      }
    }
    return null;
  }

  /**
   * Get total height of all rows
   */
  getTotalHeight(): number {
    return this.totalHeight;
  }

  /**
   * Get number of rows
   */
  getRowCount(): number {
    return this.rows.length;
  }

  /**
   * Get number of task rows (excluding group headers)
   */
  getTaskRowCount(): number {
    return this.rows.filter((r) => r.type === "task").length;
  }

  /**
   * Toggle group collapsed state and rebuild
   *
   * @param groupId - Group ID to toggle
   * @returns New collapsed state
   */
  toggleGroup(groupId: string): boolean | undefined {
    const newState = this.taskStore.toggleGroupCollapsed(groupId);
    if (newState !== undefined) {
      this.rebuild();
    }
    return newState;
  }

  /**
   * Update configuration and rebuild
   *
   * @param config - New configuration
   */
  updateConfig(config: ResolvedGanttConfig): void {
    this.config = config;
    this.rebuild();
  }
}
