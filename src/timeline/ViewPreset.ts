/**
 * ViewPreset - Predefined view configurations for different zoom levels
 */
import type { ViewPreset, ViewPresetType } from "../types";

/**
 * Milliseconds per time unit
 */
export const MS_PER_MINUTE = 60 * 1000;
export const MS_PER_HOUR = 60 * MS_PER_MINUTE;
export const MS_PER_DAY = 24 * MS_PER_HOUR;
export const MS_PER_WEEK = 7 * MS_PER_DAY;

/**
 * Default view presets for common zoom levels
 */
export const VIEW_PRESETS: Record<ViewPresetType, ViewPreset> = {
  hour: {
    type: "hour",
    columnWidth: 60,
    tickInterval: MS_PER_HOUR,
    headerFormats: {
      primary: "yyyy-MM-dd",
      secondary: "HH:mm",
    },
    label: "小时",
  },

  day: {
    type: "day",
    columnWidth: 50,
    tickInterval: MS_PER_DAY,
    headerFormats: {
      primary: "yyyy年 M月",
      secondary: "d E",
    },
    label: "日",
  },

  week: {
    type: "week",
    columnWidth: 100,
    tickInterval: MS_PER_WEEK,
    headerFormats: {
      primary: "yyyy年 M月",
      secondary: "第W周",
    },
    label: "周",
  },

  month: {
    type: "month",
    columnWidth: 80,
    tickInterval: MS_PER_DAY * 30, // Approximate
    headerFormats: {
      primary: "yyyy年",
      secondary: "M月",
    },
    label: "月",
  },

  quarter: {
    type: "quarter",
    columnWidth: 120,
    tickInterval: MS_PER_DAY * 90, // Approximate
    headerFormats: {
      primary: "yyyy年",
      secondary: "Q季度",
    },
    label: "季度",
  },

  year: {
    type: "year",
    columnWidth: 150,
    tickInterval: MS_PER_DAY * 365, // Approximate
    headerFormats: {
      primary: "yyyy年",
      secondary: "",
    },
    label: "年",
  },
};

/**
 * Get a view preset by type
 *
 * @param type - Preset type or custom preset object
 * @returns ViewPreset configuration
 */
export function getViewPreset(type: ViewPresetType | ViewPreset): ViewPreset {
  if (typeof type === "string") {
    return VIEW_PRESETS[type];
  }
  return type;
}

/**
 * Get all available preset types
 *
 * @returns Array of preset type strings
 */
export function getAvailablePresets(): ViewPresetType[] {
  return Object.keys(VIEW_PRESETS) as ViewPresetType[];
}

/**
 * Create a custom view preset
 *
 * @param base - Base preset type to extend
 * @param overrides - Properties to override
 * @returns Custom ViewPreset
 */
export function createCustomPreset(
  base: ViewPresetType,
  overrides: Partial<Omit<ViewPreset, "type">>,
): ViewPreset {
  const basePreset = VIEW_PRESETS[base];
  return {
    ...basePreset,
    ...overrides,
    headerFormats: {
      ...basePreset.headerFormats,
      ...overrides.headerFormats,
    },
  };
}
