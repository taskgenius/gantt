/**
 * @taskgenius/gantt/headless - Headless Engine Entry Point
 *
 * Tree-shakeable entry point without DOM renderer dependencies.
 * Use this when building custom renderers for React, Vue, Svelte, etc.
 *
 * @example
 * ```typescript
 * import { GanttEngine, TaskStore } from '@taskgenius/gantt/headless';
 *
 * // Create headless engine for use with custom renderer
 * const engine = new GanttEngine({
 *   tasks: [...],
 *   viewPreset: 'day',
 * });
 *
 * // Get coordinates for custom rendering
 * const coords = engine.getAllTaskCoordinates();
 * const paths = engine.getDependencyPaths();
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
// Renderer Interface - For custom renderer implementations
// =============================================================================
export type { GanttRenderer } from "./renderers/GanttRenderer";

// =============================================================================
// Factory Functions - Headless-only
// =============================================================================
export {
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
