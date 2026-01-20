/**
 * Core type definitions for @taskgenius/gantt
 */

// =============================================================================
// Date Adapter Types
// =============================================================================

/**
 * Time unit for date operations
 */
export type TimeUnit = "year" | "month" | "week" | "day" | "hour" | "minute";

/**
 * Abstract date adapter interface for pluggable date libraries
 * Allows users to use their preferred date library (Native, Day.js, date-fns, etc.)
 */
export interface DateAdapter<T> {
  // Creation
  /** Get current date/time */
  now(): T;
  /** Create a date from various inputs */
  create(date?: string | Date | T): T;
  /** Parse a date string with optional format */
  parse(dateStr: string, format?: string): T;
  /** Format a date to string */
  format(date: T, format: string): string;

  // Getters
  /** Get year */
  year(date: T): number;
  /** Get month (0-11) */
  month(date: T): number;
  /** Get day of month (1-31) */
  date(date: T): number;
  /** Get day of week (0-6, Sunday = 0) */
  day(date: T): number;
  /** Get hour (0-23) */
  hour(date: T): number;
  /** Get minute (0-59) */
  minute(date: T): number;

  // Calculations
  /** Add time to date */
  add(date: T, amount: number, unit: TimeUnit): T;
  /** Calculate difference between dates */
  diff(date1: T, date2: T, unit: TimeUnit): number;
  /** Get ISO 8601 week number (1-53) */
  isoWeek(date: T): number;
  /** Get ISO 8601 week-numbering year (may differ from calendar year at year boundaries) */
  isoWeekYear(date: T): number;

  // Boundaries
  /** Get start of time unit */
  startOf(date: T, unit: TimeUnit): T;
  /** Get end of time unit */
  endOf(date: T, unit: TimeUnit): T;

  // Comparisons
  /** Check if date1 is before date2 */
  isBefore(date1: T, date2: T): boolean;
  /** Check if date1 is after date2 */
  isAfter(date1: T, date2: T): boolean;
  /** Check if dates are the same */
  isSame(date1: T, date2: T, unit?: TimeUnit): boolean;
  /** Check if date is a weekend */
  isWeekend(date: T): boolean;
}

// =============================================================================
// Task Types
// =============================================================================

/**
 * Task status types
 */
export type TaskStatus = "pending" | "in-progress" | "completed" | "delayed";

/**
 * Represents a Gantt chart task
 */
export interface GanttTask {
  /** Unique identifier for the task */
  id: string;
  /** Display name of the task */
  name: string;
  /** Start date in ISO 8601 format (yyyy-MM-dd or yyyy-MM-dd HH:mm) */
  start: string;
  /** End date in ISO 8601 format (yyyy-MM-dd or yyyy-MM-dd HH:mm) */
  end: string;
  /** Progress percentage (0-100) */
  progress?: number;
  /** Task status */
  status?: TaskStatus;
  /** Group ID this task belongs to */
  group?: string;
  /** IDs of tasks this task depends on (predecessors) */
  dependencies?: string[];
  /** CSS color value for the task bar */
  color?: string;
  /** Whether this task is a milestone (zero duration) */
  milestone?: boolean;
  /** Additional custom data */
  metadata?: Record<string, unknown>;
}

/**
 * Represents a task group (for hierarchical display)
 */
export interface TaskGroup {
  /** Unique identifier for the group */
  id: string;
  /** Display name of the group */
  name: string;
  /** Whether the group is collapsed */
  collapsed?: boolean;
  /** Sort order (lower = first) */
  order?: number;
  /** CSS color for group header */
  color?: string;
}

// =============================================================================
// Dynamic Grouping Types
// =============================================================================

/**
 * Configuration for ungrouped tasks (tasks that don't match any group)
 *
 * Similar to Notion's "No Date" area for tasks without scheduled dates.
 */
export interface UngroupedConfig {
  /**
   * Whether to show ungrouped tasks
   * @default true
   */
  show?: boolean;

  /**
   * ID for the ungrouped group container
   * @default "ungrouped"
   */
  id?: string;

  /**
   * Display label for the ungrouped section header
   * @default "Unscheduled"
   */
  label?: string;

  /**
   * Position of ungrouped tasks relative to other groups
   * @default "end"
   */
  position?: "start" | "end";

  /**
   * Whether the ungrouped section starts collapsed
   * @default false
   */
  collapsed?: boolean;

  /**
   * CSS color for the ungrouped group header
   * @default "#94a3b8" (slate gray)
   */
  color?: string;
}

/**
 * Configuration for dynamic task grouping
 *
 * Allows grouping tasks by any field (including metadata) without requiring
 * predefined TaskGroup objects. Groups are automatically generated based on
 * actual task data.
 *
 * @example
 * ```typescript
 * // Group by status
 * const config: GroupConfig = {
 *   field: 'status',
 *   getGroupProps: (id) => ({
 *     name: id.charAt(0).toUpperCase() + id.slice(1),
 *     color: statusColors[id]
 *   })
 * };
 *
 * // Group by custom metadata field
 * const config: GroupConfig = {
 *   field: 'metadata.assignee',
 *   ungrouped: { label: 'Unassigned', position: 'end' }
 * };
 *
 * // Group by custom function
 * const config: GroupConfig = {
 *   field: (task) => task.start.substring(0, 7), // Group by month
 *   sort: (a, b) => a.id.localeCompare(b.id)
 * };
 * ```
 */
export interface GroupConfig {
  /**
   * Field to group by.
   *
   * - String path: Direct field ("status") or nested path ("metadata.priority")
   * - Function: Custom logic returning group ID or null/undefined for ungrouped
   *
   * @example
   * ```typescript
   * field: 'status'                    // Direct field
   * field: 'metadata.priority'          // Nested path
   * field: (task) => task.start.slice(0, 7)  // Custom: group by month
   * ```
   */
  field: string | ((task: GanttTask) => string | undefined | null);

  /**
   * Custom sort function for ordering groups.
   *
   * If not provided, groups are sorted by:
   * 1. `order` property (ascending)
   * 2. `name` (alphabetical)
   *
   * @example
   * ```typescript
   * sort: (a, b) => priorityOrder[a.id] - priorityOrder[b.id]
   * ```
   */
  sort?: (a: TaskGroup, b: TaskGroup) => number;

  /**
   * Function to derive group properties from group ID and its tasks.
   *
   * Called for each dynamically generated group. Use to set display name,
   * color, or other TaskGroup properties based on the group ID.
   *
   * @param groupId - The determined group ID (from field value)
   * @param tasks - Array of tasks belonging to this group
   * @returns Partial TaskGroup properties to apply
   *
   * @example
   * ```typescript
   * getGroupProps: (groupId, tasks) => ({
   *   name: `${groupId} (${tasks.length} tasks)`,
   *   color: priorityColors[groupId]
   * })
   * ```
   */
  getGroupProps?: (groupId: string, tasks: GanttTask[]) => Partial<TaskGroup>;

  /**
   * Configuration for tasks that don't belong to any group.
   *
   * These are tasks where the grouping field is null, undefined, or empty string.
   * Similar to Notion's "No Date" section.
   */
  ungrouped?: UngroupedConfig;

  /**
   * Whether to merge dynamically generated groups with store groups.
   *
   * When true:
   * - If a store group exists with matching ID, its properties (name, color, order)
   *   are used as base values
   * - `getGroupProps` results override store values
   *
   * When false:
   * - Only dynamically generated properties are used
   * - Store groups are ignored
   *
   * @default true
   */
  mergeStoreGroups?: boolean;
}

// =============================================================================
// Layout Types
// =============================================================================

/**
 * Computed coordinates for rendering a task bar
 */
export interface TaskCoordinates {
  /** X position in pixels (from left edge of timeline) */
  x: number;
  /** Y position in pixels (from top of task area) */
  y: number;
  /** Width in pixels */
  width: number;
  /** Height in pixels */
  height: number;
  /** Row index (0-based) */
  rowIndex: number;
  /** Whether this task is visible in current view */
  visible: boolean;
}

/**
 * SVG path data for dependency lines
 */
export interface DependencyPath {
  /** Source task ID */
  fromId: string;
  /** Target task ID */
  toId: string;
  /** SVG path d attribute string */
  path: string;
  /** Whether this dependency is highlighted */
  highlighted?: boolean;
}

/**
 * Row type
 */
export type RowType = "group" | "task";

/**
 * Represents a row in the Gantt chart (either group header or task)
 */
export interface RowItem {
  /** Row type */
  type: RowType;
  /** Group data (if type is 'group') */
  group?: TaskGroup;
  /** Task data (if type is 'task') */
  task?: GanttTask;
  /** Y offset from top */
  y: number;
  /** Row height */
  height: number;
  /** Depth level for indentation */
  depth: number;
}

// =============================================================================
// Timeline / View Types
// =============================================================================

/**
 * View preset types
 */
export type ViewPresetType =
  | "hour"
  | "day"
  | "week"
  | "month"
  | "quarter"
  | "year";

/**
 * View preset configuration
 */
export interface ViewPreset {
  /** Preset type identifier */
  type: ViewPresetType;
  /** Width of each column in pixels */
  columnWidth: number;
  /** Time span per column in milliseconds */
  tickInterval: number;
  /** Header format configuration */
  headerFormats: {
    /** Primary (top) header format string */
    primary: string;
    /** Secondary (bottom) header format string */
    secondary?: string;
  };
  /** Human-readable label */
  label: string;
}

/**
 * Time range for the visible timeline
 */
export interface TimeRange {
  /** Start date of the range */
  start: Date;
  /** End date of the range */
  end: Date;
  /** Total duration in milliseconds */
  duration: number;
}

/**
 * Header cell for timeline display
 *
 * Note: Field names (start/end) align with TimeAxis implementation.
 * Previously used startDate/endDate which caused type mismatches.
 */
export interface HeaderCell {
  /** Start date of this cell */
  start: Date;
  /** End date of this cell */
  end: Date;
  /** X position in pixels */
  x: number;
  /** Width in pixels */
  width: number;
  /** Display label */
  label: string;
  /** Whether this cell is today (for highlighting) */
  isToday: boolean;
  /** Whether this cell is a weekend (for styling) */
  isWeekend: boolean;
}

/**
 * Task dependency definition
 */
export interface TaskDependency {
  /** Source task ID */
  from: string;
  /** Target task ID */
  to: string;
  /** Dependency type */
  type?: DependencyType;
  /** Lag in days (positive = delay, negative = lead) */
  lag?: number;
}

/**
 * Dependency type (Finish-to-Start is default)
 */
export type DependencyType = "FS" | "FF" | "SS" | "SF";

// =============================================================================
// Time Filter Types
// =============================================================================

/**
 * Context provided to time filter functions
 * Contains information about the date being filtered
 */
export interface TimeFilterContext {
  /** Whether the date is a weekend (Saturday or Sunday) */
  isWeekend: boolean;
  /** Day of week (0-6, where 0 is Sunday) */
  dayOfWeek: number;
  /** ISO week number of year (1-53) */
  weekOfYear?: number;
  /** Month of year (0-11, where 0 is January) */
  monthOfYear?: number;
  /** Full year (e.g., 2024) */
  year?: number;
}

/**
 * Result returned by time filter functions
 * Controls how a time period is rendered or hidden
 */
export interface TimeFilterResult {
  /** If true, this time period is hidden (collapsed width + excluded from duration calculations) */
  hidden?: boolean;
  /** CSS class name(s) to apply to the grid column */
  className?: string;
  /** Inline styles to apply to the grid column */
  style?: Record<string, string>;
  /** Label to display in the time region background (e.g., "Holiday", "Sprint 1") */
  label?: string;
}

/**
 * Time filter function type
 * Used to customize time axis rendering and behavior
 *
 * @param date - The date being filtered
 * @param context - Additional context about the date
 * @returns Filter result or null/undefined for default behavior
 *
 * @example
 * ```typescript
 * // Hide weekends
 * const dayFilter: TimeFilter = (date, ctx) => {
 *   if (ctx.isWeekend) return { hidden: true };
 *   return null;
 * };
 *
 * // Highlight holidays
 * const dayFilter: TimeFilter = (date, ctx) => {
 *   if (isHoliday(date)) {
 *     return { className: 'holiday', label: 'Holiday' };
 *   }
 *   return null;
 * };
 * ```
 */
export type TimeFilter = (
  date: Date,
  context: TimeFilterContext,
) => TimeFilterResult | null | undefined;

// =============================================================================
// Drag & Drop Types
// =============================================================================

/**
 * Drag operation modes
 */
export type DragMode = "move" | "resize-start" | "resize-end";

/**
 * Current drag state
 */
export interface DragState<T> {
  /** ID of the task being dragged */
  taskId: string;
  /** Type of drag operation */
  mode: DragMode;
  /** Starting X coordinate of the drag */
  startX: number;
  /** Starting Y coordinate of the drag */
  startY: number;
  /** Task data at drag start */
  initialTask: GanttTask;
  /** Snapshot of all tasks at drag start (for cascade calculations) */
  snapshot: GanttTask[];
  /** Current tentative start date during drag */
  tentativeStart?: T;
  /** Current tentative end date during drag */
  tentativeEnd?: T;
}

// =============================================================================
// Configuration Types
// =============================================================================

/**
 * Drag and drop configuration
 */
export interface DraggableConfig {
  /** Enable drag and drop */
  enabled: boolean;
  /** Enable cascading updates to dependent tasks */
  cascade?: boolean;
  /** Snap to grid (day boundaries) */
  snapToGrid?: boolean;
  /** Constrain dragging within visible area */
  constrainToView?: boolean;
  /** Minimum task duration in days */
  minDuration?: number;
}

/**
 * Dependency line configuration
 */
export interface DependencyConfig {
  /** Enable dependency lines */
  enabled: boolean;
  /** Line type */
  lineType?: "bezier" | "straight" | "orthogonal";
  /** Line color */
  color?: string;
  /** Line width */
  strokeWidth?: number;
  /** Show arrow heads */
  showArrows?: boolean;
}

/**
 * Theme configuration
 */
export interface ThemeConfig {
  /** Primary accent color */
  primaryColor?: string;
  /** Row height in pixels */
  rowHeight?: number;
  /** Group header height in pixels */
  groupHeaderHeight?: number;
  /** Task bar height in pixels */
  taskBarHeight?: number;
  /** Font sizes */
  fontSize?: {
    /** Header font size */
    header?: string;
    /** Task label font size */
    task?: string;
    /** Sidebar font size */
    sidebar?: string;
  };
  /** Status colors */
  statusColors?: {
    pending?: string;
    "in-progress"?: string;
    completed?: string;
    delayed?: string;
  };
}

/**
 * Sidebar configuration
 */
export interface SidebarConfig {
  /** Sidebar width in pixels */
  width?: number;
  /** Show sidebar */
  visible?: boolean;
  /** Columns to display */
  columns?: SidebarColumn[];
  /** Feature 5: Show add task button in sidebar footer */
  showAddButton?: boolean;
  /** Feature 5: Custom label for add task button */
  addButtonLabel?: string;
}

/**
 * Feature 7: Filter configuration for tasks
 */
export interface FilterConfig {
  /** Filter by group IDs (show only tasks in these groups) */
  groups?: string[];
  /** Filter by task status */
  status?: TaskStatus[];
  /** Filter by resource/assignee (matches metadata.resource or metadata.assignee) */
  resources?: string[];
  /** Custom filter predicate for advanced filtering */
  predicate?: (task: GanttTask) => boolean;
}

/**
 * Sidebar column definition
 */
export interface SidebarColumn {
  /** Column identifier */
  id: string;
  /** Column header text */
  header: string;
  /** Column width in pixels */
  width?: number;
  /** Data field to display (dot notation supported) */
  field?: string;
  /** Custom render function */
  render?: (task: GanttTask) => string | HTMLElement;
}

/**
 * Renderer options
 */
export interface RendererOptions {
  /** Whether to render sidebar */
  renderSidebar?: boolean;
  /** Whether to render dependency lines */
  renderDependencies?: boolean;
  /** Whether to render today line */
  renderTodayLine?: boolean;
  /** Animation duration in ms */
  animationDuration?: number;
}

/**
 * Options for creating a Gantt instance
 */
export interface GanttOptions extends GanttConfig {
  /** Renderer options */
  renderer?: RendererOptions;
}

// =============================================================================
// Render Context Types
// =============================================================================

/**
 * Context provided to task render hooks
 */
export interface TaskRenderContext {
  /** The task being rendered */
  task: GanttTask;
  /** The task bar element (already positioned with left/top/width/height) */
  el: HTMLElement;
  /** Computed coordinates */
  coords: TaskCoordinates;
  /** Whether the task is selected */
  isSelected: boolean;
  /** Whether the task is being dragged */
  isDragging: boolean;
  /** Whether the task is a ghost (preview during drag) */
  isGhost: boolean;
  /** Current view preset type (e.g., 'day', 'week', 'month') */
  viewType: ViewPresetType;
  /**
   * Default render function - call this to render the default content
   * Renders: background color, progress bar, label, resize handles, dependency anchors
   * Note: Position/size styles are already applied to el before this hook is called
   */
  defaultRender: () => void;
}

/**
 * Context provided to group render hooks
 */
export interface GroupRenderContext {
  /** The group being rendered */
  group: TaskGroup;
  /** The group header element */
  el: HTMLElement;
  /** Tasks in this group */
  tasks: GanttTask[];
  /** Whether the group is collapsed */
  isCollapsed: boolean;
  /** Default render function */
  defaultRender: () => void;
}

/**
 * Context provided to dependency render hooks
 */
export interface DependencyRenderContext {
  /** Source task */
  fromTask: GanttTask;
  /** Target task */
  toTask: GanttTask;
  /** SVG path element */
  el: SVGPathElement;
  /** Path data */
  pathData: DependencyPath;
  /** Default render function */
  defaultRender: () => void;
}

/**
 * Context provided to header render hooks
 */
export interface HeaderRenderContext {
  /** Header cell data */
  cell: HeaderCell;
  /** Header element */
  el: HTMLElement;
  /** Whether this is the primary header */
  isPrimary: boolean;
  /** Default render function */
  defaultRender: () => void;
}

/**
 * Context provided to row render hooks
 */
export interface RowRenderContext {
  /** Row item data */
  row: RowItem;
  /** Row element */
  el: HTMLElement;
  /** Default render function */
  defaultRender: () => void;
}

// =============================================================================
// Custom Renderer Types
// =============================================================================

/**
 * Context provided to custom sidebar row renderer
 * Used when completely overriding sidebar row rendering
 */
export interface SidebarRowRenderContext {
  /** The row item being rendered */
  row: RowItem;
  /** The task data (if this is a task row) */
  task?: GanttTask;
  /** The group data (if this is a group row) */
  group?: TaskGroup;
  /** Indentation depth level */
  depth: number;
  /** Whether the group is expanded (only applicable for group rows) */
  isExpanded?: boolean;
}

/**
 * Context provided to custom header cell renderer
 * Used when completely overriding timeline header cell rendering
 */
export interface HeaderCellRenderContext {
  /** The header cell data */
  cell: HeaderCell;
  /** The header level (primary = top row, secondary = bottom row) */
  level: "primary" | "secondary";
}

/**
 * Context provided to custom dependency line renderer
 * Used when completely overriding dependency line rendering
 */
export interface CustomDependencyRenderContext {
  /** Source task */
  from: GanttTask;
  /** Target task */
  to: GanttTask;
  /** Source task coordinates */
  fromCoords: TaskCoordinates;
  /** Target task coordinates */
  toCoords: TaskCoordinates;
  /** Pre-calculated SVG path string (can be used or ignored) */
  path: string;
}

/**
 * Custom renderers for overriding default UI components
 *
 * Allows complete control over how specific parts of the Gantt chart are rendered.
 * Return null from any renderer to fall back to default rendering.
 *
 * @example
 * ```typescript
 * const config: GanttConfig = {
 *   customRenderers: {
 *     sidebarRow: (ctx) => {
 *       const div = document.createElement('div');
 *       div.className = 'my-custom-row';
 *       div.textContent = ctx.task?.name || ctx.group?.name || '';
 *       return div;
 *     },
 *     sidebarHeader: () => {
 *       const header = document.createElement('div');
 *       header.textContent = 'My Tasks';
 *       return header;
 *     },
 *   },
 * };
 * ```
 */
export interface CustomRenderers {
  /**
   * Custom renderer for sidebar rows (task rows and group rows)
   * @param ctx - Context with row data
   * @returns HTMLElement to use, or null to use default rendering
   */
  sidebarRow?: (ctx: SidebarRowRenderContext) => HTMLElement | null;

  /**
   * Custom renderer for sidebar header (top-left corner)
   * @returns HTMLElement to use, or null to use default rendering
   */
  sidebarHeader?: () => HTMLElement | null;

  /**
   * Custom renderer for timeline header cells
   * @param ctx - Context with cell data
   * @returns HTMLElement to use, or null to use default rendering
   */
  headerCell?: (ctx: HeaderCellRenderContext) => HTMLElement | null;

  /**
   * Custom renderer for dependency lines
   * @param ctx - Context with dependency data and coordinates
   * @returns SVGElement to use, or null to use default rendering
   */
  dependency?: (ctx: CustomDependencyRenderContext) => SVGElement | null;
}

// =============================================================================
// Event Types
// =============================================================================

/**
 * Gantt chart event types
 */
export type GanttEventType =
  // Task events
  | "task:add"
  | "task:update"
  | "task:remove"
  | "task:click"
  | "task:dblclick"
  | "task:contextmenu"
  | "task:select"
  // Drag events
  | "drag:start"
  | "drag:move"
  | "drag:end"
  | "drag:cancel"
  // View events
  | "view:change"
  | "view:scroll"
  | "view:zoom"
  // Group events
  | "group:toggle"
  | "group:click"
  // Dependency events
  | "dependency:click"
  | "dependency:create"
  | "dependency:remove";

/**
 * Event payload types
 */
export interface GanttEventPayloads {
  "task:add": { task: GanttTask };
  "task:update": { task: GanttTask; changes: Partial<GanttTask> };
  "task:remove": { taskId: string };
  "task:click": { task: GanttTask; event: MouseEvent };
  "task:dblclick": { task: GanttTask; event: MouseEvent };
  "task:contextmenu": { task: GanttTask; event: MouseEvent };
  "task:select": { task: GanttTask | null };
  "drag:start": { task: GanttTask; mode: DragMode };
  "drag:move": { task: GanttTask; deltaX: number; deltaY: number };
  "drag:end": { task: GanttTask; newStart: Date; newEnd: Date };
  "drag:cancel": { task: GanttTask };
  "view:change": { preset: ViewPreset };
  "view:scroll": { scrollLeft: number; scrollTop: number };
  "view:zoom": { level: number };
  "group:toggle": { group: TaskGroup; collapsed: boolean };
  "group:click": { group: TaskGroup; event: MouseEvent };
  "dependency:click": { fromId: string; toId: string; event: MouseEvent };
  "dependency:create": { fromId: string; toId: string };
  "dependency:remove": { fromId: string; toId: string };
}

/**
 * Event handler type
 */
export type GanttEventHandler<K extends GanttEventType> = (
  payload: GanttEventPayloads[K],
) => void;

// =============================================================================
// Main Configuration Type
// =============================================================================

/**
 * Main Gantt chart configuration
 */
export interface GanttConfig {
  // Data
  /** Initial tasks */
  tasks?: GanttTask[];
  /** Task groups */
  groups?: TaskGroup[];
  /**
   * Dynamic grouping configuration
   *
   * When set, tasks are grouped dynamically based on the specified field
   * rather than using the static `group` property on each task.
   */
  grouping?: GroupConfig;

  // View
  /** View preset (or custom preset configuration) */
  viewPreset?: ViewPresetType | ViewPreset;
  /** Initial date to scroll to */
  initialDate?: string | Date;
  /** Date range to display (auto-calculated from tasks if not provided) */
  dateRange?: { start: string | Date; end: string | Date };

  // Features
  /** Drag and drop configuration */
  draggable?: boolean | DraggableConfig;
  /** Dependency lines configuration */
  dependencies?: boolean | DependencyConfig;
  /** Enable task selection */
  selectable?: boolean;
  /** Enable today line indicator */
  showTodayLine?: boolean;
  /** Enable non-working time highlighting */
  showNonWorkingTime?: boolean;
  /** Feature 7: Filter configuration for filtering visible tasks */
  filter?: FilterConfig;

  // Custom Renderers
  /** Custom renderers for overriding default UI components */
  customRenderers?: CustomRenderers;
  /** Time filter for day-level customization (hide weekends, mark holidays, etc.) */
  dayFilter?: TimeFilter;

  // Appearance
  /** Theme configuration */
  theme?: ThemeConfig;
  /** Sidebar configuration */
  sidebar?: boolean | SidebarConfig;

  // Adapters
  /** Custom date adapter */
  dateAdapter?: DateAdapter<unknown>;

  // Event callbacks
  /** Task click handler */
  onTaskClick?: (task: GanttTask) => void;
  /** Task double-click handler */
  onTaskDoubleClick?: (task: GanttTask) => void;
  /** Task context menu handler */
  onTaskContextMenu?: (task: GanttTask, x: number, y: number) => void;
  /** Task drop handler (after drag ends) */
  onTaskDrop?: (task: GanttTask, newStart: Date, newEnd: Date) => void;
  /** Task resize handler */
  onTaskResize?: (task: GanttTask, newStart: Date, newEnd: Date) => void;
  /** View change handler */
  onViewChange?: (preset: ViewPreset) => void;
  /** Scroll handler */
  onScroll?: (scrollLeft: number, scrollTop: number) => void;
  /** Group toggle handler */
  onGroupToggle?: (group: TaskGroup, collapsed: boolean) => void;
  /** Dependency create handler */
  onDependencyCreate?: (fromId: string, toId: string) => void;
  /** Feature 5: Task add handler (called when sidebar add button is clicked) */
  onTaskAdd?: () => void;

  // Render hooks
  /** Custom task rendering */
  onRenderTask?: (ctx: TaskRenderContext) => void;
  /** Custom group header rendering */
  onRenderGroup?: (ctx: GroupRenderContext) => void;
  /** Custom dependency line rendering */
  onRenderDependency?: (ctx: DependencyRenderContext) => void;
}

/**
 * Resolved configuration with all defaults applied
 */
export interface ResolvedGanttConfig {
  tasks: GanttTask[];
  groups: TaskGroup[];
  /** Dynamic grouping configuration (if set) */
  grouping?: GroupConfig;
  viewPreset: ViewPreset;
  dateRange: TimeRange;
  draggable: Required<DraggableConfig>;
  dependencies: Required<DependencyConfig>;
  selectable: boolean;
  showTodayLine: boolean;
  showNonWorkingTime: boolean;
  filter?: FilterConfig;
  customRenderers?: CustomRenderers;
  dayFilter?: TimeFilter;
  theme: Required<ThemeConfig> & {
    fontSize: Required<NonNullable<ThemeConfig["fontSize"]>>;
    statusColors: Required<NonNullable<ThemeConfig["statusColors"]>>;
  };
  sidebar: Required<SidebarConfig>;

  // Event callbacks (optional)
  onTaskClick?: (task: GanttTask) => void;
  onTaskDoubleClick?: (task: GanttTask) => void;
  onTaskContextMenu?: (task: GanttTask, x: number, y: number) => void;
  onTaskDrop?: (task: GanttTask, newStart: Date, newEnd: Date) => void;
  onTaskResize?: (task: GanttTask, newStart: Date, newEnd: Date) => void;
  onViewChange?: (preset: ViewPreset) => void;
  onScroll?: (scrollLeft: number, scrollTop: number) => void;
  onGroupToggle?: (group: TaskGroup, collapsed: boolean) => void;
  onDependencyCreate?: (fromId: string, toId: string) => void;
  onTaskAdd?: () => void;

  // Render hooks (optional)
  onRenderTask?: (ctx: TaskRenderContext) => void;
  onRenderGroup?: (ctx: GroupRenderContext) => void;
  onRenderDependency?: (ctx: DependencyRenderContext) => void;
}
