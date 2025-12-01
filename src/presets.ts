/**
 * Preset utilities for quick Gantt chart setup
 *
 * These factory functions provide convenient ways to create
 * pre-configured Gantt charts for common use cases.
 */
import type { GanttConfig, GanttTask, TaskGroup } from "./types";
import { Gantt, type GanttOptions } from "./Gantt";
import { GanttEngine } from "./core/GanttEngine";

/**
 * Create a standard Gantt chart with default settings
 *
 * @param containerSelector - CSS selector or HTMLElement
 * @param config - Configuration options
 * @returns Configured Gantt instance
 *
 * @example
 * ```typescript
 * import { createGantt } from '@taskgenius/gantt';
 * import '@taskgenius/gantt/styles.css';
 *
 * const gantt = createGantt('#app', {
 *   tasks: [...],
 * });
 * ```
 */
export function createGantt(
  containerSelector: string | HTMLElement,
  config: GanttOptions = {},
): Gantt {
  return new Gantt(containerSelector, config);
}

/**
 * Create a headless Gantt engine (no DOM rendering)
 *
 * Use this when you want to handle rendering yourself,
 * or when integrating with React/Svelte/Vue.
 *
 * @param config - Configuration options
 * @returns GanttEngine instance
 *
 * @example React integration
 * ```typescript
 * import { createHeadlessGantt } from '@taskgenius/gantt';
 *
 * function GanttChart({ tasks }) {
 *   const engineRef = useRef(createHeadlessGantt({ tasks }));
 *
 *   // Subscribe to engine events
 *   useEffect(() => {
 *     return engineRef.current.on('task:update', () => {
 *       forceUpdate();
 *     });
 *   }, []);
 *
 *   // Render using engine data
 *   const coords = engineRef.current.getAllTaskCoordinates();
 *   // ...
 * }
 * ```
 */
export function createHeadlessGantt<T = Date>(
  config: GanttConfig = {},
): GanttEngine<T> {
  return new GanttEngine<T>(config);
}

/**
 * Create a Gantt chart with day view preset
 *
 * @param containerSelector - CSS selector or HTMLElement
 * @param config - Configuration options
 * @returns Configured Gantt instance
 */
export function createDayGantt(
  containerSelector: string | HTMLElement,
  config: GanttOptions = {},
): Gantt {
  return new Gantt(containerSelector, {
    ...config,
    viewPreset: "day",
  });
}

/**
 * Create a Gantt chart with week view preset
 *
 * @param containerSelector - CSS selector or HTMLElement
 * @param config - Configuration options
 * @returns Configured Gantt instance
 */
export function createWeekGantt(
  containerSelector: string | HTMLElement,
  config: GanttOptions = {},
): Gantt {
  return new Gantt(containerSelector, {
    ...config,
    viewPreset: "week",
  });
}

/**
 * Create a Gantt chart with month view preset
 *
 * @param containerSelector - CSS selector or HTMLElement
 * @param config - Configuration options
 * @returns Configured Gantt instance
 */
export function createMonthGantt(
  containerSelector: string | HTMLElement,
  config: GanttOptions = {},
): Gantt {
  return new Gantt(containerSelector, {
    ...config,
    viewPreset: "month",
  });
}

/**
 * Create a read-only Gantt chart (no drag/resize)
 *
 * @param containerSelector - CSS selector or HTMLElement
 * @param config - Configuration options
 * @returns Configured Gantt instance
 */
export function createReadOnlyGantt(
  containerSelector: string | HTMLElement,
  config: GanttOptions = {},
): Gantt {
  return new Gantt(containerSelector, {
    ...config,
    draggable: false,
    selectable: false,
  });
}

/**
 * Create a minimal Gantt chart (no sidebar, no dependencies)
 *
 * @param containerSelector - CSS selector or HTMLElement
 * @param config - Configuration options
 * @returns Configured Gantt instance
 */
export function createMinimalGantt(
  containerSelector: string | HTMLElement,
  config: GanttOptions = {},
): Gantt {
  return new Gantt(containerSelector, {
    ...config,
    sidebar: false,
    dependencies: false,
    showTodayLine: false,
  });
}

// =============================================================================
// Demo Data Generators
// =============================================================================

/**
 * Generate sample tasks for demo/testing purposes
 *
 * @param count - Number of tasks to generate
 * @param startDate - Starting date for tasks
 * @returns Array of sample tasks
 *
 * @example
 * ```typescript
 * import { createGantt, generateSampleTasks } from '@taskgenius/gantt';
 *
 * const gantt = createGantt('#app', {
 *   tasks: generateSampleTasks(10),
 * });
 * ```
 */
export function generateSampleTasks(
  count: number = 10,
  startDate?: Date,
): GanttTask[] {
  const tasks: GanttTask[] = [];
  const start = startDate || new Date();
  start.setHours(0, 0, 0, 0);

  const statuses: Array<"pending" | "in-progress" | "completed" | "delayed"> = [
    "pending",
    "in-progress",
    "completed",
    "delayed",
  ];

  const names = [
    "需求分析",
    "系统设计",
    "数据库设计",
    "前端开发",
    "后端开发",
    "API开发",
    "单元测试",
    "集成测试",
    "性能优化",
    "部署上线",
    "文档编写",
    "代码审查",
    "Bug修复",
    "用户培训",
    "项目验收",
  ];

  let currentDate = new Date(start);

  for (let i = 0; i < count; i++) {
    const duration = Math.floor(Math.random() * 5) + 2; // 2-7 days
    const endDate = new Date(currentDate);
    endDate.setDate(endDate.getDate() + duration);

    const status =
      statuses[Math.floor(Math.random() * statuses.length)] || "pending";
    const task: GanttTask = {
      id: `task-${i + 1}`,
      name: names[i % names.length] || `任务 ${i + 1}`,
      start: formatDate(currentDate),
      end: formatDate(endDate),
      progress: Math.floor(Math.random() * 100),
      status,
      dependencies: i > 0 && Math.random() > 0.5 ? [`task-${i}`] : [],
    };

    tasks.push(task);

    // Advance current date with some gap
    currentDate = new Date(endDate);
    currentDate.setDate(currentDate.getDate() + Math.floor(Math.random() * 3));
  }

  return tasks;
}

/**
 * Generate sample groups for demo/testing purposes
 *
 * @param count - Number of groups to generate
 * @returns Array of sample groups
 */
export function generateSampleGroups(count: number = 3): TaskGroup[] {
  const groups: TaskGroup[] = [];
  const names = [
    "阶段一: 规划",
    "阶段二: 设计",
    "阶段三: 开发",
    "阶段四: 测试",
    "阶段五: 部署",
  ];

  for (let i = 0; i < count; i++) {
    groups.push({
      id: `group-${i + 1}`,
      name: names[i] || `阶段 ${i + 1}`,
      order: i,
    });
  }

  return groups;
}

/**
 * Generate sample tasks organized into groups
 *
 * @param tasksPerGroup - Number of tasks per group
 * @param groupCount - Number of groups
 * @returns Object with tasks and groups arrays
 */
export function generateGroupedSampleData(
  tasksPerGroup: number = 3,
  groupCount: number = 3,
): { tasks: GanttTask[]; groups: TaskGroup[] } {
  const groups = generateSampleGroups(groupCount);
  const tasks: GanttTask[] = [];

  let currentDate = new Date();
  currentDate.setHours(0, 0, 0, 0);

  for (let g = 0; g < groupCount; g++) {
    const group = groups[g]!;
    let prevTaskId: string | null = null;

    for (let t = 0; t < tasksPerGroup; t++) {
      const duration = Math.floor(Math.random() * 4) + 2;
      const endDate = new Date(currentDate);
      endDate.setDate(endDate.getDate() + duration);

      const taskId = `task-${g * tasksPerGroup + t + 1}`;

      tasks.push({
        id: taskId,
        name: `${group.name} - 任务 ${t + 1}`,
        start: formatDate(currentDate),
        end: formatDate(endDate),
        group: group.id,
        progress: Math.floor(Math.random() * 100),
        status:
          t === 0
            ? "completed"
            : t === tasksPerGroup - 1
              ? "pending"
              : "in-progress",
        dependencies: prevTaskId ? [prevTaskId] : [],
      });

      prevTaskId = taskId;
      currentDate = new Date(endDate);
      currentDate.setDate(currentDate.getDate() + 1);
    }

    // Add gap between groups
    currentDate.setDate(currentDate.getDate() + 2);
  }

  return { tasks, groups };
}

// =============================================================================
// Helper Functions
// =============================================================================

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
