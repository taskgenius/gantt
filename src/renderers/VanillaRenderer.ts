/**
 * VanillaRenderer - DOM-based Gantt chart renderer
 *
 * This is the default renderer that uses native DOM manipulation.
 * It's framework-agnostic and can be used in any JavaScript environment.
 */
import { BaseRenderer, type RendererOptions } from "./GanttRenderer";
import type { GanttEngine } from "../core/GanttEngine";
import type {
  TaskCoordinates,
  GanttTask,
  GanttEventHandler,
  SidebarRowRenderContext,
  HeaderCellRenderContext,
  CustomDependencyRenderContext,
  TimeFilterContext,
  TimeFilterResult,
  RowItem,
  HeaderCell,
  TaskRenderContext,
} from "../types";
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
  private indicatorLayer: HTMLElement | null = null; // Feature 3: Sticky indicators for off-screen tasks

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
  private rafId: number | null = null;

  // Feature 6: Connection drag state for creating dependencies
  private isConnecting = false;
  private connectionSourceId: string | null = null;
  private connectionSourceType: "source" | "target" | null = null;
  private tempConnectionLine: SVGPathElement | null = null;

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
    const scrollPos = this.getScrollPosition();

    // Cleanup previous interaction handlers to prevent memory leaks
    // This removes global mousemove/mouseup listeners from previous renders
    this.cleanupInteractionHandlers();

    const config = this.engine.getConfig();

    // Clear and rebuild structure
    clearElement(this.container);
    this.taskElements.clear();
    this.dependencyElements.clear();

    // Create main container (layout styles in base.css)
    this.mainContainer = createElement("div", "gantt");

    // Create wrapper (contains sidebar + main) - layout styles in base.css
    const wrapper = createElement("div", "gantt__wrapper");

    // Create sidebar (if visible)
    if (config.sidebar.visible) {
      this.sidebar = this.renderSidebar();
      wrapper.appendChild(this.sidebar);
    }

    // Create main chart area (layout styles in base.css)
    const chartMain = createElement("div", "gantt__main");

    // Timeline header
    this.timelineHeader = this.renderTimelineHeader();
    chartMain.appendChild(this.timelineHeader);

    // Scrollable chart area (layout styles in base.css)
    this.scrollContainer = createElement("div", "gantt__scroll-container");

    // Canvas - only dynamic dimensions need to be set in JS
    this.chartArea = createElement("div", "gantt__canvas");
    setStyles(this.chartArea, {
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

    // Feature 3: Sticky indicators layer (styles in base.css)
    // Positioned relative to chartMain to stay fixed relative to viewport
    this.indicatorLayer = createElement("div", "gantt__indicators");
    chartMain.appendChild(this.indicatorLayer);
    wrapper.appendChild(chartMain);
    this.mainContainer.appendChild(wrapper);

    this.container.appendChild(this.mainContainer);

    // Setup scroll sync
    this.setupScrollSync();

    // Restore scroll position after browser layout completes
    // Direct property assignment requires the element to be in the render tree
    // Using requestAnimationFrame ensures the DOM is fully laid out before scrolling
    if (scrollPos.x > 0 || scrollPos.y > 0) {
      const container = this.scrollContainer;
      requestAnimationFrame(() => {
        if (container) {
          container.scrollLeft = scrollPos.x;
          container.scrollTop = scrollPos.y;
        }
      });
    }

    // Setup interaction handlers
    this.setupInteractionHandlers();
  }

  /**
   * Render the sidebar
   *
   * Supports custom renderers via config.customRenderers:
   * - sidebarHeader: Custom header rendering
   * - sidebarRow: Custom row rendering for tasks and groups
   */
  private renderSidebar(): HTMLElement {
    const config = this.engine.getConfig();
    const rows = this.engine.getRows();
    const customRenderers = config.customRenderers;

    // Sidebar container (layout styles in sidebar.css, only width is dynamic)
    const sidebar = createElement("div", "gantt__sidebar");
    setStyles(sidebar, {
      width: `${config.sidebar.width}px`,
    });

    // Sidebar header - check for custom renderer
    let header: HTMLElement | null = null;
    if (customRenderers?.sidebarHeader) {
      header = customRenderers.sidebarHeader();
    }
    if (!header) {
      // Default header rendering
      header = this.renderDefaultSidebarHeader();
    }
    sidebar.appendChild(header);

    // Sidebar content (styles in sidebar.css)
    const content = createElement("div", "gantt__sidebar-content");

    for (const row of rows) {
      let rowEl: HTMLElement | null = null;

      // Check for custom row renderer
      if (customRenderers?.sidebarRow) {
        const ctx: SidebarRowRenderContext = {
          row,
          task: row.task,
          group: row.group,
          depth: row.depth,
          isExpanded: row.type === "group" ? !row.group?.collapsed : undefined,
        };
        rowEl = customRenderers.sidebarRow(ctx);
      }

      if (rowEl) {
        // Attach necessary event handlers to custom element
        this.attachSidebarRowEvents(rowEl, row);
      } else {
        // Default row rendering
        rowEl = this.renderDefaultSidebarRow(row);
      }

      content.appendChild(rowEl);
    }

    sidebar.appendChild(content);

    // Feature 5: Add Task button in sidebar footer (styles in sidebar.css)
    if (config.sidebar.showAddButton !== false) {
      const footer = createElement("div", "gantt__sidebar-footer");

      const addButton = createElement("button", "gantt__btn-add-task");
      addButton.textContent = config.sidebar.addButtonLabel || "+ Add Task";
      // Hover effect handled by CSS :hover pseudo-class

      // Click handler - call the onTaskAdd callback if provided
      addButton.addEventListener("click", () => {
        const onTaskAdd = this.engine.getConfig().onTaskAdd;
        if (onTaskAdd) {
          onTaskAdd();
        } else {
          // Default behavior: add a new task with today's date
          const today = new Date();
          const tomorrow = new Date(today);
          tomorrow.setDate(tomorrow.getDate() + 1);

          const formatDate = (d: Date): string => {
            const iso = d.toISOString();
            return iso.split("T")[0] ?? iso.slice(0, 10);
          };

          const newTask: GanttTask = {
            id: `task-${Date.now()}`,
            name: "New Task",
            start: formatDate(today),
            end: formatDate(tomorrow),
            progress: 0,
            status: "pending",
          };
          this.engine.addTask(newTask);
          // Trigger re-render to show the new task immediately
          this.render();
        }
      });

      footer.appendChild(addButton);
      sidebar.appendChild(footer);
    }

    return sidebar;
  }

  /**
   * Render the default sidebar header (styles in sidebar.css)
   */
  private renderDefaultSidebarHeader(): HTMLElement {
    const header = createElement("div", "gantt__sidebar-header");
    header.textContent = "Task Name";
    return header;
  }

  /**
   * Render a default sidebar row (task or group)
   * Base styles in sidebar.css, only dynamic values set here
   */
  private renderDefaultSidebarRow(row: RowItem): HTMLElement {
    const rowEl = createElement("div", "gantt__sidebar-row");

    // Add modifier class for group rows
    if (row.type === "group") {
      rowEl.classList.add("gantt__sidebar-row--group");
    }

    // Dynamic styles: height and indentation based on row data
    setStyles(rowEl, {
      height: `${row.height}px`,
      paddingLeft: `${16 + row.depth * 16}px`,
    });

    if (row.type === "group" && row.group) {
      // Group header - toggle icon and label
      const icon = createElement("span", "gantt__sidebar-toggle");
      icon.textContent = row.group.collapsed ? "▶" : "▼";
      if (row.group.collapsed) {
        icon.classList.add("gantt__sidebar-toggle--collapsed");
      }
      rowEl.appendChild(icon);

      const label = createElement("span", "gantt__sidebar-row-label");
      label.textContent = row.group.name;
      rowEl.appendChild(label);
    } else if (row.type === "task" && row.task) {
      // Task row - label only
      const label = createElement("span", "gantt__sidebar-row-label");
      label.textContent = row.task.name;
      rowEl.appendChild(label);
    }

    // Attach event handlers
    this.attachSidebarRowEvents(rowEl, row);

    return rowEl;
  }

  /**
   * Attach event handlers to a sidebar row element
   *
   * This is used for both default and custom rendered rows to ensure
   * consistent behavior (group toggle, task scroll, hover effects).
   */
  private attachSidebarRowEvents(el: HTMLElement, row: RowItem): void {
    if (row.type === "group" && row.group) {
      // Toggle group on click
      el.addEventListener("click", () => {
        this.engine.toggleGroup(row.group!.id);
      });
    } else if (row.type === "task" && row.task) {
      // Click to scroll to task position in timeline
      const task = row.task;
      el.addEventListener("click", () => {
        this.scrollToTask(task);
      });

      // Hover effect (only for task rows without custom background)
      const originalBg = el.style.backgroundColor;
      el.addEventListener("mouseenter", () => {
        if (
          el.style.backgroundColor === originalBg ||
          el.style.backgroundColor === "#fff" ||
          el.style.backgroundColor === "rgb(255, 255, 255)"
        ) {
          el.style.backgroundColor = "#f1f5f9";
        }
      });
      el.addEventListener("mouseleave", () => {
        if (
          el.style.backgroundColor === "#f1f5f9" ||
          el.style.backgroundColor === "rgb(241, 245, 249)"
        ) {
          el.style.backgroundColor = originalBg || "#fff";
        }
      });
    }
  }

  /**
   * Render the timeline header
   * Base styles in timeline.css, only dynamic width set here
   */
  private renderTimelineHeader(): HTMLElement {
    const config = this.engine.getConfig();
    const customRenderers = config.customRenderers;
    const headerCells = this.engine.getHeaderCells();

    const header = createElement("div", "gantt__header");

    // Header wrapper - only dynamic width needs JS
    const inner = createElement("div", "gantt__header-wrapper");
    setStyles(inner, {
      width: `${this.engine.getTotalWidth()}px`,
    });

    // Primary header row (styles in timeline.css)
    const primaryRow = createElement("div", "gantt__header-primary");

    for (const cell of headerCells.primary) {
      let cellEl: HTMLElement | null = null;

      // Check for custom renderer
      if (customRenderers?.headerCell) {
        const ctx: HeaderCellRenderContext = { cell, level: "primary" };
        cellEl = customRenderers.headerCell(ctx);
      }

      if (cellEl) {
        // Ensure custom element has correct positioning (dynamic)
        cellEl.style.position = "absolute";
        cellEl.style.left = `${cell.x}px`;
        cellEl.style.width = `${cell.width}px`;
      } else {
        // Default rendering
        cellEl = this.renderDefaultHeaderCell(cell, "primary");
      }

      primaryRow.appendChild(cellEl);
    }
    inner.appendChild(primaryRow);

    // Secondary header row (styles in timeline.css)
    const secondaryRow = createElement("div", "gantt__header-secondary");

    for (const cell of headerCells.secondary) {
      let cellEl: HTMLElement | null = null;

      // Check for custom renderer
      if (customRenderers?.headerCell) {
        const ctx: HeaderCellRenderContext = { cell, level: "secondary" };
        cellEl = customRenderers.headerCell(ctx);
      }

      if (cellEl) {
        // Ensure custom element has correct positioning (dynamic)
        cellEl.style.position = "absolute";
        cellEl.style.left = `${cell.x}px`;
        cellEl.style.width = `${cell.width}px`;
      } else {
        // Default rendering
        cellEl = this.renderDefaultHeaderCell(cell, "secondary");
      }

      secondaryRow.appendChild(cellEl);
    }
    inner.appendChild(secondaryRow);

    header.appendChild(inner);
    return header;
  }

  /**
   * Render a default header cell
   * Base styles in timeline.css, only dynamic position/width set here
   */
  private renderDefaultHeaderCell(
    cell: HeaderCell,
    level: "primary" | "secondary",
  ): HTMLElement {
    const config = this.engine.getConfig();
    const dayFilter = config.dayFilter;

    // Get filter result for this cell (only for secondary level which represents days)
    const filterResult =
      level === "secondary" && dayFilter
        ? this.getDayFilterResult(cell.start, cell.isWeekend)
        : null;

    // Build class name
    let className =
      level === "primary"
        ? "gantt__header-cell"
        : "gantt__header-cell gantt__header-cell--secondary";

    // Add state-based classes
    if (cell.isWeekend) {
      className += " gantt__header-cell--weekend";
    }
    if (cell.isToday) {
      className += " gantt__header-cell--today";
    }

    // Add filter-provided class names
    if (filterResult?.className) {
      className += ` ${filterResult.className}`;
    }

    const cellEl = createElement("div", className);

    // Dynamic positioning (must be in JS)
    const dynamicStyles: Record<string, string> = {
      position: "absolute",
      left: `${cell.x}px`,
      width: `${cell.width}px`,
    };

    // Merge filter-provided styles if any (they override CSS defaults)
    if (filterResult?.style) {
      Object.assign(dynamicStyles, filterResult.style);
    }

    setStyles(cellEl, dynamicStyles);

    // Use filter-provided label if available, otherwise default
    cellEl.textContent = filterResult?.label ?? cell.label;
    return cellEl;
  }

  /**
   * Get day filter result for a given date
   *
   * Builds the TimeFilterContext and calls the dayFilter function.
   */
  private getDayFilterResult(
    date: Date,
    isWeekend: boolean,
  ): TimeFilterResult | null {
    const config = this.engine.getConfig();
    const dayFilter = config.dayFilter;

    if (!dayFilter) return null;

    const dayOfWeek = date.getDay();

    // Calculate ISO week number
    const getWeekNumber = (d: Date): number => {
      const tempDate = new Date(d.getTime());
      tempDate.setHours(0, 0, 0, 0);
      tempDate.setDate(tempDate.getDate() + 3 - ((tempDate.getDay() + 6) % 7));
      const week1 = new Date(tempDate.getFullYear(), 0, 4);
      return (
        1 +
        Math.round(
          ((tempDate.getTime() - week1.getTime()) / 86400000 -
            3 +
            ((week1.getDay() + 6) % 7)) /
            7,
        )
      );
    };

    const context: TimeFilterContext = {
      isWeekend,
      dayOfWeek,
      weekOfYear: getWeekNumber(date),
      monthOfYear: date.getMonth() + 1,
      year: date.getFullYear(),
    };

    return dayFilter(date, context) ?? null;
  }

  /**
   * Render the background grid
   * Base styles in timeline.css, only dynamic gradient needs JS
   */
  private renderGridLayer(): HTMLElement {
    const config = this.engine.getConfig();
    const columnWidth = this.engine.getViewPreset().columnWidth;
    const dayFilter = config.dayFilter;

    // Grid container (base styles in timeline.css)
    const grid = createElement("div", "gantt__grid");

    // Grid lines - dynamic gradient based on columnWidth
    const gridLines = createElement("div", "gantt__grid-lines");
    setStyles(gridLines, {
      backgroundImage: `repeating-linear-gradient(
        to right,
        transparent,
        transparent ${columnWidth - 1}px,
        #f1f5f9 ${columnWidth - 1}px,
        #f1f5f9 ${columnWidth}px
      )`,
      backgroundSize: `${columnWidth}px 100%`,
    });
    grid.appendChild(gridLines);

    // Column overlays (weekend + dayFilter styles) - base styles in timeline.css
    const headerCells = this.engine.getHeaderCells().secondary;
    const fragment = document.createDocumentFragment();

    for (const cell of headerCells) {
      const filterResult = dayFilter
        ? this.getDayFilterResult(cell.start, cell.isWeekend)
        : null;

      // Determine if we need an overlay for this column
      const needsWeekendOverlay = config.showNonWorkingTime && cell.isWeekend;
      const needsFilterOverlay = filterResult?.style || filterResult?.className;

      if (needsWeekendOverlay || needsFilterOverlay) {
        // Build class name (base styles in timeline.css)
        let className = "gantt__column-overlay";
        if (cell.isWeekend && config.showNonWorkingTime) {
          className += " gantt__weekend-overlay";
        }
        if (filterResult?.className) {
          className += ` ${filterResult.className}`;
        }

        const overlay = createElement("div", className);

        // Only dynamic positioning needs JS
        const dynamicStyles: Record<string, string> = {
          left: `${cell.x}px`,
          width: `${cell.width}px`,
        };

        // Merge filter-provided styles (they override CSS defaults)
        if (filterResult?.style) {
          Object.assign(dynamicStyles, filterResult.style);
        }

        setStyles(overlay, dynamicStyles);
        fragment.appendChild(overlay);
      }
    }

    if (fragment.hasChildNodes()) {
      grid.appendChild(fragment);
    }

    return grid;
  }

  /**
   * Render the dependency lines layer
   *
   * Supports custom renderers via config.customRenderers.dependency
   */
  private renderDependencyLayer(): SVGSVGElement {
    const config = this.engine.getConfig();
    const customRenderers = config.customRenderers;
    const paths = this.engine.getDependencyPaths();
    const tasks = this.engine.getTasks();
    const coords = this.engine.getAllTaskCoordinates();

    // SVG container (base styles in dependencies.css, only dynamic dimensions here)
    const svg = createSvgElement("svg", "gantt__dependencies");
    setAttributes(svg, {
      width: this.engine.getTotalWidth(),
      height: this.engine.getTotalHeight(),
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
      let pathEl: SVGElement | null = null;

      // Check for custom renderer
      if (customRenderers?.dependency) {
        const fromTask = tasks.find((t) => t.id === pathData.fromId);
        const toTask = tasks.find((t) => t.id === pathData.toId);
        const fromCoords = coords.get(pathData.fromId);
        const toCoords = coords.get(pathData.toId);

        if (fromTask && toTask && fromCoords && toCoords) {
          const ctx: CustomDependencyRenderContext = {
            from: fromTask,
            to: toTask,
            fromCoords,
            toCoords,
            path: pathData.path,
          };
          pathEl = customRenderers.dependency(ctx);
        }
      }

      if (!pathEl) {
        // Default rendering
        pathEl = createSvgElement("path");
        setAttributes(pathEl, {
          d: pathData.path,
          fill: "none",
          stroke: config.dependencies.color,
          "stroke-width": String(config.dependencies.strokeWidth),
          "marker-end": config.dependencies.showArrows
            ? "url(#gantt-arrowhead)"
            : undefined,
        });
      }

      // Use "::" as separator to avoid conflicts with task IDs containing hyphens
      this.dependencyElements.set(
        `${pathData.fromId}::${pathData.toId}`,
        pathEl as SVGPathElement,
      );
      svg.appendChild(pathEl);
    }

    return svg;
  }

  /**
   * Render the tasks layer (styles in tasks.css)
   */
  private renderTasksLayer(): HTMLElement {
    const coords = this.engine.getAllTaskCoordinates();
    const tasks = this.engine.getTasks();

    const layer = createElement("div", "gantt__tasks");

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
   *
   * Architecture: Separates core layout (positioning) from visual rendering
   * - Core layout (left/top/width/height) is ALWAYS applied first
   * - Visual rendering (colors, labels, handles) is done via defaultRender()
   * - onRenderTask hook can augment or replace visual rendering
   *
   * This ensures tasks are always positioned correctly even if user
   * doesn't call defaultRender() in their custom hook.
   */
  private renderTaskBar(task: GanttTask, coords: TaskCoordinates): HTMLElement {
    const config = this.engine.getConfig();
    const statusColor = config.theme.statusColors[task.status || "pending"];

    const el = createElement("div", "gantt__task");
    el.dataset["taskId"] = task.id;

    // =======================================================================
    // 1. Core Layout: ALWAYS apply positioning (ensures task is visible)
    // =======================================================================
    if (task.milestone) {
      // Milestone: diamond shape, centered on the time point
      el.classList.add("gantt__task--milestone");
      const milestoneSize = Math.min(coords.height - 8, 20);
      const centerY = coords.y + (coords.height - milestoneSize) / 2;

      setStyles(el, {
        left: `${coords.x - milestoneSize / 2}px`,
        top: `${centerY}px`,
        width: `${milestoneSize}px`,
        height: `${milestoneSize}px`,
      });
    } else {
      // Regular task bar
      setStyles(el, {
        left: `${coords.x}px`,
        top: `${coords.y}px`,
        width: `${coords.width}px`,
        height: `${coords.height}px`,
      });
    }

    // =======================================================================
    // 2. Default Render: Visual styles and internal structure
    // =======================================================================
    const defaultRender = () => {
      // Milestone only needs background color
      if (task.milestone) {
        setStyles(el, {
          backgroundColor: task.color || undefined,
        });
        return;
      }

      // Background color
      setStyles(el, {
        backgroundColor: task.color || statusColor,
      });

      // Progress bar
      if (task.progress !== undefined && task.progress > 0) {
        const progress = createElement("div", "gantt__task-progress");
        setStyles(progress, {
          width: `${task.progress}%`,
        });
        el.appendChild(progress);
      }

      // Task label
      const label = createElement("span", "gantt__task-label");
      label.textContent = task.name;
      el.appendChild(label);

      // Resize handles
      const leftHandle = createElement(
        "div",
        "gantt__task-resize gantt__task-resize--start",
      );
      leftHandle.dataset["handle"] = "resize-start";
      el.appendChild(leftHandle);

      const rightHandle = createElement(
        "div",
        "gantt__task-resize gantt__task-resize--end",
      );
      rightHandle.dataset["handle"] = "resize-end";
      el.appendChild(rightHandle);

      // Dependency connection anchors
      if (config.dependencies.enabled) {
        const sourceAnchor = createElement(
          "div",
          "gantt__dep-anchor gantt__dep-anchor--source",
        );
        sourceAnchor.dataset["anchorType"] = "source";
        sourceAnchor.dataset["taskId"] = task.id;

        const targetAnchor = createElement(
          "div",
          "gantt__dep-anchor gantt__dep-anchor--target",
        );
        targetAnchor.dataset["anchorType"] = "target";
        targetAnchor.dataset["taskId"] = task.id;

        el.appendChild(sourceAnchor);
        el.appendChild(targetAnchor);
      }
    };

    // =======================================================================
    // 3. Hook Integration: Allow custom rendering
    // =======================================================================
    if (config.onRenderTask) {
      const ctx: TaskRenderContext = {
        task,
        el,
        coords,
        isSelected: this.engine.getSelectedTaskId() === task.id,
        isDragging: this.isDragging && this.dragTaskId === task.id,
        isGhost: false,
        viewType: this.engine.getViewPreset().type,
        defaultRender,
      };
      config.onRenderTask(ctx);
    } else {
      // No hook provided - use default rendering
      defaultRender();
    }

    return el;
  }

  /**
   * Render today indicator line (styles in timeline.css)
   */
  private renderTodayLine(): HTMLElement {
    const x = this.engine.getTodayPosition();

    const line = createElement("div", "gantt__today-marker");
    // Only dynamic position needs JS
    setStyles(line, {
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

      // Feature 3: Update sticky indicators on scroll
      this.updateScrollIndicators();
    });

    // Feature 3: Initial indicators render
    this.updateScrollIndicators();
  }

  /**
   * Feature 3: Update sticky indicators for tasks outside the visible viewport
   *
   * Shows clickable indicators on the left/right edges when tasks scroll out of view.
   * Clicking an indicator scrolls the view to bring that task into focus.
   */
  private updateScrollIndicators(): void {
    if (!this.indicatorLayer || !this.scrollContainer) return;

    // Clear previous indicators
    clearElement(this.indicatorLayer);

    const scrollLeft = this.scrollContainer.scrollLeft;
    const scrollTop = this.scrollContainer.scrollTop;
    const viewportWidth = this.scrollContainer.clientWidth;
    const viewportHeight = this.scrollContainer.clientHeight;
    const coords = this.engine.getAllTaskCoordinates();

    // Track indicators per row to prevent overlapping (left side and right side)
    const leftIndicatorRows = new Set<number>();
    const rightIndicatorRows = new Set<number>();

    coords.forEach((coord, taskId) => {
      if (!coord.visible) return;

      // Check if task row is within vertical viewport
      const taskRowTop = coord.y;
      const taskRowBottom = coord.y + coord.height;
      const isRowVisible =
        taskRowBottom > scrollTop && taskRowTop < scrollTop + viewportHeight;

      if (!isRowVisible) return;

      // Determine if task is off-screen horizontally
      let indicatorType: "left" | "right" | null = null;

      if (coord.x + coord.width < scrollLeft) {
        // Task is completely to the left of viewport
        indicatorType = "left";
      } else if (coord.x > scrollLeft + viewportWidth) {
        // Task is completely to the right of viewport
        indicatorType = "right";
      }

      if (!indicatorType) return;

      // Prevent multiple indicators in the same row on the same side
      const rowIndex = coord.rowIndex;
      if (indicatorType === "left" && leftIndicatorRows.has(rowIndex)) return;
      if (indicatorType === "right" && rightIndicatorRows.has(rowIndex)) return;

      if (indicatorType === "left") {
        leftIndicatorRows.add(rowIndex);
      } else {
        rightIndicatorRows.add(rowIndex);
      }

      // Create indicator element (styles in base.css, hover handled by CSS)
      const indicator = createElement(
        "div",
        `gantt__indicator gantt__indicator--${indicatorType}`,
      );
      indicator.textContent = indicatorType === "left" ? "◀" : "▶";

      // Only dynamic top position needs JS (left/right handled by CSS modifier classes)
      const indicatorY = coord.y - scrollTop + (coord.height - 20) / 2;
      setStyles(indicator, {
        top: `${indicatorY}px`,
      });

      // Click to scroll to task
      indicator.addEventListener("click", (e) => {
        e.stopPropagation();
        const task = this.engine.getTaskById(taskId);
        if (task) {
          const targetX = this.engine.scrollToDate(task.start);
          // Center the task in the viewport
          const centeredX = Math.max(0, targetX - viewportWidth / 4);
          this.scrollTo(centeredX, undefined, false);
        }
      });

      this.indicatorLayer!.appendChild(indicator);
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

      // Feature 6: Check if clicking on a dependency anchor
      const anchorType = target.dataset["anchorType"] as
        | "source"
        | "target"
        | undefined;
      if (anchorType && this.engine.getConfig().dependencies.enabled) {
        e.preventDefault();
        e.stopPropagation();
        this.startConnectionDrag(taskId, anchorType, e.clientX, e.clientY);
        return;
      }

      // [Bug Fix #1] Check draggable config before processing any drag interaction
      const draggableConfig = this.engine.getConfig().draggable;
      if (!draggableConfig.enabled) {
        return;
      }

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
      // Feature 6: Handle connection drag
      if (this.isConnecting) {
        this.updateConnectionDrag(e.clientX, e.clientY);
        return;
      }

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
    const handleMouseUp = (e: MouseEvent) => {
      // Feature 6: Handle connection drag end
      if (this.isConnecting) {
        this.endConnectionDrag(e);
        return;
      }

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

  // ==========================================================================
  // Feature 6: Connection Drag Methods (Dependency Creation)
  // ==========================================================================

  /**
   * Start connection drag from a task anchor
   */
  private startConnectionDrag(
    taskId: string,
    anchorType: "source" | "target",
    _clientX: number,
    _clientY: number,
  ): void {
    this.isConnecting = true;
    this.connectionSourceId = taskId;
    this.connectionSourceType = anchorType;

    // Show all anchors during connection drag for better UX
    this.container?.classList.add("gantt--connecting");

    // Create temporary SVG line for visual feedback
    if (!this.dependencyLayer) return;

    const coords = this.engine.getTaskCoordinates(taskId);
    if (!coords) return;

    // Calculate start point based on anchor type
    const startX = anchorType === "source" ? coords.x + coords.width : coords.x;
    const startY = coords.y + coords.height / 2;

    this.tempConnectionLine = createSvgElement("path");
    setAttributes(this.tempConnectionLine, {
      fill: "none",
      stroke: "#3b82f6",
      "stroke-width": "2",
      "stroke-dasharray": "6,4",
      d: `M ${startX} ${startY} L ${startX} ${startY}`,
    });
    setStyles(this.tempConnectionLine as unknown as HTMLElement, {
      pointerEvents: "none",
    });
    this.dependencyLayer.appendChild(this.tempConnectionLine);
  }

  /**
   * Update the temporary connection line during drag
   */
  private updateConnectionDrag(clientX: number, clientY: number): void {
    if (!this.tempConnectionLine || !this.connectionSourceId || !this.chartArea)
      return;

    const coords = this.engine.getTaskCoordinates(this.connectionSourceId);
    if (!coords) return;

    // Get mouse position relative to chart area
    // Note: getBoundingClientRect().left already accounts for scroll position
    // (it returns the element's viewport-relative position, which shifts as we scroll)
    // So we do NOT need to add scrollLeft/scrollTop here
    const rect = this.chartArea.getBoundingClientRect();
    const mouseX = clientX - rect.left;
    const mouseY = clientY - rect.top;

    // Calculate start point based on anchor type
    const startX =
      this.connectionSourceType === "source"
        ? coords.x + coords.width
        : coords.x;
    const startY = coords.y + coords.height / 2;

    // Draw bezier curve to mouse position
    const cp1x = startX + Math.min(40, Math.abs(mouseX - startX) / 3);
    const cp2x = mouseX - Math.min(40, Math.abs(mouseX - startX) / 3);
    const path = `M ${startX} ${startY} C ${cp1x} ${startY}, ${cp2x} ${mouseY}, ${mouseX} ${mouseY}`;

    this.tempConnectionLine.setAttribute("d", path);
  }

  /**
   * End connection drag - create dependency if dropped on valid target
   */
  private endConnectionDrag(e: MouseEvent): void {
    // Remove temporary line
    if (this.tempConnectionLine) {
      this.tempConnectionLine.remove();
      this.tempConnectionLine = null;
    }

    const sourceId = this.connectionSourceId;
    const sourceType = this.connectionSourceType;

    // Reset connection state
    this.isConnecting = false;
    this.connectionSourceId = null;
    this.connectionSourceType = null;

    // Remove connecting state class
    this.container?.classList.remove("gantt--connecting");

    if (!sourceId) return;

    // Check if we dropped on a valid target anchor
    const target = e.target as HTMLElement;
    let targetAnchor = target.closest(".gantt__dep-anchor") as HTMLElement;
    const targetTaskBar = target.closest(".gantt__task") as HTMLElement;

    // Smart linking: if dropped on task bar but not directly on anchor, auto-select compatible anchor
    // This improves UX by not requiring pixel-perfect drop targeting
    if (!targetAnchor && targetTaskBar) {
      // Infer target anchor type based on source type (Source -> Target, Target -> Source)
      const inferredType = sourceType === "source" ? "target" : "source";
      targetAnchor = targetTaskBar.querySelector(
        `.gantt__dep-anchor--${inferredType}`,
      ) as HTMLElement;
    }

    if (!targetAnchor || !targetTaskBar) return;

    const targetId = targetTaskBar.dataset["taskId"];
    const targetType = targetAnchor.dataset["anchorType"] as
      | "source"
      | "target"
      | undefined;

    if (!targetId || targetId === sourceId) return;

    // Validate connection direction:
    // - If dragging from source anchor, should drop on target anchor (forward dependency)
    // - If dragging from target anchor, should drop on source anchor (reverse direction)
    const isValidConnection =
      (sourceType === "source" && targetType === "target") ||
      (sourceType === "target" && targetType === "source");

    if (!isValidConnection) return;

    // Determine from/to based on connection direction
    const fromId = sourceType === "source" ? sourceId : targetId;
    const toId = sourceType === "source" ? targetId : sourceId;

    // Check for cycles before creating dependency
    if (this.engine.dependencyGraph.wouldCreateCycle(fromId, toId)) {
      console.warn(
        `Cannot create dependency: would create a cycle from ${fromId} to ${toId}`,
      );
      return;
    }

    // Call the onDependencyCreate callback
    const config = this.engine.getConfig();
    if (config.onDependencyCreate) {
      config.onDependencyCreate(fromId, toId);
    } else {
      // Default behavior: add dependency to the target task
      const targetTask = this.engine.getTaskById(toId);
      if (targetTask) {
        const existingDeps = targetTask.dependencies || [];
        if (!existingDeps.includes(fromId)) {
          this.engine.updateTask(toId, {
            dependencies: [...existingDeps, fromId],
          });
        }
      }
    }

    // Re-render to show new dependency line
    this.render();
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

  scrollTo(x: number, y?: number, _instant: boolean = false): void {
    if (!this.scrollContainer) return;

    const options: ScrollToOptions = {
      left: x,
    };
    if (y !== undefined) {
      options.top = y;
    }
    this.scrollContainer.scrollTo(options);
  }

  /**
   * Scroll the timeline to show a specific task
   *
   * Centers the task horizontally in the viewport with some left margin
   * for better visibility of the task's start position.
   *
   * @param task - The task to scroll to
   * @param instant - If true, scroll instantly without animation
   */
  scrollToTask(task: GanttTask, instant: boolean = false): void {
    if (!this.scrollContainer) return;

    // Get the task's x position from the engine
    const x = this.engine.scrollToDate(task.start);

    // Calculate viewport width and position the task with some left margin
    // This ensures the task start is visible and not at the very edge
    const viewportWidth = this.scrollContainer.clientWidth;
    const targetX = Math.max(0, x - viewportWidth / 4);

    this.scrollTo(targetX, undefined, instant);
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
