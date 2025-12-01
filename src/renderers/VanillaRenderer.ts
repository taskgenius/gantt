/**
 * VanillaRenderer - DOM-based Gantt chart renderer
 *
 * This is the default renderer that uses native DOM manipulation.
 * It's framework-agnostic and can be used in any JavaScript environment.
 */
import { BaseRenderer, type RendererOptions } from "./GanttRenderer";
import type { GanttEngine } from "../core/GanttEngine";
import type { TaskCoordinates, GanttTask, GanttEventHandler } from "../types";
import {
  createElement,
  createSvgElement,
  clearElement,
  setStyles,
  setAttributes,
} from "../utils/dom";

/**
 * VanillaRenderer - Native DOM implementation
 *
 * @example
 * ```typescript
 * const engine = new GanttEngine(config);
 * const renderer = new VanillaRenderer(engine);
 *
 * renderer.mount(document.getElementById('gantt-container'));
 * ```
 */
export class VanillaRenderer extends BaseRenderer {
  // DOM element references
  private mainContainer: HTMLElement | null = null;
  private sidebar: HTMLElement | null = null;
  private timelineHeader: HTMLElement | null = null;
  private chartArea: HTMLElement | null = null;
  private scrollContainer: HTMLElement | null = null;
  private gridLayer: HTMLElement | null = null;
  private tasksLayer: HTMLElement | null = null;
  private dependencyLayer: SVGSVGElement | null = null;
  private todayLine: HTMLElement | null = null;

  // Element caches for incremental updates
  private taskElements: Map<string, HTMLElement> = new Map();
  private dependencyElements: Map<string, SVGPathElement> = new Map();

  // Drag state for smooth visual feedback
  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragTaskId: string | null = null;
  private dragMode: "move" | "resize-start" | "resize-end" = "move";
  private dragConnectedEdges: string[] = [];
  private dragInitialTaskX = 0; // Initial task X position when drag started
  private dragInitialTaskWidth = 0; // Initial task width when drag started
  private currentDragDeltaX = 0; // Track visual offset for dependency line updates
  private rafId: number | null = null;

  // Track interaction handler cleanup functions separately from engine event listeners
  private interactionCleanupFns: Array<() => void> = [];

  constructor(engine: GanttEngine, options: RendererOptions = {}) {
    super(engine, options);
  }

  /**
   * Perform a full render
   *
   * Cleans up previous interaction handlers before re-rendering to prevent
   * memory leaks from accumulated global event listeners.
   */
  render(): void {
    if (!this.container) return;

    // Capture current scroll position before cleanup
    // 在清理 DOM 前保存当前滚动位置
    const scrollPos = this.getScrollPosition();

    // Cleanup previous interaction handlers to prevent memory leaks
    // This removes global mousemove/mouseup listeners from previous renders
    this.cleanupInteractionHandlers();

    const config = this.engine.getConfig();

    // Clear and rebuild structure
    clearElement(this.container);
    this.taskElements.clear();
    this.dependencyElements.clear();

    // Create main container
    this.mainContainer = createElement("div", "gantt");
    setStyles(this.mainContainer, {
      display: "flex",
      flexDirection: "column",
      height: "100%",
      overflow: "hidden",
      fontFamily:
        "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    });

    // Create wrapper (contains sidebar + main)
    const wrapper = createElement("div", "gantt__wrapper");
    setStyles(wrapper, {
      display: "flex",
      flex: "1",
      minHeight: "0",
      overflow: "hidden",
    });

    // Create sidebar (if visible)
    if (config.sidebar.visible) {
      this.sidebar = this.renderSidebar();
      wrapper.appendChild(this.sidebar);
    }

    // Create main chart area
    const chartMain = createElement("div", "gantt__main");
    setStyles(chartMain, {
      flex: "1",
      display: "flex",
      flexDirection: "column",
      minWidth: "0",
      overflow: "hidden",
    });

    // Timeline header
    this.timelineHeader = this.renderTimelineHeader();
    chartMain.appendChild(this.timelineHeader);

    // Scrollable chart area
    this.scrollContainer = createElement("div", "gantt__scroll-container");
    setStyles(this.scrollContainer, {
      flex: "1",
      overflow: "auto",
      position: "relative",
    });

    this.chartArea = createElement("div", "gantt__canvas");
    setStyles(this.chartArea, {
      position: "relative",
      width: `${this.engine.getTotalWidth()}px`,
      height: `${this.engine.getTotalHeight()}px`,
    });

    // Grid layer
    this.gridLayer = this.renderGridLayer();
    this.chartArea.appendChild(this.gridLayer);

    // Dependency layer (SVG)
    this.dependencyLayer = this.renderDependencyLayer();
    this.chartArea.appendChild(this.dependencyLayer);

    // Tasks layer
    this.tasksLayer = this.renderTasksLayer();
    this.chartArea.appendChild(this.tasksLayer);

    // Today line
    this.todayLine = this.renderTodayLine();
    this.chartArea.appendChild(this.todayLine);

    this.scrollContainer.appendChild(this.chartArea);
    chartMain.appendChild(this.scrollContainer);
    wrapper.appendChild(chartMain);
    this.mainContainer.appendChild(wrapper);

    this.container.appendChild(this.mainContainer);

    // Setup scroll sync
    this.setupScrollSync();

    // Restore scroll position
    // 临时禁用 CSS scroll-behavior: smooth，确保滚动位置恢复是瞬时的
    if (this.scrollContainer && (scrollPos.x > 0 || scrollPos.y > 0)) {
      this.scrollContainer.style.scrollBehavior = "auto";
      this.scrollContainer.scrollLeft = scrollPos.x;
      this.scrollContainer.scrollTop = scrollPos.y;
      // 恢复原有的 scroll-behavior（由 CSS 控制）
      this.scrollContainer.style.scrollBehavior = "";
    }

    // Setup interaction handlers
    this.setupInteractionHandlers();
  }

  /**
   * Render the sidebar
   */
  private renderSidebar(): HTMLElement {
    const config = this.engine.getConfig();
    const rows = this.engine.getRows();

    const sidebar = createElement("div", "gantt__sidebar");
    setStyles(sidebar, {
      width: `${config.sidebar.width}px`,
      flexShrink: "0",
      borderRight: "1px solid #e2e8f0",
      display: "flex",
      flexDirection: "column",
      backgroundColor: "#fff",
    });

    // Sidebar header
    const header = createElement("div", "gantt__sidebar-header");
    setStyles(header, {
      height: "50px",
      borderBottom: "1px solid #e2e8f0",
      backgroundColor: "#f8fafc",
      display: "flex",
      alignItems: "center",
      padding: "0 16px",
      fontWeight: "600",
      fontSize: config.theme.fontSize.sidebar,
      color: "#64748b",
    });
    header.textContent = "任务名称";
    sidebar.appendChild(header);

    // Sidebar content
    const content = createElement("div", "gantt__sidebar-content");
    setStyles(content, {
      flex: "1",
      overflowY: "hidden",
      overflowX: "hidden",
    });

    for (const row of rows) {
      const rowEl = createElement("div", "gantt__sidebar-row");
      setStyles(rowEl, {
        height: `${row.height}px`,
        display: "flex",
        alignItems: "center",
        padding: "0 16px",
        paddingLeft: `${16 + row.depth * 16}px`,
        borderBottom: "1px solid #f1f5f9",
        cursor: row.type === "group" ? "pointer" : "default",
        backgroundColor: row.type === "group" ? "#f8fafc" : "#fff",
        transition: "background-color 0.15s",
      });

      if (row.type === "group" && row.group) {
        // Group header
        const icon = createElement("span", "gantt__sidebar-toggle");
        icon.textContent = row.group.collapsed ? "▶" : "▼";
        setStyles(icon, {
          marginRight: "8px",
          fontSize: "10px",
          color: "#94a3b8",
        });
        rowEl.appendChild(icon);

        const label = createElement("span", "gantt__sidebar-row-label");
        label.textContent = row.group.name;
        setStyles(label, {
          fontWeight: "600",
          fontSize: "12px",
          color: "#475569",
        });
        rowEl.appendChild(label);

        // Toggle on click
        rowEl.addEventListener("click", () => {
          this.engine.toggleGroup(row.group!.id);
        });
      } else if (row.type === "task" && row.task) {
        // Task row
        const label = createElement("span", "gantt__sidebar-row-label");
        label.textContent = row.task.name;
        setStyles(label, {
          fontSize: config.theme.fontSize.sidebar,
          color: "#334155",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        });
        rowEl.appendChild(label);

        // Hover effect
        rowEl.addEventListener("mouseenter", () => {
          rowEl.style.backgroundColor = "#f1f5f9";
        });
        rowEl.addEventListener("mouseleave", () => {
          rowEl.style.backgroundColor = "#fff";
        });
      }

      content.appendChild(rowEl);
    }

    sidebar.appendChild(content);
    return sidebar;
  }

  /**
   * Render the timeline header
   */
  private renderTimelineHeader(): HTMLElement {
    const headerCells = this.engine.getHeaderCells();

    const header = createElement("div", "gantt__header");
    setStyles(header, {
      height: "50px",
      borderBottom: "1px solid #e2e8f0",
      backgroundColor: "#fff",
      overflow: "hidden",
      position: "relative",
    });

    const inner = createElement("div", "gantt__header-wrapper");
    setStyles(inner, {
      width: `${this.engine.getTotalWidth()}px`,
      height: "100%",
      display: "flex",
      flexDirection: "column",
    });

    // Primary header row
    const primaryRow = createElement("div", "gantt__header-primary");
    setStyles(primaryRow, {
      flex: "1",
      display: "flex",
      borderBottom: "1px solid #f1f5f9",
    });

    for (const cell of headerCells.primary) {
      const cellEl = createElement("div", "gantt__header-cell");
      setStyles(cellEl, {
        position: "absolute",
        left: `${cell.x}px`,
        width: `${cell.width}px`,
        height: "25px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: "12px",
        fontWeight: "600",
        color: "#475569",
        borderRight: "1px solid #f1f5f9",
      });
      cellEl.textContent = cell.label;
      primaryRow.appendChild(cellEl);
    }
    inner.appendChild(primaryRow);

    // Secondary header row
    const secondaryRow = createElement("div", "gantt__header-secondary");
    setStyles(secondaryRow, {
      flex: "1",
      display: "flex",
      position: "relative",
    });

    for (const cell of headerCells.secondary) {
      const cellEl = createElement(
        "div",
        "gantt__header-cell gantt__header-cell--secondary",
      );
      setStyles(cellEl, {
        position: "absolute",
        left: `${cell.x}px`,
        width: `${cell.width}px`,
        height: "25px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: "11px",
        color: cell.isWeekend ? "#94a3b8" : "#64748b",
        borderRight: "1px solid #f1f5f9",
        backgroundColor: cell.isToday
          ? "#eff6ff"
          : cell.isWeekend
            ? "#fafafa"
            : "transparent",
      });
      cellEl.textContent = cell.label;
      secondaryRow.appendChild(cellEl);
    }
    inner.appendChild(secondaryRow);

    header.appendChild(inner);
    return header;
  }

  /**
   * Render the background grid
   */
  private renderGridLayer(): HTMLElement {
    const columnWidth = this.engine.getViewPreset().columnWidth;

    const grid = createElement("div", "gantt__grid");
    setStyles(grid, {
      position: "absolute",
      inset: "0",
      pointerEvents: "none",
      backgroundImage: `repeating-linear-gradient(
        to right,
        transparent,
        transparent ${columnWidth - 1}px,
        #f1f5f9 ${columnWidth - 1}px,
        #f1f5f9 ${columnWidth}px
      )`,
      backgroundSize: `${columnWidth}px 100%`,
    });

    return grid;
  }

  /**
   * Render the dependency lines layer
   */
  private renderDependencyLayer(): SVGSVGElement {
    const config = this.engine.getConfig();
    const paths = this.engine.getDependencyPaths();

    const svg = createSvgElement("svg", "gantt__dependencies");
    setAttributes(svg, {
      width: this.engine.getTotalWidth(),
      height: this.engine.getTotalHeight(),
    });
    setStyles(svg as unknown as HTMLElement, {
      position: "absolute",
      top: "0",
      left: "0",
      pointerEvents: "none",
      overflow: "visible",
    });

    // Arrow marker definition
    const defs = createSvgElement("defs");
    const marker = createSvgElement("marker");
    setAttributes(marker, {
      id: "gantt-arrowhead",
      markerWidth: "10",
      markerHeight: "7",
      refX: "9",
      refY: "3.5",
      orient: "auto",
    });
    const polygon = createSvgElement("polygon");
    setAttributes(polygon, {
      points: "0 0, 10 3.5, 0 7",
      fill: config.dependencies.color,
    });
    marker.appendChild(polygon);
    defs.appendChild(marker);
    svg.appendChild(defs);

    // Draw paths
    for (const pathData of paths) {
      const pathEl = createSvgElement("path");
      setAttributes(pathEl, {
        d: pathData.path,
        fill: "none",
        stroke: config.dependencies.color,
        "stroke-width": String(config.dependencies.strokeWidth),
        "marker-end": config.dependencies.showArrows
          ? "url(#gantt-arrowhead)"
          : undefined,
      });

      // Use "::" as separator to avoid conflicts with task IDs containing hyphens
      this.dependencyElements.set(
        `${pathData.fromId}::${pathData.toId}`,
        pathEl,
      );
      svg.appendChild(pathEl);
    }

    return svg;
  }

  /**
   * Render the tasks layer
   */
  private renderTasksLayer(): HTMLElement {
    const coords = this.engine.getAllTaskCoordinates();
    const tasks = this.engine.getTasks();

    const layer = createElement("div", "gantt__tasks");
    setStyles(layer, {
      position: "absolute",
      inset: "0",
    });

    for (const task of tasks) {
      const taskCoords = coords.get(task.id);
      if (!taskCoords || !taskCoords.visible) continue;

      const taskEl = this.renderTaskBar(task, taskCoords);
      this.taskElements.set(task.id, taskEl);
      layer.appendChild(taskEl);
    }

    return layer;
  }

  /**
   * Render a single task bar
   */
  private renderTaskBar(task: GanttTask, coords: TaskCoordinates): HTMLElement {
    const config = this.engine.getConfig();
    const statusColor = config.theme.statusColors[task.status || "pending"];

    const el = createElement("div", "gantt__task");
    el.dataset["taskId"] = task.id;

    setStyles(el, {
      position: "absolute",
      left: `${coords.x}px`,
      top: `${coords.y}px`,
      width: `${coords.width}px`,
      height: `${coords.height}px`,
      backgroundColor: task.color || statusColor,
      borderRadius: "4px",
      cursor: "grab",
      display: "flex",
      alignItems: "center",
      padding: "0 8px",
      overflow: "hidden",
      boxShadow: "0 1px 2px rgba(0,0,0,0.1)",
      transition: this.options.animate ? "box-shadow 0.1s" : "none",
      userSelect: "none",
    });

    // Progress bar
    if (task.progress !== undefined && task.progress > 0) {
      const progress = createElement("div", "gantt__task-progress");
      setStyles(progress, {
        position: "absolute",
        left: "0",
        top: "0",
        bottom: "0",
        width: `${task.progress}%`,
        backgroundColor: "rgba(0,0,0,0.1)",
        pointerEvents: "none",
      });
      el.appendChild(progress);
    }

    // Task label
    const label = createElement("span", "gantt__task-label");
    label.textContent = task.name;
    setStyles(label, {
      position: "relative",
      fontSize: config.theme.fontSize.task,
      fontWeight: "500",
      color: "#fff",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
      textShadow: "0 1px 1px rgba(0,0,0,0.2)",
    });
    el.appendChild(label);

    // Resize handles
    const leftHandle = createElement(
      "div",
      "gantt__task-resize gantt__task-resize--start",
    );
    setStyles(leftHandle, {
      position: "absolute",
      left: "0",
      top: "0",
      bottom: "0",
      width: "6px",
      cursor: "ew-resize",
      opacity: "0",
      transition: "opacity 0.15s",
    });
    leftHandle.dataset["handle"] = "resize-start";
    el.appendChild(leftHandle);

    const rightHandle = createElement(
      "div",
      "gantt__task-resize gantt__task-resize--end",
    );
    setStyles(rightHandle, {
      position: "absolute",
      right: "0",
      top: "0",
      bottom: "0",
      width: "6px",
      cursor: "ew-resize",
      opacity: "0",
      transition: "opacity 0.15s",
    });
    rightHandle.dataset["handle"] = "resize-end";
    el.appendChild(rightHandle);

    // Show handles on hover
    el.addEventListener("mouseenter", () => {
      leftHandle.style.opacity = "1";
      rightHandle.style.opacity = "1";
      leftHandle.style.backgroundColor = "rgba(255,255,255,0.3)";
      rightHandle.style.backgroundColor = "rgba(255,255,255,0.3)";
    });

    el.addEventListener("mouseleave", () => {
      leftHandle.style.opacity = "0";
      rightHandle.style.opacity = "0";
    });

    return el;
  }

  /**
   * Render today indicator line
   */
  private renderTodayLine(): HTMLElement {
    const x = this.engine.getTodayPosition();

    const line = createElement("div", "gantt__today-marker");
    setStyles(line, {
      position: "absolute",
      top: "0",
      bottom: "0",
      width: "2px",
      backgroundColor: "#3b82f6",
      opacity: "0.5",
      pointerEvents: "none",
      display: x !== null ? "block" : "none",
      left: x !== null ? `${x}px` : "0",
    });

    return line;
  }

  /**
   * Setup scroll synchronization between sidebar and chart
   */
  private setupScrollSync(): void {
    if (!this.scrollContainer || !this.sidebar || !this.timelineHeader) return;

    const sidebarContent = this.sidebar.querySelector(
      ".gantt__sidebar-content",
    ) as HTMLElement;
    const headerInner = this.timelineHeader.querySelector(
      ".gantt__header-wrapper",
    ) as HTMLElement;

    if (!sidebarContent || !headerInner) return;

    // Sync vertical scroll with sidebar
    this.scrollContainer.addEventListener("scroll", () => {
      sidebarContent.scrollTop = this.scrollContainer!.scrollTop;
      headerInner.style.transform = `translateX(-${this.scrollContainer!.scrollLeft}px)`;
    });
  }

  /**
   * Setup interaction handlers (drag, click, etc.)
   *
   * Implements high-performance dragging with:
   * 1. requestAnimationFrame for 60fps visual updates
   * 2. CSS transform for instant visual feedback (decoupled from store updates)
   * 3. Incremental dependency line updates during drag
   * 4. Decoupled input capture from rendering for smooth updates
   */
  private setupInteractionHandlers(): void {
    if (!this.tasksLayer || !this.scrollContainer) return;

    // Store the latest mouse event for rAF to use the freshest data
    // This decouples input capture from rendering, ensuring smooth updates
    let latestMouseEvent: MouseEvent | null = null;

    // Handle mousedown on task bars
    this.tasksLayer.addEventListener("mousedown", (e) => {
      const target = e.target as HTMLElement;
      const taskBar = target.closest(".gantt__task") as HTMLElement;

      if (!taskBar) return;

      const taskId = taskBar.dataset["taskId"];
      if (!taskId) return;

      const handle = target.dataset["handle"];
      const mode = (handle || "move") as "move" | "resize-start" | "resize-end";

      e.preventDefault();
      this.isDragging = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragTaskId = taskId;
      this.dragMode = mode;
      latestMouseEvent = null; // Reset on drag start

      // Save initial task coordinates for accurate visual positioning during drag
      const initialCoords = this.engine.getTaskCoordinates(taskId);
      this.dragInitialTaskX = initialCoords?.x ?? 0;
      this.dragInitialTaskWidth = initialCoords?.width ?? 0;

      // Pre-compute connected dependency edges for efficient updates
      this.dragConnectedEdges = [];
      this.dependencyElements.forEach((_, key) => {
        if (key.startsWith(`${taskId}::`) || key.endsWith(`::${taskId}`)) {
          this.dragConnectedEdges.push(key);
        }
      });

      this.engine.startDrag(
        taskId,
        mode as "move" | "resize-start" | "resize-end",
        this.dragStartX,
        this.dragStartY,
      );

      taskBar.style.cursor = mode === "move" ? "grabbing" : "ew-resize";
      taskBar.style.boxShadow = "0 4px 12px rgba(0,0,0,0.15)";
      taskBar.style.zIndex = "100";
      // Disable transition during drag for instant feedback
      taskBar.style.transition = "none";
    });

    // Handle mousemove for dragging with rAF optimization
    // Key insight: Always capture the latest mouse position, but only schedule
    // one rAF at a time. The rAF callback reads the latest position, not stale data.
    const handleMouseMove = (e: MouseEvent) => {
      if (!this.isDragging) return;

      // Always update the latest mouse position (input capture is NOT throttled)
      latestMouseEvent = e;

      // Only schedule a new rAF if one isn't already pending (render IS throttled)
      if (this.rafId !== null) return;

      this.rafId = requestAnimationFrame(() => {
        // Use the latest mouse position, not stale closure data
        if (!latestMouseEvent) {
          this.rafId = null;
          return;
        }

        const deltaX = latestMouseEvent.clientX - this.dragStartX;
        const deltaY = latestMouseEvent.clientY - this.dragStartY;

        // Track current visual offset for dependency line updates
        this.currentDragDeltaX = deltaX;

        // Visual Feedback: Immediate smooth movement via transform/width
        // This decouples the visual drag from the logic grid snapping
        if (this.dragTaskId) {
          const el = this.taskElements.get(this.dragTaskId);
          if (el) {
            switch (this.dragMode) {
              case "move":
                el.style.transform = `translateX(${deltaX}px)`;
                break;
              case "resize-end":
                // Resize end: change width only
                el.style.width = `${Math.max(10, this.dragInitialTaskWidth + deltaX)}px`;
                break;
              case "resize-start":
                // Resize start: move left and shrink width
                el.style.transform = `translateX(${deltaX}px)`;
                el.style.width = `${Math.max(10, this.dragInitialTaskWidth - deltaX)}px`;
                break;
            }
          }

          // Update connected dependency lines in real-time
          // Now uses the same deltaX as the transform, ensuring perfect sync
          this.updateDragDependencies(deltaX);
        }

        // Logical Update: May trigger store update if grid boundary crossed
        this.engine.updateDrag(deltaX, deltaY);
        this.rafId = null;
      });
    };

    // Handle mouseup to end dragging
    const handleMouseUp = () => {
      if (!this.isDragging) return;

      // Cancel any pending rAF
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }

      // Reset visual styles before ending drag
      if (this.dragTaskId) {
        const el = this.taskElements.get(this.dragTaskId);
        if (el) {
          el.style.transform = "";
          el.style.width = ""; // Reset width (will be set by render())
          el.style.zIndex = "";
          el.style.boxShadow = "0 1px 2px rgba(0,0,0,0.1)";
          el.style.cursor = "grab";
          // Re-enable transition
          el.style.transition = this.options.animate
            ? "box-shadow 0.1s"
            : "none";
        }
      }

      this.isDragging = false;
      this.dragTaskId = null;
      this.dragMode = "move";
      this.dragConnectedEdges = [];
      this.dragInitialTaskX = 0;
      this.dragInitialTaskWidth = 0;
      this.currentDragDeltaX = 0;
      this.engine.endDrag();

      // Full re-render to ensure final state is consistent
      // This updates all task positions and dependency lines correctly
      this.render();
    };

    // Handle click on task
    this.tasksLayer.addEventListener("click", (e) => {
      if (this.isDragging) return;

      const target = e.target as HTMLElement;
      const taskBar = target.closest(".gantt__task") as HTMLElement;

      if (!taskBar) return;

      const taskId = taskBar.dataset["taskId"];
      if (!taskId) return;

      const task = this.engine.getTaskById(taskId);
      if (task) {
        this.engine.selectTask(taskId);
        this.engine.getConfig().onTaskClick?.(task);
      }
    });

    // Handle double-click on task
    this.tasksLayer.addEventListener("dblclick", (e) => {
      const target = e.target as HTMLElement;
      const taskBar = target.closest(".gantt__task") as HTMLElement;

      if (!taskBar) return;

      const taskId = taskBar.dataset["taskId"];
      if (!taskId) return;

      const task = this.engine.getTaskById(taskId);
      if (task) {
        this.engine.getConfig().onTaskDoubleClick?.(task);
      }
    });

    // Add global listeners
    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);

    // Store cleanup functions for interaction handlers separately
    // These need to be cleaned up on each render, not just on destroy
    this.interactionCleanupFns.push(
      () => document.removeEventListener("mousemove", handleMouseMove),
      () => document.removeEventListener("mouseup", handleMouseUp),
    );
  }

  /**
   * Cleanup interaction handlers (global event listeners)
   *
   * Called before each render to prevent memory leaks from accumulated
   * mousemove/mouseup handlers.
   */
  private cleanupInteractionHandlers(): void {
    for (const cleanup of this.interactionCleanupFns) {
      cleanup();
    }
    this.interactionCleanupFns = [];
  }

  /**
   * Update dependency lines connected to the dragging task in real-time
   *
   * Uses the visual deltaX (from transform) to calculate ghost coordinates,
   * providing smooth line updates that follow the cursor at 60fps.
   */
  private updateDragDependencies(deltaX: number): void {
    console.log("[DEBUG] updateDragDependencies called", {
      deltaX,
      dragTaskId: this.dragTaskId,
      edgesCount: this.dragConnectedEdges.length,
      edges: this.dragConnectedEdges,
    });

    if (this.dragConnectedEdges.length === 0 || !this.dragTaskId) return;

    // Get the current task coordinates from engine (for height, y, etc.)
    const taskCoords = this.engine.getTaskCoordinates(this.dragTaskId);
    if (!taskCoords) return;

    // Calculate visual coordinates based on drag mode
    // This avoids double-counting when engine coords snap to grid
    let visualX: number;
    let visualWidth: number;

    switch (this.dragMode) {
      case "move":
        // Move: x changes, width stays the same
        visualX = this.dragInitialTaskX + deltaX;
        visualWidth = this.dragInitialTaskWidth;
        break;
      case "resize-end":
        // Resize end: x stays the same, width changes
        visualX = this.dragInitialTaskX;
        visualWidth = Math.max(10, this.dragInitialTaskWidth + deltaX);
        break;
      case "resize-start":
        // Resize start: both x and width change (x increases, width decreases)
        visualX = this.dragInitialTaskX + deltaX;
        visualWidth = Math.max(10, this.dragInitialTaskWidth - deltaX);
        break;
    }

    const ghostCoords = {
      ...taskCoords,
      x: visualX,
      width: visualWidth,
    };

    // Update each connected dependency line
    console.log(
      "[DEBUG] dependencyElements keys:",
      Array.from(this.dependencyElements.keys()),
    );
    for (const key of this.dragConnectedEdges) {
      const pathEl = this.dependencyElements.get(key);
      console.log("[DEBUG] looking for key:", key, "found:", !!pathEl);
      if (!pathEl) continue;

      // Parse the key: format is "fromTaskId::toTaskId"
      const [fromId, toId] = key.split("::") as [string, string];

      // Get the other end's coordinates (static)
      const otherId = fromId === this.dragTaskId ? toId : fromId;
      const otherCoords = this.engine.getTaskCoordinates(otherId);
      console.log("[DEBUG] parsed IDs:", {
        fromId,
        toId,
        otherId,
        hasOtherCoords: !!otherCoords,
      });
      if (!otherCoords) continue;

      // Calculate the new path
      let newPath: string;
      if (fromId === this.dragTaskId) {
        // Dragging task is the source
        newPath = this.calculateDependencyPath(ghostCoords, otherCoords);
      } else {
        // Dragging task is the target
        newPath = this.calculateDependencyPath(otherCoords, ghostCoords);
      }

      console.log("[DEBUG] updating path", {
        key,
        newPath: newPath.substring(0, 50),
      });
      pathEl.setAttribute("d", newPath);
    }
  }

  /**
   * Calculate SVG path for a dependency line (local copy for drag updates)
   *
   * Mirrors the engine's calculateDependencyPath logic for real-time updates
   * without requiring engine method access.
   */
  private calculateDependencyPath(
    from: TaskCoordinates,
    to: TaskCoordinates,
  ): string {
    const config = this.engine.getConfig();
    const lineType = config.dependencies.lineType;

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

  /**
   * Override handleTaskUpdate for optimized incremental updates during drag
   *
   * During drag operations, we skip updates for the dragging task because:
   * 1. Visual position is handled via CSS transform (immediate, 60fps)
   * 2. Store updates would cause the task bar to "fight" with the transform
   * 3. Dependencies are updated separately via updateDragDependencies()
   *
   * For other tasks (e.g., cascade-affected tasks), we perform incremental
   * position updates AND update their connected dependency lines.
   */
  protected override handleTaskUpdate(
    payload: Parameters<GanttEventHandler<"task:update">>[0],
  ): void {
    // During drag, skip updates for the dragging task to prevent visual conflicts
    if (this.isDragging && payload.task.id === this.dragTaskId) {
      return;
    }

    // For other tasks, try incremental update
    const coords = this.engine.getTaskCoordinates(payload.task.id);
    if (coords) {
      this.updateTask(payload.task.id, coords);

      // Also update dependency lines connected to this task
      this.updateTaskDependencies(payload.task.id);
    } else {
      // Fallback to full render if coords not found
      this.render();
    }
  }

  /**
   * Update all dependency lines connected to a specific task
   *
   * Called when a cascaded task moves to keep its dependency lines in sync.
   * During drag, applies visual offset to the dragging task's coordinates.
   */
  private updateTaskDependencies(taskId: string): void {
    const taskCoords = this.engine.getTaskCoordinates(taskId);
    if (!taskCoords) return;

    // Find and update all dependency lines connected to this task
    this.dependencyElements.forEach((pathEl, key) => {
      if (!key.startsWith(`${taskId}::`) && !key.endsWith(`::${taskId}`)) {
        return;
      }

      const [fromId, toId] = key.split("::");

      // During drag, skip lines connected to the dragging task
      // These are handled by updateDragDependencies() with correct visual coordinates
      if (this.isDragging && this.dragTaskId) {
        if (fromId === this.dragTaskId || toId === this.dragTaskId) {
          return;
        }
      }

      const fromCoords = this.engine.getTaskCoordinates(fromId!);
      const toCoords = this.engine.getTaskCoordinates(toId!);

      if (!fromCoords || !toCoords) return;

      const newPath = this.calculateDependencyPath(fromCoords, toCoords);
      pathEl.setAttribute("d", newPath);
    });
  }

  // ==========================================================================
  // Incremental Update Methods
  // ==========================================================================

  updateTask(taskId: string, coords: TaskCoordinates): void {
    const el = this.taskElements.get(taskId);
    if (!el) return;

    setStyles(el, {
      left: `${coords.x}px`,
      top: `${coords.y}px`,
      width: `${coords.width}px`,
    });
  }

  updateDependency(fromId: string, toId: string, path: string): void {
    const el = this.dependencyElements.get(`${fromId}::${toId}`);
    if (!el) return;

    el.setAttribute("d", path);
  }

  updateTodayLine(x: number | null): void {
    if (!this.todayLine) return;

    setStyles(this.todayLine, {
      display: x !== null ? "block" : "none",
      left: x !== null ? `${x}px` : "0",
    });
  }

  scrollTo(x: number, y?: number, instant: boolean = false): void {
    if (!this.scrollContainer) return;

    const options: ScrollToOptions = {
      left: x,
      behavior: instant ? "auto" : "smooth",
    };
    if (y !== undefined) {
      options.top = y;
    }
    this.scrollContainer.scrollTo(options);
  }

  getScrollPosition(): { x: number; y: number } {
    if (!this.scrollContainer) {
      return { x: 0, y: 0 };
    }

    return {
      x: this.scrollContainer.scrollLeft,
      y: this.scrollContainer.scrollTop,
    };
  }

  /**
   * Override destroy to also cleanup interaction handlers
   */
  override destroy(): void {
    this.cleanupInteractionHandlers();
    super.destroy();
  }
}
