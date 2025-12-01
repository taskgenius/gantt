/**
 * @taskgenius/gantt Demo - Main Entry Point
 *
 * A comprehensive demo showcasing the Gantt chart library features
 * with a Swiss Brutalist design aesthetic.
 */
import {
  Gantt,
  generateGroupedSampleData,
  type GanttTask,
  type TaskGroup,
  type ViewPreset,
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
};

// =============================================================================
// Demo Data - Software Development Project
// =============================================================================

function createDemoData(): { tasks: GanttTask[]; groups: TaskGroup[] } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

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

  gantt = new Gantt("#app", {
    tasks: demoData.tasks,
    groups: demoData.groups,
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

    // Event Callbacks
    onTaskClick: (task) => {
      log(`[Click] ${task.name}`);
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
  };
  return map[option] || option;
}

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
});
