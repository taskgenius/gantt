/**
 * @taskgenius/gantt - Professional Gantt Chart Library
 *
 * Batteries-included entry point with VanillaRenderer
 *
 * @example
 * ```typescript
 * import { Gantt, createGantt } from '@taskgenius/gantt';
 *
 * // Using factory function
 * const gantt = createGantt('#container', {
 *   tasks: [...],
 *   viewPreset: 'day',
 * });
 *
 * // Or using class directly
 * const gantt = new Gantt('#container', { tasks: [...] });
 * ```
 *
 * @packageDocumentation
 */

// =============================================================================
// Types - All public type definitions
// =============================================================================
export type {
  // Task types
  GanttTask,
  TaskGroup,
  TaskStatus,
  TaskDependency,
  DependencyType,

  // Layout types
  TaskCoordinates,
  DependencyPath,
  RowItem,
  RowType,

  // Timeline types
  ViewPreset,
  ViewPresetType,
  TimeRange,
  HeaderCell,
  TimeUnit,

  // Interaction types
  DragState,
  DragMode,

  // Configuration types
  GanttConfig,
  ResolvedGanttConfig,
  GanttOptions,
  RendererOptions,
  DraggableConfig,
  DependencyConfig,
  ThemeConfig,
  SidebarConfig,
  SidebarColumn,
  FilterConfig,
  GroupConfig,
  UngroupedConfig,

  // Event types
  GanttEventType,
  GanttEventPayloads,
  GanttEventHandler,

  // Render context types
  TaskRenderContext,
  GroupRenderContext,
  DependencyRenderContext,
  HeaderRenderContext,
  RowRenderContext,

  // Custom renderer context types
  SidebarRowRenderContext,
  HeaderCellRenderContext,
  CustomDependencyRenderContext,
  CustomRenderers,

  // Time filter types
  TimeFilter,
  TimeFilterContext,
  TimeFilterResult,

  // Adapter types
  DateAdapter,
} from "./types";

// =============================================================================
// Core Classes - Headless engine and utilities
// =============================================================================
export { GanttEngine } from "./core/GanttEngine";
export { TaskStore } from "./core/TaskStore";
export { DependencyGraph } from "./core/DependencyGraph";
export { CascadeScheduler } from "./core/CascadeScheduler";

// =============================================================================
// Timeline - Date/pixel conversion and view presets
// =============================================================================
export { TimeAxis } from "./timeline/TimeAxis";
export { TimeAxisProjection } from "./timeline/TimeAxisProjection";
export type { ProjectionSegment } from "./timeline/TimeAxisProjection";
export {
  VIEW_PRESETS,
  getViewPreset,
  createCustomPreset,
  getAvailablePresets,
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  MS_PER_WEEK,
} from "./timeline/ViewPreset";

// =============================================================================
// Layout - Row management and positioning
// =============================================================================
export { RowManager } from "./layout/RowManager";

// =============================================================================
// Adapters - Date library abstraction
// =============================================================================
export { NativeDateAdapter } from "./adapters/NativeDateAdapter";
export { DayJsAdapter } from "./adapters/DayJsAdapter";

// =============================================================================
// Renderers - DOM rendering implementations
// =============================================================================
export { VanillaRenderer } from "./renderers/VanillaRenderer";
export type { GanttRenderer } from "./renderers/GanttRenderer";

// =============================================================================
// Main API - Primary public interface
// =============================================================================
export { Gantt } from "./Gantt";

// =============================================================================
// Factory Functions - Convenience constructors
// =============================================================================
export {
  createGantt,
  createHeadlessGantt,
  generateSampleTasks,
  generateGroupedSampleData,
} from "./presets";

// =============================================================================
// Constants - Default configurations
// =============================================================================
export {
  DEFAULT_CONFIG,
  DEFAULT_ROW_HEIGHT,
  DEFAULT_HEADER_HEIGHT,
  DEFAULT_THEME,
  DEFAULT_DRAGGABLE,
  DEFAULT_DEPENDENCY,
  DEFAULT_SIDEBAR,
  DATE_FORMATS,
} from "./constants/defaults";
