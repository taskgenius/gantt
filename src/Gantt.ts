/**
 * Gantt - Main public API class
 *
 * This is the batteries-included class that combines the headless
 * GanttEngine with the VanillaRenderer for easy setup.
 */
import type { GanttConfig, GanttTask, TaskGroup, ViewPreset } from "./types";
import { GanttEngine } from "./core/GanttEngine";
import { VanillaRenderer, type RendererOptions } from "./renderers";

/**
 * Extended configuration for Gantt class
 */
export interface GanttOptions extends GanttConfig {
  /** Renderer options */
  renderer?: RendererOptions;
}

/**
 * Gantt Chart Component
 *
 * A lightweight, framework-agnostic Gantt chart with cascading
 * dependency support and drag-and-drop functionality.
 *
 * @example Basic usage
 * ```typescript
 * import { Gantt } from '@taskgenius/gantt';
 * import '@taskgenius/gantt/styles.css';
 *
 * const gantt = new Gantt('#container', {
 *   tasks: [
 *     { id: '1', name: 'Task 1', start: '2024-01-01', end: '2024-01-05' },
 *     { id: '2', name: 'Task 2', start: '2024-01-06', end: '2024-01-10', dependencies: ['1'] },
 *   ],
 *   onTaskDrop: (task, newStart, newEnd) => {
 *     console.log('Task moved:', task.name);
 *   },
 * });
 * ```
 *
 * @example With groups
 * ```typescript
 * const gantt = new Gantt('#container', {
 *   groups: [
 *     { id: 'phase1', name: 'Phase 1' },
 *     { id: 'phase2', name: 'Phase 2' },
 *   ],
 *   tasks: [
 *     { id: '1', name: 'Design', start: '2024-01-01', end: '2024-01-05', group: 'phase1' },
 *     { id: '2', name: 'Develop', start: '2024-01-06', end: '2024-01-15', group: 'phase2' },
 *   ],
 * });
 * ```
 */
export class Gantt<T = Date> {
  /** The underlying headless engine */
  public readonly engine: GanttEngine<T>;

  /** The DOM renderer */
  private renderer: VanillaRenderer;

  /** Container element */
  private container: HTMLElement;

  /**
   * Create a new Gantt chart
   *
   * @param containerSelector - CSS selector or HTMLElement for the container
   * @param options - Gantt configuration options
   */
  constructor(
    containerSelector: string | HTMLElement,
    options: GanttOptions = {},
  ) {
    // 1. Resolve container
    if (typeof containerSelector === "string") {
      const el = document.querySelector(containerSelector);
      if (!el) {
        throw new Error(`Gantt container not found: ${containerSelector}`);
      }
      this.container = el as HTMLElement;
    } else {
      this.container = containerSelector;
    }

    // 2. Create engine
    this.engine = new GanttEngine<T>(options);

    // 3. Create and mount renderer
    // Cast engine to Date type for VanillaRenderer compatibility
    this.renderer = new VanillaRenderer(
      this.engine as unknown as GanttEngine<Date>,
      options.renderer,
    );
    this.renderer.mount(this.container);
  }

  // ==========================================================================
  // Task Operations (Delegated to Engine)
  // ==========================================================================

  /**
   * Add a new task
   */
  addTask(task: GanttTask): void {
    this.engine.addTask(task);
  }

  /**
   * Remove a task by ID
   */
  removeTask(id: string): void {
    this.engine.removeTask(id);
  }

  /**
   * Update an existing task
   */
  updateTask(id: string, updates: Partial<GanttTask>): void {
    this.engine.updateTask(id, updates);
  }

  /**
   * Get all tasks
   */
  getTasks(): GanttTask[] {
    return this.engine.getTasks();
  }

  /**
   * Get a task by ID
   */
  getTaskById(id: string): GanttTask | undefined {
    return this.engine.getTaskById(id);
  }

  /**
   * Set all tasks (replaces existing)
   */
  setTasks(tasks: GanttTask[]): void {
    this.engine.setTasks(tasks);
  }

  // ==========================================================================
  // View Control
  // ==========================================================================

  /**
   * Set the view preset (zoom level)
   *
   * @param preset - Preset name: 'hour', 'day', 'week', 'month', 'quarter', 'year'
   */
  setViewPreset(preset: string): void {
    this.engine.setViewPreset(preset);
  }

  /**
   * Get the current view preset
   */
  getViewPreset(): ViewPreset {
    return this.engine.getViewPreset();
  }

  /**
   * Scroll to today's position
   */
  scrollToToday(): void {
    const x = this.engine.scrollToToday();
    this.renderer.scrollTo(x);
  }

  /**
   * Scroll to a specific date
   */
  scrollToDate(date: Date | string): void {
    const x = this.engine.scrollToDate(date);
    this.renderer.scrollTo(x);
  }

  /**
   * Scroll to a specific task by ID
   *
   * @param taskId - The ID of the task to scroll to
   */
  scrollToTask(taskId: string): void {
    const task = this.engine.getTaskById(taskId);
    if (task) {
      this.renderer.scrollToTask(task);
    }
  }

  // ==========================================================================
  // Group Operations
  // ==========================================================================

  /**
   * Toggle a group's collapsed state
   */
  toggleGroup(groupId: string): void {
    this.engine.toggleGroup(groupId);
  }

  /**
   * Get all groups
   */
  getGroups(): TaskGroup[] {
    return this.engine.getGroups();
  }

  // ==========================================================================
  // Selection
  // ==========================================================================

  /**
   * Select a task
   */
  selectTask(taskId: string | null): void {
    this.engine.selectTask(taskId);
  }

  /**
   * Get selected task ID
   */
  getSelectedTaskId(): string | null {
    return this.engine.getSelectedTaskId();
  }

  // ==========================================================================
  // Events
  // ==========================================================================

  /**
   * Subscribe to an event
   *
   * @param event - Event name
   * @param handler - Event handler
   * @returns Unsubscribe function
   */
  on<K extends keyof import("./types").GanttEventPayloads>(
    event: K,
    handler: (payload: import("./types").GanttEventPayloads[K]) => void,
  ): () => void {
    return this.engine.on(event, handler);
  }

  /**
   * Unsubscribe from an event
   */
  off<K extends keyof import("./types").GanttEventPayloads>(
    event: K,
    handler: (payload: import("./types").GanttEventPayloads[K]) => void,
  ): void {
    this.engine.off(event, handler);
  }

  // ==========================================================================
  // Lifecycle
  // ==========================================================================

  /**
   * Force re-render the chart
   */
  refresh(): void {
    this.renderer.render();
  }

  /**
   * Destroy the Gantt chart and cleanup
   */
  destroy(): void {
    this.renderer.destroy();
    this.engine.destroy();
  }
}
