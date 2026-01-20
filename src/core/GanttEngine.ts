/**
 * GanttEngine - Main orchestrator for the Gantt chart
 *
 * This is the headless core that handles all business logic.
 * It has no DOM dependencies and can be used with any rendering layer.
 */
import type {
  GanttTask,
  TaskGroup,
  GanttConfig,
  ResolvedGanttConfig,
  DateAdapter,
  ViewPreset,
  TimeRange,
  TaskCoordinates,
  DependencyPath,
  DragState,
  DragMode,
  GanttEventType,
  GanttEventHandler,
  GanttEventPayloads,
  FilterConfig,
} from "../types";
import { TaskStore } from "./TaskStore";
import { DependencyGraph } from "./DependencyGraph";
import { CascadeScheduler } from "./CascadeScheduler";
import { NativeDateAdapter } from "../adapters/NativeDateAdapter";
import { TimeAxis } from "../timeline/TimeAxis";
import { getViewPreset } from "../timeline/ViewPreset";
import { RowManager } from "../layout/RowManager";

/**
 * Default configuration values
 */
const DEFAULT_CONFIG: Partial<ResolvedGanttConfig> = {
  draggable: {
    enabled: true,
    cascade: true,
    snapToGrid: true,
    constrainToView: false,
    minDuration: 1,
  },
  dependencies: {
    enabled: true,
    lineType: "bezier",
    color: "#cbd5e1",
    strokeWidth: 2,
    showArrows: true,
  },
  selectable: true,
  showTodayLine: true,
  showNonWorkingTime: true,
  theme: {
    primaryColor: "#3b82f6",
    rowHeight: 48,
    groupHeaderHeight: 36,
    taskBarHeight: 28,
    fontSize: {
      header: "14px",
      task: "12px",
      sidebar: "13px",
    },
    statusColors: {
      pending: "#94a3b8",
      "in-progress": "#3b82f6",
      completed: "#10b981",
      delayed: "#f43f5e",
    },
  },
  sidebar: {
    width: 320,
    visible: true,
    columns: [
      { id: "name", header: "任务名称", field: "name" },
      { id: "status", header: "状态", field: "status", width: 80 },
    ],
    showAddButton: true,
    addButtonLabel: "+ Add Task",
  },
};

/**
 * GanttEngine - Headless Gantt chart engine
 *
 * @example Basic usage
 * ```typescript
 * const engine = new GanttEngine({
 *   tasks: [...],
 *   viewPreset: 'day',
 * });
 *
 * // Get coordinates for rendering
 * const coords = engine.getTaskCoordinates('task-1');
 *
 * // Handle drag
 * engine.startDrag('task-1', 'move');
 * engine.updateDrag(deltaX);
 * engine.endDrag();
 * ```
 *
 * @example With React
 * ```typescript
 * const engine = useRef(new GanttEngine(config)).current;
 *
 * // Subscribe to updates
 * useEffect(() => {
 *   return engine.on('task:update', () => forceUpdate());
 * }, []);
 * ```
 */
export class GanttEngine<T = Date> {
  // Public modules (for advanced usage)
  public readonly taskStore: TaskStore;
  public readonly dependencyGraph: DependencyGraph;
  public readonly timeAxis: TimeAxis<T>;
  public readonly rowManager: RowManager;

  // Private state
  private adapter: DateAdapter<T>;
  private config: ResolvedGanttConfig;
  private cascadeScheduler: CascadeScheduler<T>;
  private dragState: DragState<T> | null = null;
  private selectedTaskId: string | null = null;
  private currentFilter: FilterConfig | undefined; // Feature 7: Active filter
  private eventListeners: Map<
    GanttEventType,
    Set<GanttEventHandler<GanttEventType>>
  > = new Map();

  // Drag optimization: cache last computed values to avoid redundant updates
  private lastDragDeltaMs: number | null = null;
  private lastDragDeltaDays: number | null = null;

  /**
   * Create a new GanttEngine
   *
   * @param config - Gantt configuration
   */
  constructor(config: GanttConfig = {}) {
    // 1. Initialize date adapter
    this.adapter = (config.dateAdapter ||
      new NativeDateAdapter()) as unknown as DateAdapter<T>;

    // 2. Merge configuration with defaults
    this.config = this.mergeConfig(config);

    // 3. Initialize task store
    this.taskStore = new TaskStore(this.config.tasks, this.config.groups);

    // 4. Initialize dependency graph
    this.dependencyGraph = new DependencyGraph();
    this.dependencyGraph.buildFromTasks(this.taskStore.getTasks());

    // 5. Calculate time range
    const timeRange = this.calculateTimeRange();

    // 6. Initialize time axis (with dayFilter for non-continuous timeline support)
    this.timeAxis = new TimeAxis<T>(
      this.adapter,
      timeRange,
      this.config.viewPreset,
      this.config.dayFilter,
    );

    // 7. Initialize filter from config (must be before rowManager)
    this.currentFilter = config.filter;

    // 8. Initialize row manager with filtered task provider
    this.rowManager = new RowManager(this.taskStore, this.config);
    this.rowManager.setTaskProvider(() => this.getTasks());

    // 9. Initialize cascade scheduler
    this.cascadeScheduler = new CascadeScheduler<T>(
      this.taskStore,
      this.dependencyGraph,
      this.adapter,
    );

    // 10. Subscribe to task store events
    this.setupStoreListeners();
  }

  // ==========================================================================
  // Task Operations
  // ==========================================================================

  /**
   * Add a new task
   */
  addTask(task: GanttTask): void {
    this.taskStore.addTask(task);
    this.dependencyGraph.buildFromTasks(this.taskStore.getTasks());
    this.rowManager.rebuild();
    this.updateTimeRangeIfNeeded();
  }

  /**
   * Remove a task
   *
   * Also recalculates time range to ensure the timeline shrinks appropriately
   * when the widest/earliest task is removed.
   */
  removeTask(id: string): void {
    this.taskStore.removeTask(id);
    this.dependencyGraph.buildFromTasks(this.taskStore.getTasks());
    this.rowManager.rebuild();
    // Recalculate time range to shrink timeline if the removed task was at the edges
    this.updateTimeRangeIfNeeded();
  }

  /**
   * Update a task
   */
  updateTask(id: string, updates: Partial<GanttTask>): void {
    this.taskStore.updateTask(id, updates);

    // Rebuild dependency graph if dependencies changed
    if (updates.dependencies) {
      this.dependencyGraph.buildFromTasks(this.taskStore.getTasks());
    }

    // Check if we need to rebuild rows
    let needsRebuild = false;

    // Dynamic grouping: check if updated field affects grouping
    const grouping = this.config.grouping;
    if (grouping && typeof grouping.field === "string") {
      // Get the root property of the grouping field path
      const fieldRoot = grouping.field.split(".")[0] as keyof GanttTask;
      if (fieldRoot in updates) {
        needsRebuild = true;
      }
    }

    // Static grouping: check if group property changed
    if (updates.group !== undefined) {
      needsRebuild = true;
    }

    if (needsRebuild) {
      this.rowManager.rebuild();
    }

    this.updateTimeRangeIfNeeded();
  }

  /**
   * Get all tasks (applies current filter if set)
   */
  getTasks(): GanttTask[] {
    const allTasks = this.taskStore.getTasks();
    return this.applyFilter(allTasks);
  }

  /**
   * Get all tasks without filtering (raw data)
   */
  getAllTasks(): GanttTask[] {
    return this.taskStore.getTasks();
  }

  /**
   * Get a task by ID
   */
  getTaskById(id: string): GanttTask | undefined {
    return this.taskStore.getById(id);
  }

  /**
   * Set all tasks (replaces existing)
   */
  setTasks(tasks: GanttTask[]): void {
    this.taskStore.setTasks(tasks);
    this.dependencyGraph.buildFromTasks(tasks);
    this.rowManager.rebuild();
    this.updateTimeRangeIfNeeded();
  }

  // ==========================================================================
  // Coordinate Calculations
  // ==========================================================================

  /**
   * Get coordinates for a specific task
   */
  getTaskCoordinates(taskId: string): TaskCoordinates | null {
    return this.rowManager.getTaskCoordinates(taskId, this.timeAxis);
  }

  /**
   * Get coordinates for all tasks
   */
  getAllTaskCoordinates(): Map<string, TaskCoordinates> {
    return this.rowManager.getAllTaskCoordinates(this.timeAxis);
  }

  /**
   * Get dependency line paths
   */
  getDependencyPaths(): DependencyPath[] {
    if (!this.config.dependencies.enabled) {
      return [];
    }

    const paths: DependencyPath[] = [];
    const edges = this.dependencyGraph.getAllEdges();
    const coords = this.getAllTaskCoordinates();

    for (const [fromId, toId] of edges) {
      const fromCoords = coords.get(fromId);
      const toCoords = coords.get(toId);

      if (!fromCoords || !toCoords) continue;

      const path = this.calculateDependencyPath(fromCoords, toCoords);
      paths.push({
        fromId,
        toId,
        path,
        highlighted: false,
      });
    }

    return paths;
  }

  /**
   * Calculate SVG path for a dependency line
   */
  private calculateDependencyPath(
    from: TaskCoordinates,
    to: TaskCoordinates,
  ): string {
    const lineType = this.config.dependencies.lineType;

    // Start point: right edge of source task, vertically centered
    const x1 = from.x + from.width;
    const y1 = from.y + from.height / 2;

    // End point: left edge of target task, vertically centered
    const x2 = to.x;
    const y2 = to.y + to.height / 2;

    if (lineType === "straight") {
      return `M ${x1} ${y1} L ${x2} ${y2}`;
    }

    if (lineType === "orthogonal") {
      const midX = (x1 + x2) / 2;
      return `M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`;
    }

    // Default: bezier curve
    const cp1x = x1 + Math.min(30, (x2 - x1) / 3);
    const cp2x = x2 - Math.min(30, (x2 - x1) / 3);
    return `M ${x1} ${y1} C ${cp1x} ${y1}, ${cp2x} ${y2}, ${x2} ${y2}`;
  }

  // ==========================================================================
  // Drag Operations
  // ==========================================================================

  /**
   * Start dragging a task
   */
  startDrag(
    taskId: string,
    mode: DragMode,
    startX: number,
    startY: number,
  ): void {
    const task = this.taskStore.getById(taskId);
    if (!task || !this.config.draggable.enabled) return;

    this.dragState = {
      taskId,
      mode,
      startX,
      startY,
      initialTask: { ...task },
      snapshot: this.taskStore.createSnapshot(),
    };

    // Reset drag cache
    this.lastDragDeltaMs = null;
    this.lastDragDeltaDays = null;

    this.emit("drag:start", { task, mode });
  }

  /**
   * Update drag position
   *
   * Converts pixel delta to time delta using the current preset's tickInterval,
   * ensuring correct behavior across all view types (hour/day/week/month).
   *
   * Implements smart snapping based on view scale to provide:
   * - Smooth dragging experience at all zoom levels
   * - Anti-jitter thresholds for large-scale views (year/quarter)
   * - Fine-grained control for small-scale views (hour/day)
   */
  updateDrag(deltaX: number, _deltaY: number): void {
    if (!this.dragState) return;

    const { taskId, mode, snapshot, initialTask } = this.dragState;

    // Convert pixel delta to milliseconds using tickInterval (not fixed days)
    const columnWidth = this.timeAxis.getColumnWidth();
    const tickInterval = this.timeAxis.getPreset().tickInterval;
    const rawDeltaMs = Math.round((deltaX / columnWidth) * tickInterval);

    // Smart snapping: define minimum effective movement based on view scale
    // This prevents jitter in large-scale views and provides smooth control
    const presetType = this.timeAxis.getPreset().type;
    let snapThresholdMs: number;

    switch (presetType) {
      case "hour":
        // Hour view: 15-minute snap for fine control
        snapThresholdMs = 15 * 60 * 1000;
        break;
      case "day":
        // Day view: 1-hour snap
        snapThresholdMs = 60 * 60 * 1000;
        break;
      case "week":
        // Week view: 1-day snap
        snapThresholdMs = 24 * 60 * 60 * 1000;
        break;
      case "month":
        // Month view: 1-day snap
        snapThresholdMs = 24 * 60 * 60 * 1000;
        break;
      case "quarter":
        // Quarter view: 1-week snap (prevents over-sensitivity)
        snapThresholdMs = 7 * 24 * 60 * 60 * 1000;
        break;
      case "year":
        // Year view: 1-week snap (prevents wild jumps)
        snapThresholdMs = 7 * 24 * 60 * 60 * 1000;
        break;
      default:
        snapThresholdMs = 24 * 60 * 60 * 1000; // Default to 1 day
    }

    // Apply snapping
    const snappedDeltaMs =
      Math.round(rawDeltaMs / snapThresholdMs) * snapThresholdMs;

    // Optimization: Skip if snapped value hasn't changed
    if (snappedDeltaMs === this.lastDragDeltaMs) return;
    this.lastDragDeltaMs = snappedDeltaMs;

    if (mode === "move") {
      if (this.config.draggable.cascade) {
        // Cascade move - convert to days for cascade scheduler compatibility
        const deltaDays = Math.round(snappedDeltaMs / (24 * 60 * 60 * 1000));

        // Only trigger expensive cascade calculation when days actually change
        if (deltaDays !== this.lastDragDeltaDays) {
          this.lastDragDeltaDays = deltaDays;
          const result = this.cascadeScheduler.moveWithCascade(
            taskId,
            deltaDays,
            snapshot,
          );
          this.taskStore.batchUpdateTasks(result.updates);
        }
      } else {
        // Simple move using snapped millisecond-based calculation
        const newStart = this.addTime(initialTask.start, snappedDeltaMs);
        const newEnd = this.addTime(initialTask.end, snappedDeltaMs);
        this.taskStore.updateTask(taskId, { start: newStart, end: newEnd });
      }
    } else if (mode === "resize-end") {
      // Resize end date
      const newEnd = this.addTime(initialTask.end, snappedDeltaMs);
      // minDuration is in days, convert to milliseconds
      const minDurationMs =
        (this.config.draggable.minDuration - 1) * 24 * 60 * 60 * 1000;
      const minEnd = this.addTime(initialTask.start, minDurationMs);

      if (new Date(newEnd) >= new Date(minEnd)) {
        if (this.config.draggable.cascade) {
          const result = this.cascadeScheduler.resizeWithPush(taskId, newEnd);
          this.taskStore.batchUpdateTasks(result.updates);
        } else {
          this.taskStore.updateTask(taskId, { end: newEnd });
        }
      }
    } else if (mode === "resize-start") {
      // Resize start date
      const newStart = this.addTime(initialTask.start, snappedDeltaMs);
      // minDuration is in days, convert to milliseconds
      const minDurationMs =
        (this.config.draggable.minDuration - 1) * 24 * 60 * 60 * 1000;
      const maxStart = this.addTime(initialTask.end, -minDurationMs);

      if (new Date(newStart) <= new Date(maxStart)) {
        this.taskStore.updateTask(taskId, { start: newStart });
      }
    }

    const task = this.taskStore.getById(taskId);
    if (task) {
      this.emit("drag:move", { task, deltaX, deltaY: _deltaY });
    }
  }

  /**
   * End drag operation
   */
  endDrag(): void {
    if (!this.dragState) return;

    const { taskId } = this.dragState;
    const task = this.taskStore.getById(taskId);

    if (task) {
      const newStart = new Date(task.start);
      const newEnd = new Date(task.end);

      // Call appropriate callback
      if (this.dragState.mode === "move") {
        this.config.onTaskDrop?.(task, newStart, newEnd);
      } else {
        this.config.onTaskResize?.(task, newStart, newEnd);
      }

      this.emit("drag:end", { task, newStart, newEnd });
    }

    // Update dependency graph and time range
    this.dependencyGraph.buildFromTasks(this.taskStore.getTasks());
    this.updateTimeRangeIfNeeded();

    this.dragState = null;
  }

  /**
   * Cancel drag operation
   */
  cancelDrag(): void {
    if (!this.dragState) return;

    // Restore from snapshot
    this.taskStore.restoreSnapshot(this.dragState.snapshot);

    const task = this.taskStore.getById(this.dragState.taskId);
    if (task) {
      this.emit("drag:cancel", { task });
    }

    this.dragState = null;
  }

  /**
   * Check if currently dragging
   */
  isDragging(): boolean {
    return this.dragState !== null;
  }

  /**
   * Get current drag state
   */
  getDragState(): DragState<T> | null {
    return this.dragState;
  }

  // ==========================================================================
  // Selection
  // ==========================================================================

  /**
   * Select a task
   */
  selectTask(taskId: string | null): void {
    this.selectedTaskId = taskId;
    const task = taskId ? this.taskStore.getById(taskId) : null;
    this.emit("task:select", { task: task || null });
  }

  /**
   * Get selected task ID
   */
  getSelectedTaskId(): string | null {
    return this.selectedTaskId;
  }

  /**
   * Check if a task is selected
   */
  isTaskSelected(taskId: string): boolean {
    return this.selectedTaskId === taskId;
  }

  // ==========================================================================
  // View Control
  // ==========================================================================

  /**
   * Set view preset
   */
  setViewPreset(preset: string): void {
    const viewPreset = getViewPreset(preset as "day" | "week" | "month");
    this.config.viewPreset = viewPreset;
    this.timeAxis.setPreset(viewPreset);
    this.config.onViewChange?.(viewPreset);
    this.emit("view:change", { preset: viewPreset });
  }

  /**
   * Get current view preset
   */
  getViewPreset(): ViewPreset {
    return this.timeAxis.getPreset();
  }

  /**
   * Scroll to today
   */
  scrollToToday(): number {
    const todayX = this.timeAxis.getTodayPosition();
    return todayX ?? 0;
  }

  /**
   * Scroll to a specific date
   */
  scrollToDate(date: Date | string): number {
    return this.timeAxis.dateToPixel(date);
  }

  /**
   * Get today line position
   */
  getTodayPosition(): number | null {
    return this.config.showTodayLine ? this.timeAxis.getTodayPosition() : null;
  }

  // ==========================================================================
  // Group Operations
  // ==========================================================================

  /**
   * Toggle group collapsed state
   */
  toggleGroup(groupId: string): void {
    const newState = this.rowManager.toggleGroup(groupId);
    const group = this.taskStore.getGroupById(groupId);

    if (group && newState !== undefined) {
      this.config.onGroupToggle?.(group, newState);
      this.emit("group:toggle", { group, collapsed: newState });
    }
  }

  /**
   * Get all groups
   */
  getGroups(): TaskGroup[] {
    return this.taskStore.getGroups();
  }

  // ==========================================================================
  // Feature 7: Filter Operations
  // ==========================================================================

  /**
   * Set filter configuration
   *
   * @param filter - Filter configuration or undefined to clear
   */
  setFilter(filter: FilterConfig | undefined): void {
    this.currentFilter = filter;
    this.config.filter = filter;

    // Rebuild row manager with filtered tasks
    this.rowManager.rebuild();

    this.emit("view:change", { preset: this.config.viewPreset });
  }

  /**
   * Get current filter configuration
   */
  getFilter(): FilterConfig | undefined {
    return this.currentFilter;
  }

  /**
   * Clear all filters
   */
  clearFilter(): void {
    this.setFilter(undefined);
  }

  /**
   * Apply filter to tasks
   */
  private applyFilter(tasks: GanttTask[]): GanttTask[] {
    if (!this.currentFilter) {
      return tasks;
    }

    const { groups, status, resources, predicate } = this.currentFilter;

    return tasks.filter((task) => {
      // Filter by group
      if (groups && groups.length > 0) {
        if (!task.group || !groups.includes(task.group)) {
          return false;
        }
      }

      // Filter by status
      if (status && status.length > 0) {
        if (!task.status || !status.includes(task.status)) {
          return false;
        }
      }

      // Filter by resource (check metadata.resource or metadata.assignee)
      if (resources && resources.length > 0) {
        const taskResource =
          (task.metadata?.resource as string) ||
          (task.metadata?.assignee as string);
        if (!taskResource || !resources.includes(taskResource)) {
          return false;
        }
      }

      // Apply custom predicate
      if (predicate && !predicate(task)) {
        return false;
      }

      return true;
    });
  }

  // ==========================================================================
  // Layout Information
  // ==========================================================================

  /**
   * Get total timeline width
   */
  getTotalWidth(): number {
    return this.timeAxis.getTotalWidth();
  }

  /**
   * Get total content height
   */
  getTotalHeight(): number {
    return this.rowManager.getTotalHeight();
  }

  /**
   * Get header cells for rendering
   */
  getHeaderCells() {
    return {
      primary: this.timeAxis.getPrimaryHeaderCells(),
      secondary: this.timeAxis.getSecondaryHeaderCells(),
    };
  }

  /**
   * Get rows for rendering
   */
  getRows() {
    return this.rowManager.getRows();
  }

  /**
   * Get configuration
   */
  getConfig(): ResolvedGanttConfig {
    return this.config;
  }

  // ==========================================================================
  // Event System
  // ==========================================================================

  /**
   * Subscribe to an event
   */
  on<K extends GanttEventType>(
    event: K,
    handler: GanttEventHandler<K>,
  ): () => void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    this.eventListeners
      .get(event)!
      .add(handler as GanttEventHandler<GanttEventType>);

    return () => this.off(event, handler);
  }

  /**
   * Unsubscribe from an event
   */
  off<K extends GanttEventType>(event: K, handler: GanttEventHandler<K>): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.delete(handler as GanttEventHandler<GanttEventType>);
    }
  }

  /**
   * Emit an event
   */
  emit<K extends GanttEventType>(
    event: K,
    payload: GanttEventPayloads[K],
  ): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      for (const handler of listeners) {
        try {
          (handler as GanttEventHandler<K>)(payload);
        } catch (error) {
          console.error(`Error in event handler for '${event}':`, error);
        }
      }
    }
  }

  // ==========================================================================
  // Lifecycle
  // ==========================================================================

  /**
   * Destroy the engine and cleanup
   */
  destroy(): void {
    this.taskStore.clearEventListeners();
    this.eventListeners.clear();
    this.dragState = null;
  }

  // ==========================================================================
  // Private Methods
  // ==========================================================================

  private setupStoreListeners(): void {
    // Forward task store events
    this.taskStore.on("task:add", (payload) => {
      this.emit("task:add", payload);
    });

    this.taskStore.on("task:update", (payload) => {
      this.emit("task:update", payload);
    });

    this.taskStore.on("task:remove", (payload) => {
      this.emit("task:remove", payload);
    });
  }

  private mergeConfig(config: GanttConfig): ResolvedGanttConfig {
    const viewPreset = config.viewPreset
      ? typeof config.viewPreset === "string"
        ? getViewPreset(config.viewPreset as "day" | "week" | "month")
        : config.viewPreset
      : getViewPreset("day");

    // Calculate time range
    const timeRange = this.calculateTimeRangeFromConfig(config);

    const draggable =
      typeof config.draggable === "boolean"
        ? { ...DEFAULT_CONFIG.draggable!, enabled: config.draggable }
        : { ...DEFAULT_CONFIG.draggable!, ...config.draggable };

    const dependencies =
      typeof config.dependencies === "boolean"
        ? { ...DEFAULT_CONFIG.dependencies!, enabled: config.dependencies }
        : { ...DEFAULT_CONFIG.dependencies!, ...config.dependencies };

    const sidebar =
      typeof config.sidebar === "boolean"
        ? { ...DEFAULT_CONFIG.sidebar!, visible: config.sidebar }
        : { ...DEFAULT_CONFIG.sidebar!, ...config.sidebar };

    return {
      tasks: config.tasks || [],
      groups: config.groups || [],
      grouping: config.grouping,
      viewPreset,
      dateRange: timeRange,
      draggable,
      dependencies,
      selectable: config.selectable ?? DEFAULT_CONFIG.selectable!,
      showTodayLine: config.showTodayLine ?? DEFAULT_CONFIG.showTodayLine!,
      showNonWorkingTime:
        config.showNonWorkingTime ?? DEFAULT_CONFIG.showNonWorkingTime!,
      filter: config.filter,
      customRenderers: config.customRenderers,
      dayFilter: config.dayFilter,
      theme: {
        ...DEFAULT_CONFIG.theme!,
        ...config.theme,
        fontSize: {
          ...DEFAULT_CONFIG.theme!.fontSize,
          ...config.theme?.fontSize,
        },
        statusColors: {
          ...DEFAULT_CONFIG.theme!.statusColors,
          ...config.theme?.statusColors,
        },
      },
      sidebar,

      // Callbacks
      onTaskClick: config.onTaskClick,
      onTaskDoubleClick: config.onTaskDoubleClick,
      onTaskContextMenu: config.onTaskContextMenu,
      onTaskDrop: config.onTaskDrop,
      onTaskResize: config.onTaskResize,
      onViewChange: config.onViewChange,
      onScroll: config.onScroll,
      onGroupToggle: config.onGroupToggle,
      onDependencyCreate: config.onDependencyCreate,
      onTaskAdd: config.onTaskAdd,

      // Render hooks
      onRenderTask: config.onRenderTask,
      onRenderGroup: config.onRenderGroup,
      onRenderDependency: config.onRenderDependency,
    };
  }

  private calculateTimeRangeFromConfig(config: GanttConfig): TimeRange {
    // Use explicit date range if provided
    if (config.dateRange) {
      const start = new Date(config.dateRange.start);
      const end = new Date(config.dateRange.end);
      return {
        start,
        end,
        duration: end.getTime() - start.getTime(),
      };
    }

    // Calculate from tasks
    const tasks = config.tasks || [];
    if (tasks.length === 0) {
      const now = new Date();
      const start = new Date(now);
      start.setDate(start.getDate() - 7);
      const end = new Date(now);
      end.setDate(end.getDate() + 30);
      return {
        start,
        end,
        duration: end.getTime() - start.getTime(),
      };
    }

    let minDate = new Date(tasks[0]!.start);
    let maxDate = new Date(tasks[0]!.end);

    for (const task of tasks) {
      const start = new Date(task.start);
      const end = new Date(task.end);
      if (start < minDate) minDate = start;
      if (end > maxDate) maxDate = end;
    }

    // Add padding
    minDate.setDate(minDate.getDate() - 7);
    maxDate.setDate(maxDate.getDate() + 14);

    return {
      start: minDate,
      end: maxDate,
      duration: maxDate.getTime() - minDate.getTime(),
    };
  }

  private calculateTimeRange(): TimeRange {
    return this.calculateTimeRangeFromConfig({
      tasks: this.taskStore?.getTasks() || this.config?.tasks,
      dateRange: this.config?.dateRange
        ? {
            start: this.config.dateRange.start,
            end: this.config.dateRange.end,
          }
        : undefined,
    });
  }

  private updateTimeRangeIfNeeded(): void {
    const newRange = this.calculateTimeRange();
    const currentRange = this.timeAxis.getTimeRange();

    // Check if range needs updating
    if (
      newRange.start.getTime() !== currentRange.start.getTime() ||
      newRange.end.getTime() !== currentRange.end.getTime()
    ) {
      this.timeAxis.setTimeRange(newRange);
      this.config.dateRange = newRange;
    }
  }

  /**
   * Add time (in milliseconds) to a date string using the configured DateAdapter.
   *
   * Uses the adapter for date operations to ensure consistency and pluggability.
   * Detects whether the input has a time component and formats output accordingly.
   *
   * @param dateStr - Date string in ISO format (yyyy-MM-dd or yyyy-MM-dd HH:mm)
   * @param ms - Milliseconds to add (can be negative)
   * @returns Date string in the same format as input
   */
  private addTime(dateStr: string, ms: number): string {
    // Use adapter to create the date
    const date = this.adapter.create(dateStr);

    // Get the underlying timestamp and add milliseconds
    // We need to work with timestamps for sub-minute precision
    const year = this.adapter.year(date);
    const month = this.adapter.month(date);
    const day = this.adapter.date(date);
    const hour = this.adapter.hour(date);
    const minute = this.adapter.minute(date);

    const dateObj = new Date(year, month, day, hour, minute);
    const newTime = dateObj.getTime() + ms;
    const newDate = this.adapter.create(new Date(newTime));

    // Check if original date had time component
    const hasTimeComponent = dateStr.includes("T") || dateStr.includes(" ");

    // Use adapter.format() for consistent output
    if (hasTimeComponent) {
      return this.adapter.format(newDate, "yyyy-MM-dd HH:mm");
    }

    return this.adapter.format(newDate, "yyyy-MM-dd");
  }
}
