/**
 * Default configuration constants
 */
import type {
  ThemeConfig,
  DraggableConfig,
  DependencyConfig,
  SidebarConfig,
} from "../types";

/**
 * Default theme configuration
 */
export const DEFAULT_THEME: Required<ThemeConfig> & {
  fontSize: Required<NonNullable<ThemeConfig["fontSize"]>>;
  statusColors: Required<NonNullable<ThemeConfig["statusColors"]>>;
} = {
  primaryColor: "#3b82f6",
  rowHeight: 48,
  groupHeaderHeight: 36,
  taskBarHeight: 28,
  fontSize: {
    header: "14px",
    task: "12px",
    sidebar: "13px",
  },
  statusColors: {
    pending: "#94a3b8",
    "in-progress": "#3b82f6",
    completed: "#10b981",
    delayed: "#f43f5e",
  },
};

/**
 * Default draggable configuration
 */
export const DEFAULT_DRAGGABLE: Required<DraggableConfig> = {
  enabled: true,
  cascade: true,
  snapToGrid: true,
  constrainToView: false,
  minDuration: 1,
};

/**
 * Default dependency configuration
 */
export const DEFAULT_DEPENDENCY: Required<DependencyConfig> = {
  enabled: true,
  lineType: "bezier",
  color: "#cbd5e1",
  strokeWidth: 2,
  showArrows: true,
};

/**
 * Default sidebar configuration
 */
export const DEFAULT_SIDEBAR: Required<SidebarConfig> = {
  width: 320,
  visible: true,
  columns: [
    { id: "name", header: "任务名称", field: "name" },
    { id: "status", header: "状态", field: "status", width: 80 },
  ],
  showAddButton: true,
  addButtonLabel: "+ Add Task",
};

/**
 * Date format strings
 */
export const DATE_FORMATS = {
  date: "yyyy-MM-dd",
  dateTime: "yyyy-MM-dd HH:mm",
  time: "HH:mm",
  monthHeader: "yyyy年 M月",
  dayHeader: "yyyy年M月d日",
} as const;

/**
 * Default row height in pixels
 */
export const DEFAULT_ROW_HEIGHT = 48;

/**
 * Default header height in pixels
 */
export const DEFAULT_HEADER_HEIGHT = 40;

/**
 * Default complete configuration object
 */
export const DEFAULT_CONFIG = {
  theme: DEFAULT_THEME,
  draggable: DEFAULT_DRAGGABLE,
  dependencies: DEFAULT_DEPENDENCY,
  sidebar: DEFAULT_SIDEBAR,
  selectable: true,
  showTodayLine: true,
  showNonWorkingTime: false,
} as const;
