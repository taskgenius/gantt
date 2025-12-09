/**
 * GanttRenderer - Abstract interface for Gantt chart renderers
 *
 * This interface defines the contract that all renderers must implement.
 * Vanilla, React, and Svelte renderers all implement this interface.
 */
import type { GanttEngine } from "../core/GanttEngine";
import type { TaskCoordinates, GanttEventHandler } from "../types";

/**
 * Renderer options
 */
export interface RendererOptions {
  /** Enable smooth animations */
  animate?: boolean;
  /** Animation duration in milliseconds */
  animationDuration?: number;
}

/**
 * Abstract renderer interface
 *
 * Implementations are responsible for:
 * - Creating and managing DOM/SVG elements
 * - Handling user interactions (click, drag)
 * - Forwarding events to the engine
 * - Updating the view when engine state changes
 */
export interface GanttRenderer {
  /**
   * Mount the renderer to a container element
   *
   * @param container - DOM element to render into
   */
  mount(container: HTMLElement): void;

  /**
   * Perform a full render of the Gantt chart
   */
  render(): void;

  /**
   * Update a single task element (incremental update)
   *
   * @param taskId - ID of the task to update
   * @param coords - New coordinates for the task
   */
  updateTask(taskId: string, coords: TaskCoordinates): void;

  /**
   * Update a dependency line (incremental update)
   *
   * @param fromId - Source task ID
   * @param toId - Target task ID
   * @param path - New SVG path
   */
  updateDependency(fromId: string, toId: string, path: string): void;

  /**
   * Update the today line position
   *
   * @param x - X position in pixels, or null to hide
   */
  updateTodayLine(x: number | null): void;

  /**
   * Scroll the view to a position
   *
   * @param x - Horizontal scroll position
   * @param y - Vertical scroll position (optional)
   */
  scrollTo(x: number, y?: number): void;

  /**
   * Get current scroll position
   */
  getScrollPosition(): { x: number; y: number };

  /**
   * Destroy the renderer and cleanup
   */
  destroy(): void;
}

/**
 * Base class for renderer implementations
 *
 * Provides common functionality and event handling setup.
 * Concrete renderers should extend this class.
 */
export abstract class BaseRenderer implements GanttRenderer {
  protected engine: GanttEngine;
  protected container: HTMLElement | null = null;
  protected options: Required<RendererOptions>;
  protected cleanupFns: Array<() => void> = [];

  constructor(engine: GanttEngine, options: RendererOptions = {}) {
    this.engine = engine;
    this.options = {
      animate: options.animate ?? true,
      animationDuration: options.animationDuration ?? 150,
    };
  }

  /**
   * Mount the renderer to a container
   */
  mount(container: HTMLElement): void {
    this.container = container;
    this.setupEventListeners();
    this.render();
  }

  /**
   * Abstract render method - must be implemented by subclasses
   */
  abstract render(): void;

  /**
   * Abstract update methods - must be implemented by subclasses
   */
  abstract updateTask(taskId: string, coords: TaskCoordinates): void;
  abstract updateDependency(fromId: string, toId: string, path: string): void;
  abstract updateTodayLine(x: number | null): void;
  abstract scrollTo(x: number, y?: number): void;
  abstract getScrollPosition(): { x: number; y: number };

  /**
   * Setup event listeners on the engine
   */
  protected setupEventListeners(): void {
    // Subscribe to engine events for reactive updates
    // task:update uses a specialized handler that can be overridden for incremental updates
    const unsubUpdate = this.engine.on("task:update", (payload) => {
      this.handleTaskUpdate(payload);
    });

    const unsubAdd = this.engine.on("task:add", () => {
      console.log("[GanttRenderer] task:add event received, calling render()");
      this.render();
    });

    const unsubRemove = this.engine.on("task:remove", () => {
      this.render();
    });

    const unsubGroupToggle = this.engine.on("group:toggle", () => {
      this.render();
    });

    const unsubViewChange = this.engine.on("view:change", () => {
      this.render();
    });

    this.cleanupFns.push(
      unsubUpdate,
      unsubAdd,
      unsubRemove,
      unsubGroupToggle,
      unsubViewChange,
    );
  }

  /**
   * Handle task update event
   *
   * Default implementation triggers full render.
   * Subclasses can override for incremental updates during drag operations.
   *
   * @param _payload - Task update payload (unused in base implementation)
   */
  protected handleTaskUpdate(
    _payload: Parameters<GanttEventHandler<"task:update">>[0],
  ): void {
    this.render();
  }

  /**
   * Destroy the renderer
   */
  destroy(): void {
    // Run all cleanup functions
    for (const cleanup of this.cleanupFns) {
      cleanup();
    }
    this.cleanupFns = [];

    // Clear container
    if (this.container) {
      this.container.innerHTML = "";
      this.container = null;
    }
  }
}
