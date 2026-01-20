/**
 * @taskgenius/gantt Demo - Main Entry Point
 *
 * A comprehensive demo showcasing the Gantt chart library features
 * with a Swiss Brutalist design aesthetic.
 */
import {
  Gantt,
  type GanttTask,
  type TaskGroup,
  type ViewPreset,
  type CustomRenderers,
  type TimeFilter,
  type TimeFilterResult,
  type SidebarRowRenderContext,
  type CustomDependencyRenderContext,
  type TaskRenderContext,
  type GroupConfig,
} from "../../../src";
import "../../../src/styles/index.css";
import "./index.css";

// =============================================================================
// Configuration State
// =============================================================================

interface DemoState {
  viewPreset: string;
  showSidebar: boolean;
  showDependencies: boolean;
  showTodayLine: boolean;
  showNonWorkingTime: boolean;
  draggable: boolean;
  snapToGrid: boolean;
  cascade: boolean;
  // Custom Renderers
  customSidebar: boolean;
  customHeader: boolean;
  customDependencies: boolean;
  customTaskRender: boolean;
  clickToScroll: boolean;
  // Time Filter
  hideWeekends: boolean;
  highlightHolidays: boolean;
  customDayStyle: boolean;
  // Dynamic Grouping
  groupingField: string;
  showUngrouped: boolean;
  ungroupedPosition: "start" | "end";
}

const state: DemoState = {
  viewPreset: "week",
  showSidebar: true,
  showDependencies: true,
  showTodayLine: true,
  showNonWorkingTime: true,
  draggable: true,
  snapToGrid: true,
  cascade: true,
  // Custom Renderers - off by default
  customSidebar: false,
  customHeader: false,
  customDependencies: false,
  customTaskRender: false,
  clickToScroll: true,
  // Time Filter - off by default
  hideWeekends: false,
  highlightHolidays: false,
  customDayStyle: false,
  // Dynamic Grouping - off by default (uses static grouping)
  groupingField: "none",
  showUngrouped: true,
  ungroupedPosition: "end",
};

// =============================================================================
// Holiday Data (for demo purposes)
// =============================================================================

/**
 * Sample holidays - these would typically come from an API or configuration
 */
function getHolidays(): Date[] {
  const today = new Date();
  const year = today.getFullYear();
  return [
    new Date(year, 0, 1), // New Year's Day
    new Date(year, 6, 4), // Independence Day (US)
    new Date(year, 11, 25), // Christmas
    new Date(year, 11, 31), // New Year's Eve
  ];
}

function isHoliday(date: Date): boolean {
  const holidays = getHolidays();
  return holidays.some(
    (h) =>
      h.getFullYear() === date.getFullYear() &&
      h.getMonth() === date.getMonth() &&
      h.getDate() === date.getDate(),
  );
}

// =============================================================================
// Custom Renderers
// =============================================================================

/**
 * Create custom sidebar row renderer
 * Demonstrates custom styling with progress bar and status indicator
 */
function createCustomSidebarRenderer(): CustomRenderers["sidebarRow"] {
  return (ctx: SidebarRowRenderContext): HTMLElement | null => {
    const { row, task, group, depth, isExpanded } = ctx;

    const container = document.createElement("div");
    container.className = "custom-sidebar-row";
    container.style.cssText = `
      display: flex;
      align-items: center;
      padding: 8px 12px;
      padding-left: ${12 + depth * 16}px;
      border-bottom: 2px solid #000;
      background: ${row.type === "group" ? "#ffcc00" : "#fff"};
      cursor: pointer;
      transition: background 0.1s;
    `;

    if (row.type === "group" && group) {
      // Group row
      const arrow = document.createElement("span");
      arrow.textContent = isExpanded ? "▼" : "▶";
      arrow.style.cssText = `
        margin-right: 8px;
        font-size: 10px;
        font-weight: 900;
      `;
      container.appendChild(arrow);

      const label = document.createElement("span");
      label.textContent = group.name.toUpperCase();
      label.style.cssText = `
        font-weight: 900;
        font-size: 11px;
        letter-spacing: 1px;
      `;
      container.appendChild(label);
    } else if (task) {
      // Task row
      // Status indicator
      const statusDot = document.createElement("span");
      const statusColors: Record<string, string> = {
        pending: "#999",
        "in-progress": "#2b4fff",
        completed: "#00a82d",
        delayed: "#ff3b30",
      };
      statusDot.style.cssText = `
        width: 10px;
        height: 10px;
        border-radius: 0;
        background: ${statusColors[task.status || "pending"] || "#999"};
        border: 2px solid #000;
        margin-right: 10px;
        flex-shrink: 0;
      `;
      container.appendChild(statusDot);

      // Task name
      const nameWrapper = document.createElement("div");
      nameWrapper.style.cssText = `
        flex: 1;
        overflow: hidden;
      `;

      const name = document.createElement("div");
      name.textContent = task.name;
      name.style.cssText = `
        font-weight: 700;
        font-size: 12px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      `;
      nameWrapper.appendChild(name);

      // Progress bar (mini)
      if (task.progress !== undefined && task.progress > 0) {
        const progressBar = document.createElement("div");
        progressBar.style.cssText = `
          height: 4px;
          background: #e0e0e0;
          margin-top: 4px;
          border: 1px solid #000;
        `;
        const progressFill = document.createElement("div");
        progressFill.style.cssText = `
          height: 100%;
          width: ${task.progress}%;
          background: ${task.status === "completed" ? "#000" : "#2b4fff"};
        `;
        progressBar.appendChild(progressFill);
        nameWrapper.appendChild(progressBar);
      }

      container.appendChild(nameWrapper);

      // Progress percentage
      const percent = document.createElement("span");
      percent.textContent = `${task.progress || 0}%`;
      percent.style.cssText = `
        font-size: 10px;
        font-weight: 700;
        margin-left: 8px;
        color: #666;
      `;
      container.appendChild(percent);
    }

    return container;
  };
}

/**
 * Create custom sidebar header renderer
 * Demonstrates custom header with icon and styled text
 */
function createCustomHeaderRenderer(): CustomRenderers["sidebarHeader"] {
  return (): HTMLElement | null => {
    const header = document.createElement("div");
    header.style.cssText = `
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 12px;
      background: #000;
      color: #fff;
      font-weight: 900;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 2px;
      border-bottom: 3px solid #ffcc00;
    `;

    // Icon
    const icon = document.createElement("span");
    icon.textContent = "◆";
    icon.style.cssText = `
      margin-right: 8px;
      color: #ffcc00;
    `;
    header.appendChild(icon);

    // Text
    const text = document.createElement("span");
    text.textContent = "Project Tasks";
    header.appendChild(text);

    return header;
  };
}

/**
 * Create custom dependency line renderer
 * Demonstrates custom SVG path with animated dashes
 */
function createCustomDependencyRenderer(): CustomRenderers["dependency"] {
  return (ctx: CustomDependencyRenderContext): SVGElement | null => {
    const { fromCoords, toCoords, from, to } = ctx;

    // Create SVG group
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");

    // Calculate control points for a curved path
    const startX = fromCoords.x + fromCoords.width;
    const startY = fromCoords.y + fromCoords.height / 2;
    const endX = toCoords.x;
    const endY = toCoords.y + toCoords.height / 2;

    const midX = (startX + endX) / 2;

    // Create bezier curve path
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const d = `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`;
    path.setAttribute("d", d);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "#ff3b30");
    path.setAttribute("stroke-width", "3");
    path.setAttribute("stroke-dasharray", "8,4");
    path.style.animation = "dash 1s linear infinite";
    g.appendChild(path);

    // Arrow head
    const arrowSize = 8;
    const arrow = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "polygon",
    );
    const arrowPoints = [
      `${endX},${endY}`,
      `${endX - arrowSize},${endY - arrowSize / 2}`,
      `${endX - arrowSize},${endY + arrowSize / 2}`,
    ].join(" ");
    arrow.setAttribute("points", arrowPoints);
    arrow.setAttribute("fill", "#ff3b30");
    g.appendChild(arrow);

    // Start circle
    const startCircle = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "circle",
    );
    startCircle.setAttribute("cx", String(startX));
    startCircle.setAttribute("cy", String(startY));
    startCircle.setAttribute("r", "4");
    startCircle.setAttribute("fill", "#fff");
    startCircle.setAttribute("stroke", "#ff3b30");
    startCircle.setAttribute("stroke-width", "2");
    g.appendChild(startCircle);

    return g;
  };
}

/**
 * Create custom task bar renderer
 * Demonstrates onRenderTask hook with Swiss Brutalist styling
 * - Adds emoji icons based on task color/status
 * - Shows time info in detailed views (hour/day)
 * - Applies brutalist style overrides
 */
function createCustomTaskRenderer(): (ctx: TaskRenderContext) => void {
  return (ctx: TaskRenderContext): void => {
    const { el, task, viewType, isSelected, isDragging, coords } = ctx;

    // 1. Call default render first (progress bar, label, handles, anchors)
    ctx.defaultRender();

    // =================================================================
    // 2. Swiss Brutalist Style Overrides
    // =================================================================
    el.style.borderRadius = "0px";
    el.style.border = "2px solid #000";
    el.style.boxShadow = isDragging
      ? "6px 6px 0px rgba(0,0,0,0.2)"
      : "3px 3px 0px #000";
    el.style.fontFamily = "'Courier New', monospace";
    el.style.fontWeight = "bold";
    el.style.fontSize = "12px";

    // Selected state: Swiss Yellow highlight
    if (isSelected) {
      el.style.backgroundColor = "#FFD700";
      el.style.outline = "2px solid #000";
      el.style.outlineOffset = "2px";
      el.style.zIndex = "10";
    }

    // Flex layout for icon positioning
    el.style.display = "flex";
    el.style.alignItems = "center";
    el.style.padding = "0 6px";

    // =================================================================
    // 3. Add Emoji Icon Based on Task Color
    // =================================================================
    const iconSpan = document.createElement("span");
    iconSpan.className = "task-custom-icon";
    iconSpan.style.cssText =
      "margin-right: 6px; font-size: 14px; line-height: 1; flex-shrink: 0;";

    const color = (task.color || "").toLowerCase();

    if (
      color.includes("ff48") ||
      color.includes("ec48") ||
      color.includes("red")
    ) {
      iconSpan.textContent = "🔥"; // Urgent (orange/red)
    } else if (
      color.includes("00a8") ||
      color.includes("green") ||
      color.includes("10b9")
    ) {
      iconSpan.textContent = "✓"; // Done (green)
    } else if (color.includes("8b5c") || color.includes("purple")) {
      iconSpan.textContent = "⭐"; // Starred (purple)
    } else if (color.includes("ffcc") || color.includes("yellow")) {
      iconSpan.textContent = "⚠"; // Warning (yellow)
    } else {
      iconSpan.textContent = "▪"; // Default
    }

    // Insert icon at beginning
    if (el.firstChild) {
      el.insertBefore(iconSpan, el.firstChild);
    } else {
      el.appendChild(iconSpan);
    }

    // =================================================================
    // 4. View-Responsive Content
    // =================================================================

    // Show time badge in detailed views (hour/day)
    if (viewType === "hour" || viewType === "day") {
      const timeStr = task.start.includes(" ")
        ? task.start.split(" ")[1]?.substring(0, 5)
        : "";

      if (timeStr) {
        const timeBadge = document.createElement("div");
        timeBadge.className = "task-time-badge";
        timeBadge.textContent = timeStr;
        timeBadge.style.cssText = `
          font-size: 10px;
          background: #000;
          color: #fff;
          padding: 1px 4px;
          margin-left: auto;
          border: 1px solid #000;
        `;
        el.appendChild(timeBadge);
      }
    }

    // Simplify display in macro views (year/quarter)
    if (viewType === "year" || viewType === "quarter") {
      if (coords.width < 40) {
        const label = el.querySelector(".gantt__task-label") as HTMLElement;
        if (label) label.style.display = "none";
        iconSpan.style.marginRight = "0";
      }
    }
  };
}

// =============================================================================
// Dynamic Grouping Configuration
// =============================================================================

/**
 * Status display names and colors for dynamic grouping
 */
const statusConfig: Record<string, { name: string; color: string }> = {
  pending: { name: "Pending", color: "#94a3b8" },
  "in-progress": { name: "In Progress", color: "#3b82f6" },
  completed: { name: "Completed", color: "#10b981" },
  delayed: { name: "Delayed", color: "#f43f5e" },
};

/**
 * Priority display names and colors for dynamic grouping
 */
const priorityConfig: Record<string, { name: string; color: string }> = {
  high: { name: "High Priority", color: "#f43f5e" },
  medium: { name: "Medium Priority", color: "#f59e0b" },
  low: { name: "Low Priority", color: "#10b981" },
};

/**
 * Create GroupConfig based on current state
 */
function createGroupingConfig(): GroupConfig | undefined {
  if (state.groupingField === "none") {
    return undefined;
  }

  const baseConfig: GroupConfig = {
    field: state.groupingField,
    ungrouped: {
      show: state.showUngrouped,
      position: state.ungroupedPosition,
      label: "Unassigned",
      color: "#64748b",
    },
  };

  // Add field-specific configuration
  switch (state.groupingField) {
    case "status":
      return {
        ...baseConfig,
        getGroupProps: (groupId) => ({
          name: statusConfig[groupId]?.name ?? groupId,
          color: statusConfig[groupId]?.color,
        }),
        sort: (a, b) => {
          const order = ["in-progress", "pending", "delayed", "completed"];
          return order.indexOf(a.id) - order.indexOf(b.id);
        },
      };

    case "metadata.priority":
      return {
        ...baseConfig,
        ungrouped: {
          ...baseConfig.ungrouped,
          label: "No Priority",
        },
        getGroupProps: (groupId) => ({
          name: priorityConfig[groupId]?.name ?? groupId,
          color: priorityConfig[groupId]?.color,
        }),
        sort: (a, b) => {
          const order = ["high", "medium", "low"];
          return order.indexOf(a.id) - order.indexOf(b.id);
        },
      };

    case "metadata.assignee":
      return {
        ...baseConfig,
        ungrouped: {
          ...baseConfig.ungrouped,
          label: "Unassigned",
        },
        getGroupProps: (groupId, tasks) => ({
          name: groupId,
          // Use task count as visual indicator
          color: tasks.length > 3 ? "#f43f5e" : "#3b82f6",
        }),
      };

    case "group":
      // When grouping by 'group', merge with store groups for names/colors
      return {
        ...baseConfig,
        mergeStoreGroups: true,
        ungrouped: {
          ...baseConfig.ungrouped,
          label: "No Group",
        },
      };

    default:
      return baseConfig;
  }
}

// =============================================================================
// Day Filter
// =============================================================================

function createDayFilter(): TimeFilter | undefined {
  if (
    !state.hideWeekends &&
    !state.highlightHolidays &&
    !state.customDayStyle
  ) {
    return undefined;
  }

  return (date: Date, context): TimeFilterResult | null => {
    // Hide weekends
    if (state.hideWeekends && context.isWeekend) {
      return { hidden: true };
    }

    // Highlight holidays
    if (state.highlightHolidays && isHoliday(date)) {
      return {
        className: "gantt-holiday",
        style: {
          background:
            "repeating-linear-gradient(45deg, #ff3b30, #ff3b30 10px, #fff 10px, #fff 20px)",
        },
        label: "HOLIDAY",
      };
    }

    // Custom day styling - Fridays are special
    if (state.customDayStyle && date.getDay() === 5) {
      return {
        className: "gantt-friday",
        style: {
          background: "rgba(255, 204, 0, 0.3)",
        },
        label: "TGIF",
      };
    }

    return null;
  };
}

// =============================================================================
// Demo Data - Software Development Project
// =============================================================================

function createDemoData(): { tasks: GanttTask[]; groups: TaskGroup[] } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Team members for assignee grouping demo
  const assignees = ["Alice", "Bob", "Charlie", "Diana", "Eve"];

  const groups: TaskGroup[] = [
    { id: "planning", name: "Planning Phase", order: 0, color: "#2b4fff" },
    { id: "design", name: "Design Phase", order: 1, color: "#8b5cf6" },
    {
      id: "development",
      name: "Development Phase",
      order: 2,
      color: "#00a82d",
    },
    { id: "testing", name: "Testing Phase", order: 3, color: "#ff4800" },
    { id: "deployment", name: "Deployment Phase", order: 4, color: "#ffcc00" },
  ];

  const tasks: GanttTask[] = [
    // Planning Phase
    {
      id: "task-1",
      name: "Requirements Gathering",
      start: formatDate(addDays(today, -14)),
      end: formatDate(addDays(today, -10)),
      group: "planning",
      status: "completed",
      progress: 100,
      color: "#2b4fff",
      metadata: { priority: "high", assignee: assignees[0] },
    },
    {
      id: "task-2",
      name: "Stakeholder Interviews",
      start: formatDate(addDays(today, -12)),
      end: formatDate(addDays(today, -8)),
      group: "planning",
      status: "completed",
      progress: 100,
      dependencies: ["task-1"],
      color: "#2b4fff",
      metadata: { priority: "high", assignee: assignees[1] },
    },
    {
      id: "task-3",
      name: "Project Scope Definition",
      start: formatDate(addDays(today, -8)),
      end: formatDate(addDays(today, -5)),
      group: "planning",
      status: "completed",
      progress: 100,
      dependencies: ["task-2"],
      color: "#2b4fff",
      metadata: { priority: "high", assignee: assignees[0] },
    },

    // Design Phase
    {
      id: "task-4",
      name: "UI/UX Wireframes",
      start: formatDate(addDays(today, -5)),
      end: formatDate(addDays(today, -1)),
      group: "design",
      status: "completed",
      progress: 100,
      dependencies: ["task-3"],
      color: "#8b5cf6",
      metadata: { priority: "high", assignee: assignees[2] },
    },
    {
      id: "task-5",
      name: "Database Schema Design",
      start: formatDate(addDays(today, -4)),
      end: formatDate(addDays(today, 0)),
      group: "design",
      status: "in-progress",
      progress: 80,
      dependencies: ["task-3"],
      color: "#8b5cf6",
      metadata: { priority: "medium", assignee: assignees[3] },
    },
    {
      id: "task-6",
      name: "API Architecture",
      start: formatDate(addDays(today, -2)),
      end: formatDate(addDays(today, 2)),
      group: "design",
      status: "in-progress",
      progress: 60,
      dependencies: ["task-5"],
      color: "#8b5cf6",
      metadata: { priority: "high", assignee: assignees[3] },
    },

    // Development Phase
    {
      id: "task-7",
      name: "Backend Core Setup",
      start: formatDate(addDays(today, 1)),
      end: formatDate(addDays(today, 5)),
      group: "development",
      status: "pending",
      progress: 0,
      dependencies: ["task-6"],
      color: "#00a82d",
      metadata: { priority: "high", assignee: assignees[3] },
    },
    {
      id: "task-8",
      name: "Frontend Framework Setup",
      start: formatDate(addDays(today, 2)),
      end: formatDate(addDays(today, 6)),
      group: "development",
      status: "pending",
      progress: 0,
      dependencies: ["task-4"],
      color: "#00a82d",
      metadata: { priority: "medium", assignee: assignees[2] },
    },
    {
      id: "task-9",
      name: "User Authentication Module",
      start: formatDate(addDays(today, 5)),
      end: formatDate(addDays(today, 10)),
      group: "development",
      status: "pending",
      progress: 0,
      dependencies: ["task-7"],
      color: "#00a82d",
      metadata: { priority: "high", assignee: assignees[4] },
    },
    {
      id: "task-10",
      name: "Dashboard Implementation",
      start: formatDate(addDays(today, 6)),
      end: formatDate(addDays(today, 12)),
      group: "development",
      status: "pending",
      progress: 0,
      dependencies: ["task-8"],
      color: "#00a82d",
      metadata: { priority: "medium", assignee: assignees[2] },
    },
    {
      id: "task-11",
      name: "API Integration",
      start: formatDate(addDays(today, 10)),
      end: formatDate(addDays(today, 15)),
      group: "development",
      status: "pending",
      progress: 0,
      dependencies: ["task-9", "task-10"],
      color: "#00a82d",
      metadata: { priority: "medium", assignee: assignees[4] },
    },

    // Testing Phase
    {
      id: "task-12",
      name: "Unit Testing",
      start: formatDate(addDays(today, 12)),
      end: formatDate(addDays(today, 16)),
      group: "testing",
      status: "pending",
      progress: 0,
      dependencies: ["task-9"],
      color: "#ff4800",
      metadata: { priority: "medium", assignee: assignees[1] },
    },
    {
      id: "task-13",
      name: "Integration Testing",
      start: formatDate(addDays(today, 15)),
      end: formatDate(addDays(today, 19)),
      group: "testing",
      status: "pending",
      progress: 0,
      dependencies: ["task-11", "task-12"],
      color: "#ff4800",
      metadata: { priority: "high", assignee: assignees[1] },
    },
    {
      id: "task-14",
      name: "User Acceptance Testing",
      start: formatDate(addDays(today, 19)),
      end: formatDate(addDays(today, 22)),
      group: "testing",
      status: "pending",
      progress: 0,
      dependencies: ["task-13"],
      color: "#ff4800",
      metadata: { priority: "low", assignee: assignees[0] },
    },

    // Deployment Phase
    {
      id: "task-15",
      name: "Staging Deployment",
      start: formatDate(addDays(today, 22)),
      end: formatDate(addDays(today, 24)),
      group: "deployment",
      status: "pending",
      progress: 0,
      dependencies: ["task-14"],
      color: "#ffcc00",
      metadata: { priority: "high", assignee: assignees[4] },
    },
    {
      id: "task-16",
      name: "Production Deployment",
      start: formatDate(addDays(today, 24)),
      end: formatDate(addDays(today, 25)),
      group: "deployment",
      status: "pending",
      progress: 0,
      dependencies: ["task-15"],
      color: "#ffcc00",
      milestone: true,
      metadata: { priority: "high", assignee: assignees[4] },
    },
    {
      id: "task-17",
      name: "Documentation & Handover",
      start: formatDate(addDays(today, 24)),
      end: formatDate(addDays(today, 28)),
      group: "deployment",
      status: "pending",
      progress: 0,
      dependencies: ["task-15"],
      color: "#ffcc00",
      metadata: { priority: "low", assignee: assignees[0] },
    },

    // Tasks without group (for ungrouped demo)
    {
      id: "task-18",
      name: "Team Retrospective",
      start: formatDate(addDays(today, 28)),
      end: formatDate(addDays(today, 29)),
      status: "pending",
      progress: 0,
      color: "#64748b",
      metadata: { priority: "low" }, // No assignee - will be ungrouped
    },
  ];

  return { tasks, groups };
}

// =============================================================================
// Gantt Instance
// =============================================================================

let gantt: Gantt;
let demoData = createDemoData();

function createGanttInstance(): void {
  const container = document.getElementById("app");
  if (!container) return;

  // Destroy previous instance
  if (gantt) {
    gantt.destroy();
  }

  // Clear container
  container.innerHTML = "";

  // Build custom renderers based on state
  const customRenderers: CustomRenderers = {};
  if (state.customSidebar) {
    customRenderers.sidebarRow = createCustomSidebarRenderer();
  }
  if (state.customHeader) {
    customRenderers.sidebarHeader = createCustomHeaderRenderer();
  }
  if (state.customDependencies) {
    customRenderers.dependency = createCustomDependencyRenderer();
  }

  // Build day filter
  const dayFilter = createDayFilter();

  // Build dynamic grouping config
  const groupingConfig = createGroupingConfig();

  // Build onRenderTask hook
  const onRenderTask = state.customTaskRender
    ? createCustomTaskRenderer()
    : undefined;

  gantt = new Gantt("#app", {
    tasks: demoData.tasks,
    groups: demoData.groups,
    grouping: groupingConfig,
    viewPreset: state.viewPreset as any,
    draggable: {
      enabled: state.draggable,
      cascade: state.cascade,
      snapToGrid: state.snapToGrid,
    },
    dependencies: {
      enabled: state.showDependencies,
      lineType: "orthogonal",
      showArrows: true,
    },
    sidebar: state.showSidebar
      ? {
          visible: true,
          width: 280,
          columns: [{ id: "name", header: "Task Name", field: "name" }],
        }
      : false,
    showTodayLine: state.showTodayLine,
    showNonWorkingTime: state.showNonWorkingTime,
    selectable: true,
    customRenderers:
      Object.keys(customRenderers).length > 0 ? customRenderers : undefined,
    dayFilter,
    onRenderTask,

    // Event Callbacks
    onTaskClick: (task) => {
      log(`[Click] ${task.name}`);

      // Scroll to task if enabled
      if (state.clickToScroll) {
        gantt.scrollToTask(task.id);
        log(`[Scroll] Scrolled to task: ${task.name}`);
      }

      updateDisplays();
    },
    onTaskDoubleClick: (task) => {
      log(`[DblClick] ${task.name} - ID: ${task.id}`);
    },
    onTaskContextMenu: (task, x, y) => {
      log(`[ContextMenu] ${task.name} @ (${x}, ${y})`);
    },
    onTaskDrop: (task, newStart, newEnd) => {
      log(
        `[Move] ${task.name} → ${formatDateTime(newStart)} - ${formatDateTime(newEnd)}`,
      );
      updateDisplays();
    },
    onTaskResize: (task, newStart, newEnd) => {
      log(
        `[Resize] ${task.name} → ${formatDateTime(newStart)} - ${formatDateTime(newEnd)}`,
      );
      updateDisplays();
    },
    onViewChange: (preset: ViewPreset) => {
      log(`[View] Changed to ${preset.type}`);
      state.viewPreset = preset.type;
      updateViewButtons();
      updateDisplays();
    },
    onGroupToggle: (group, collapsed) => {
      log(`[Group] ${group.name} ${collapsed ? "collapsed" : "expanded"}`);
    },
  });

  // Scroll to today after creation
  setTimeout(() => {
    gantt.scrollToToday();
  }, 100);

  updateDisplays();
}

// =============================================================================
// UI Control Functions
// =============================================================================

// View preset control
(window as any).setView = (preset: string) => {
  state.viewPreset = preset;
  gantt.setViewPreset(preset);
  updateViewButtons();
  updateDisplays();
  log(`[Config] View preset: ${preset.toUpperCase()}`);
};

function updateViewButtons(): void {
  const presets = ["hour", "day", "week", "month", "quarter", "year"];
  presets.forEach((p) => {
    const btn = document.getElementById(`btn-${p}`);
    if (btn) {
      btn.classList.toggle("active", p === state.viewPreset);
    }
  });
}

// Navigation
(window as any).navigate = (direction: "prev" | "next" | "today") => {
  switch (direction) {
    case "today":
      gantt.scrollToToday();
      log("[Navigate] Jumped to today");
      break;
    case "prev":
    case "next":
      // For now, scroll to today - can be extended with custom navigation
      log(`[Navigate] ${direction === "prev" ? "Previous" : "Next"} period`);
      break;
  }
};

// Display options
(window as any).toggleOption = (option: string) => {
  const checkbox = document.getElementById(
    `check-${getCheckboxId(option)}`,
  ) as HTMLInputElement;
  const checked = checkbox?.checked ?? false;

  switch (option) {
    case "sidebar":
      state.showSidebar = checked;
      createGanttInstance();
      break;
    case "dependencies":
      state.showDependencies = checked;
      createGanttInstance();
      break;
    case "todayLine":
      state.showTodayLine = checked;
      createGanttInstance();
      break;
    case "nonWorkingTime":
      state.showNonWorkingTime = checked;
      createGanttInstance();
      break;
    case "draggable":
      state.draggable = checked;
      createGanttInstance();
      break;
    case "snapToGrid":
      state.snapToGrid = checked;
      createGanttInstance();
      break;
    case "cascade":
      state.cascade = checked;
      createGanttInstance();
      break;
    // Custom Renderers
    case "customSidebar":
      state.customSidebar = checked;
      createGanttInstance();
      break;
    case "customHeader":
      state.customHeader = checked;
      createGanttInstance();
      break;
    case "customDependencies":
      state.customDependencies = checked;
      createGanttInstance();
      break;
    case "customTaskRender":
      state.customTaskRender = checked;
      createGanttInstance();
      break;
    case "clickToScroll":
      state.clickToScroll = checked;
      // No need to recreate instance, just update state
      break;
    // Time Filter
    case "hideWeekends":
      state.hideWeekends = checked;
      createGanttInstance();
      break;
    case "highlightHolidays":
      state.highlightHolidays = checked;
      createGanttInstance();
      break;
    case "customDayStyle":
      state.customDayStyle = checked;
      createGanttInstance();
      break;
  }

  log(`[Config] ${option}: ${checked ? "ON" : "OFF"}`);
  updateDisplays();
};

function getCheckboxId(option: string): string {
  const map: Record<string, string> = {
    sidebar: "sidebar",
    dependencies: "deps",
    todayLine: "today",
    nonWorkingTime: "weekends",
    draggable: "drag",
    snapToGrid: "snap",
    cascade: "cascade",
    // Custom Renderers
    customSidebar: "custom-sidebar",
    customHeader: "custom-header",
    customDependencies: "custom-deps",
    customTaskRender: "custom-task",
    clickToScroll: "click-scroll",
    // Time Filter
    hideWeekends: "hide-weekends",
    highlightHolidays: "highlight-holidays",
    customDayStyle: "custom-day-style",
  };
  return map[option] || option;
}

// Dynamic Grouping control
(window as any).updateGrouping = () => {
  const fieldSelect = document.getElementById(
    "select-grouping",
  ) as HTMLSelectElement;
  const showUngroupedCheck = document.getElementById(
    "check-show-ungrouped",
  ) as HTMLInputElement;
  const positionSelect = document.getElementById(
    "select-ungrouped-pos",
  ) as HTMLSelectElement;

  state.groupingField = fieldSelect?.value ?? "none";
  state.showUngrouped = showUngroupedCheck?.checked ?? true;
  state.ungroupedPosition = (positionSelect?.value as "start" | "end") ?? "end";

  // Recreate the Gantt instance with new grouping config
  createGanttInstance();

  log(
    `[Grouping] Field: ${state.groupingField}, Show Ungrouped: ${state.showUngrouped}, Position: ${state.ungroupedPosition}`,
  );
  updateDisplays();
};

// Group actions
(window as any).groupAction = (action: "expand" | "collapse") => {
  const groups = gantt.getGroups();
  groups.forEach((group) => {
    if (action === "collapse" && !group.collapsed) {
      gantt.toggleGroup(group.id);
    } else if (action === "expand" && group.collapsed) {
      gantt.toggleGroup(group.id);
    }
  });
  log(`[Groups] ${action === "expand" ? "Expanded" : "Collapsed"} all groups`);
};

// Data actions
let taskCounter = 100;

(window as any).addRandomTask = () => {
  const today = new Date();
  const startOffset = Math.floor(Math.random() * 14) - 7;
  const duration = Math.floor(Math.random() * 5) + 2;

  const startDate = addDays(today, startOffset);
  const endDate = addDays(startDate, duration);

  const groups = gantt.getGroups();
  const randomGroup = groups[Math.floor(Math.random() * groups.length)];

  const statuses: Array<"pending" | "in-progress" | "completed"> = [
    "pending",
    "in-progress",
    "completed",
  ];
  const randomStatus = statuses[Math.floor(Math.random() * statuses.length)];

  const colors = ["#2b4fff", "#8b5cf6", "#00a82d", "#ff4800", "#ffcc00"];
  const randomColor = colors[Math.floor(Math.random() * colors.length)];

  const taskNames = [
    "Code Review",
    "Bug Fix",
    "Feature Implementation",
    "Performance Optimization",
    "Security Audit",
    "Documentation Update",
    "Refactoring",
    "API Development",
  ];
  const randomName = taskNames[Math.floor(Math.random() * taskNames.length)];

  const newTask: GanttTask = {
    id: `task-new-${++taskCounter}`,
    name: `${randomName} #${taskCounter}`,
    start: formatDate(startDate),
    end: formatDate(endDate),
    group: randomGroup?.id,
    status: randomStatus,
    progress:
      randomStatus === "completed" ? 100 : Math.floor(Math.random() * 80),
    color: randomColor,
  };

  gantt.addTask(newTask);
  log(`[Task] Added: ${newTask.name}`);
  updateDisplays();
};

(window as any).clearAllTasks = () => {
  gantt.setTasks([]);
  log("[Tasks] Cleared all tasks");
  updateDisplays();
};

(window as any).resetDemo = () => {
  demoData = createDemoData();
  createGanttInstance();
  log("[Demo] Reset to initial data");
};

// =============================================================================
// Logging & Display
// =============================================================================

function log(message: string): void {
  const logEl = document.getElementById("event-log");
  if (!logEl) return;

  const timestamp = new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const entry = document.createElement("div");
  entry.className = "log-entry";
  entry.innerHTML = `<span class="log-time">[${timestamp}]</span>${message}`;

  // Insert at top
  logEl.insertBefore(entry, logEl.firstChild);

  // Limit entries
  while (logEl.children.length > 50) {
    logEl.removeChild(logEl.lastChild!);
  }
}

(window as any).clearLog = () => {
  const logEl = document.getElementById("event-log");
  if (logEl) {
    logEl.innerHTML =
      '<div class="log-entry"><span class="log-time">[--:--:--]</span>Log cleared</div>';
  }
};

// Tab switching
let currentTab: "config" | "tasks" = "config";

(window as any).switchTab = (tab: "config" | "tasks") => {
  currentTab = tab;

  document.querySelectorAll(".panel-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-tab") === tab);
  });

  const configDisplay = document.getElementById("config-display");
  const tasksDisplay = document.getElementById("tasks-display");

  if (configDisplay && tasksDisplay) {
    configDisplay.style.display = tab === "config" ? "block" : "none";
    tasksDisplay.style.display = tab === "tasks" ? "block" : "none";
  }

  updateDisplays();
};

(window as any).copyCurrentTab = () => {
  const display =
    currentTab === "config"
      ? document.getElementById("config-display")
      : document.getElementById("tasks-display");

  if (display) {
    navigator.clipboard.writeText(display.textContent || "").then(() => {
      log(`[Clipboard] ${currentTab === "config" ? "Config" : "Tasks"} copied`);
    });
  }
};

function updateDisplays(): void {
  // Update config display
  const configEl = document.getElementById("config-display");
  if (configEl) {
    const displayConfig = {
      viewPreset: state.viewPreset,
      display: {
        sidebar: state.showSidebar,
        dependencies: state.showDependencies,
        todayLine: state.showTodayLine,
        nonWorkingTime: state.showNonWorkingTime,
      },
      interaction: {
        draggable: state.draggable,
        snapToGrid: state.snapToGrid,
        cascade: state.cascade,
      },
      customRenderers: {
        sidebar: state.customSidebar,
        header: state.customHeader,
        dependencies: state.customDependencies,
        taskBar: state.customTaskRender,
        clickToScroll: state.clickToScroll,
      },
      timeFilter: {
        hideWeekends: state.hideWeekends,
        highlightHolidays: state.highlightHolidays,
        customDayStyle: state.customDayStyle,
      },
      dynamicGrouping: {
        enabled: state.groupingField !== "none",
        field: state.groupingField,
        showUngrouped: state.showUngrouped,
        ungroupedPosition: state.ungroupedPosition,
      },
      taskCount: gantt?.getTasks().length ?? 0,
      groupCount: gantt?.getGroups().length ?? 0,
    };
    configEl.textContent = JSON.stringify(displayConfig, null, 2);
  }

  // Update tasks display
  const tasksEl = document.getElementById("tasks-display");
  if (tasksEl && gantt) {
    const tasks = gantt.getTasks();
    tasksEl.textContent = JSON.stringify(tasks, null, 2);
  }
}

// =============================================================================
// Helper Functions
// =============================================================================

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateTime(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

// =============================================================================
// Initialize
// =============================================================================

document.addEventListener("DOMContentLoaded", () => {
  createGanttInstance();
  updateViewButtons();
  log("Gantt chart initialized");
  log(
    `Loaded ${demoData.tasks.length} tasks in ${demoData.groups.length} groups`,
  );
  log("New features: Custom Renderers, Time Filter, Click to Scroll");
});
