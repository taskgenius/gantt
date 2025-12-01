/**
 * TaskStore - Centralized task data management
 *
 * Handles CRUD operations for tasks and groups with event emission
 * for reactive updates in renderers.
 */
import type {
  GanttTask,
  TaskGroup,
  GanttEventType,
  GanttEventHandler,
  GanttEventPayloads,
} from "../types";

/**
 * Event emitter mixin type
 */
type EventMap = {
  [K in GanttEventType]?: Set<GanttEventHandler<K>>;
};

/**
 * Manages task and group data with CRUD operations
 *
 * @example
 * ```typescript
 * const store = new TaskStore();
 *
 * // Add tasks
 * store.addTask({ id: '1', name: 'Task 1', start: '2024-01-01', end: '2024-01-05' });
 *
 * // Listen for changes
 * store.on('task:update', ({ task, changes }) => {
 *   console.log('Task updated:', task.name, changes);
 * });
 *
 * // Update task
 * store.updateTask('1', { progress: 50 });
 * ```
 */
export class TaskStore {
  private tasks: Map<string, GanttTask> = new Map();
  private groups: Map<string, TaskGroup> = new Map();
  private taskOrder: string[] = [];
  private groupOrder: string[] = [];
  private eventListeners: EventMap = {};

  /**
   * Create a new TaskStore
   *
   * @param initialTasks - Initial tasks to load
   * @param initialGroups - Initial groups to load
   */
  constructor(initialTasks?: GanttTask[], initialGroups?: TaskGroup[]) {
    if (initialGroups) {
      this.setGroups(initialGroups);
    }
    if (initialTasks) {
      this.setTasks(initialTasks);
    }
  }

  // ==========================================================================
  // Task CRUD Operations
  // ==========================================================================

  /**
   * Add a new task
   *
   * @param task - Task to add
   */
  addTask(task: GanttTask): void {
    if (this.tasks.has(task.id)) {
      console.warn(
        `Task with id '${task.id}' already exists. Use updateTask instead.`,
      );
      return;
    }

    this.tasks.set(task.id, { ...task });
    this.taskOrder.push(task.id);

    this.emit("task:add", { task: this.tasks.get(task.id)! });
  }

  /**
   * Remove a task by ID
   *
   * @param id - Task ID to remove
   * @returns true if task was found and removed
   */
  removeTask(id: string): boolean {
    if (!this.tasks.has(id)) {
      return false;
    }

    this.tasks.delete(id);
    const index = this.taskOrder.indexOf(id);
    if (index > -1) {
      this.taskOrder.splice(index, 1);
    }

    this.emit("task:remove", { taskId: id });
    return true;
  }

  /**
   * Update an existing task
   *
   * @param id - Task ID to update
   * @param updates - Partial task data to merge
   * @returns true if task was found and updated
   */
  updateTask(id: string, updates: Partial<GanttTask>): boolean {
    const task = this.tasks.get(id);
    if (!task) {
      return false;
    }

    const updatedTask = { ...task, ...updates, id }; // Ensure ID is not changed
    this.tasks.set(id, updatedTask);

    this.emit("task:update", { task: updatedTask, changes: updates });
    return true;
  }

  /**
   * Batch update multiple tasks
   *
   * @param updates - Array of { id, updates } objects
   */
  batchUpdateTasks(
    updates: Array<{ id: string; updates: Partial<GanttTask> }>,
  ): void {
    for (const { id, updates: taskUpdates } of updates) {
      const task = this.tasks.get(id);
      if (task) {
        const updatedTask = { ...task, ...taskUpdates, id };
        this.tasks.set(id, updatedTask);
      }
    }

    // Emit a single batch update event
    // Note: In a real implementation, you might want a separate 'task:batch-update' event
    for (const { id, updates: taskUpdates } of updates) {
      const task = this.tasks.get(id);
      if (task) {
        this.emit("task:update", { task, changes: taskUpdates });
      }
    }
  }

  /**
   * Get a task by ID
   *
   * @param id - Task ID
   * @returns Task or undefined if not found
   */
  getById(id: string): GanttTask | undefined {
    const task = this.tasks.get(id);
    return task ? { ...task } : undefined;
  }

  /**
   * Get all tasks
   *
   * @returns Array of all tasks (copies)
   */
  getTasks(): GanttTask[] {
    return this.taskOrder.map((id) => ({ ...this.tasks.get(id)! }));
  }

  /**
   * Set all tasks (replaces existing)
   *
   * @param tasks - New tasks array
   */
  setTasks(tasks: GanttTask[]): void {
    this.tasks.clear();
    this.taskOrder = [];

    for (const task of tasks) {
      this.tasks.set(task.id, { ...task });
      this.taskOrder.push(task.id);
    }
  }

  /**
   * Get tasks by group ID
   *
   * @param groupId - Group ID to filter by
   * @returns Array of tasks in the group
   */
  getTasksByGroup(groupId: string): GanttTask[] {
    return this.getTasks().filter((task) => task.group === groupId);
  }

  /**
   * Get tasks without a group
   *
   * @returns Array of ungrouped tasks
   */
  getUngroupedTasks(): GanttTask[] {
    return this.getTasks().filter((task) => !task.group);
  }

  /**
   * Get total task count
   */
  get taskCount(): number {
    return this.tasks.size;
  }

  /**
   * Check if a task exists
   *
   * @param id - Task ID to check
   */
  hasTask(id: string): boolean {
    return this.tasks.has(id);
  }

  /**
   * Clear all tasks
   */
  clearTasks(): void {
    const ids = [...this.taskOrder];
    this.tasks.clear();
    this.taskOrder = [];

    for (const id of ids) {
      this.emit("task:remove", { taskId: id });
    }
  }

  /**
   * Create a snapshot of current task state
   * Used for drag operations to enable undo
   *
   * @returns Deep copy of all tasks
   */
  createSnapshot(): GanttTask[] {
    return this.getTasks();
  }

  /**
   * Restore tasks from a snapshot
   *
   * @param snapshot - Previously created snapshot
   */
  restoreSnapshot(snapshot: GanttTask[]): void {
    this.setTasks(snapshot);
  }

  // ==========================================================================
  // Group CRUD Operations
  // ==========================================================================

  /**
   * Add a new group
   *
   * @param group - Group to add
   */
  addGroup(group: TaskGroup): void {
    if (this.groups.has(group.id)) {
      console.warn(`Group with id '${group.id}' already exists.`);
      return;
    }

    this.groups.set(group.id, { ...group });
    this.groupOrder.push(group.id);
  }

  /**
   * Remove a group by ID
   *
   * @param id - Group ID to remove
   * @returns true if group was found and removed
   */
  removeGroup(id: string): boolean {
    if (!this.groups.has(id)) {
      return false;
    }

    this.groups.delete(id);
    const index = this.groupOrder.indexOf(id);
    if (index > -1) {
      this.groupOrder.splice(index, 1);
    }

    return true;
  }

  /**
   * Update an existing group
   *
   * @param id - Group ID to update
   * @param updates - Partial group data to merge
   * @returns true if group was found and updated
   */
  updateGroup(id: string, updates: Partial<TaskGroup>): boolean {
    const group = this.groups.get(id);
    if (!group) {
      return false;
    }

    this.groups.set(id, { ...group, ...updates, id });
    return true;
  }

  /**
   * Toggle group collapsed state
   *
   * @param id - Group ID
   * @returns New collapsed state, or undefined if group not found
   */
  toggleGroupCollapsed(id: string): boolean | undefined {
    const group = this.groups.get(id);
    if (!group) {
      return undefined;
    }

    const newCollapsed = !group.collapsed;
    this.groups.set(id, { ...group, collapsed: newCollapsed });

    this.emit("group:toggle", {
      group: this.groups.get(id)!,
      collapsed: newCollapsed,
    });
    return newCollapsed;
  }

  /**
   * Get a group by ID
   *
   * @param id - Group ID
   * @returns Group or undefined if not found
   */
  getGroupById(id: string): TaskGroup | undefined {
    const group = this.groups.get(id);
    return group ? { ...group } : undefined;
  }

  /**
   * Get all groups
   *
   * @returns Array of all groups sorted by order
   */
  getGroups(): TaskGroup[] {
    return this.groupOrder
      .map((id) => ({ ...this.groups.get(id)! }))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  /**
   * Set all groups (replaces existing)
   *
   * @param groups - New groups array
   */
  setGroups(groups: TaskGroup[]): void {
    this.groups.clear();
    this.groupOrder = [];

    for (const group of groups) {
      this.groups.set(group.id, { ...group });
      this.groupOrder.push(group.id);
    }
  }

  /**
   * Get total group count
   */
  get groupCount(): number {
    return this.groups.size;
  }

  // ==========================================================================
  // Event System
  // ==========================================================================

  /**
   * Subscribe to an event
   *
   * @param event - Event type to listen for
   * @param handler - Event handler function
   * @returns Unsubscribe function
   */
  on<K extends GanttEventType>(
    event: K,
    handler: GanttEventHandler<K>,
  ): () => void {
    if (!this.eventListeners[event]) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      this.eventListeners[event] = new Set() as any;
    }
    (this.eventListeners[event] as Set<GanttEventHandler<K>>).add(handler);

    // Return unsubscribe function
    return () => this.off(event, handler);
  }

  /**
   * Unsubscribe from an event
   *
   * @param event - Event type
   * @param handler - Handler to remove
   */
  off<K extends GanttEventType>(event: K, handler: GanttEventHandler<K>): void {
    const listeners = this.eventListeners[event] as
      | Set<GanttEventHandler<K>>
      | undefined;
    if (listeners) {
      listeners.delete(handler);
    }
  }

  /**
   * Emit an event
   *
   * @param event - Event type
   * @param payload - Event payload
   */
  emit<K extends GanttEventType>(
    event: K,
    payload: GanttEventPayloads[K],
  ): void {
    const listeners = this.eventListeners[event] as
      | Set<GanttEventHandler<K>>
      | undefined;
    if (listeners) {
      for (const handler of listeners) {
        try {
          handler(payload);
        } catch (error) {
          console.error(`Error in event handler for '${event}':`, error);
        }
      }
    }
  }

  /**
   * Remove all event listeners
   */
  clearEventListeners(): void {
    this.eventListeners = {};
  }
}
