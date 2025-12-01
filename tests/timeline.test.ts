/**
 * Timeline and TimeAxis tests
 *
 * Tests for the fixed issues:
 * - TimeAxis width calculation using tickInterval (not MS_PER_DAY)
 * - Grid snapping using tickInterval for different view presets
 */
import { describe, it, expect, beforeEach } from "vitest";
import { TimeAxis } from "../src/timeline/TimeAxis";
import { NativeDateAdapter } from "../src/adapters/NativeDateAdapter";
import {
  VIEW_PRESETS,
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_WEEK,
} from "../src/timeline/ViewPreset";
import type { TimeRange, ViewPreset } from "../src/types";

describe("TimeAxis", () => {
  let adapter: NativeDateAdapter;

  beforeEach(() => {
    adapter = new NativeDateAdapter();
  });

  /**
   * Helper to create a time range
   */
  function createTimeRange(startStr: string, endStr: string): TimeRange {
    const start = new Date(startStr);
    const end = new Date(endStr);
    return {
      start,
      end,
      duration: end.getTime() - start.getTime(),
    };
  }

  describe("calculateTotalWidth (tickInterval fix)", () => {
    it("should calculate correct width for day preset", () => {
      // 14 days range with day preset
      const timeRange = createTimeRange("2024-01-01", "2024-01-15");
      const timeAxis = new TimeAxis(adapter, timeRange, VIEW_PRESETS.day);

      // 14 days * 50px (day preset columnWidth) = 700px
      const expectedWidth = 14 * VIEW_PRESETS.day.columnWidth;
      expect(timeAxis.getTotalWidth()).toBe(expectedWidth);
    });

    it("should calculate correct width for week preset", () => {
      // 14 days = 2 weeks, with week preset
      const timeRange = createTimeRange("2024-01-01", "2024-01-15");
      const timeAxis = new TimeAxis(adapter, timeRange, VIEW_PRESETS.week);

      // 2 weeks * 100px (week preset columnWidth) = 200px
      const expectedTicks = Math.ceil(timeRange.duration / MS_PER_WEEK);
      const expectedWidth = expectedTicks * VIEW_PRESETS.week.columnWidth;
      expect(timeAxis.getTotalWidth()).toBe(expectedWidth);
    });

    it("should calculate correct width for hour preset", () => {
      // 24 hours range with hour preset
      const timeRange = createTimeRange(
        "2024-01-01T00:00:00",
        "2024-01-02T00:00:00",
      );
      const timeAxis = new TimeAxis(adapter, timeRange, VIEW_PRESETS.hour);

      // 24 hours * 60px (hour preset columnWidth) = 1440px
      const expectedTicks = Math.ceil(timeRange.duration / MS_PER_HOUR);
      const expectedWidth = expectedTicks * VIEW_PRESETS.hour.columnWidth;
      expect(timeAxis.getTotalWidth()).toBe(expectedWidth);
    });

    it("should not use MS_PER_DAY for week view (regression test)", () => {
      // This test ensures the bug is fixed:
      // Previously, week view would show 14 columns for 14 days
      // Now it should show 2 columns for 2 weeks
      const timeRange = createTimeRange("2024-01-01", "2024-01-15");
      const timeAxis = new TimeAxis(adapter, timeRange, VIEW_PRESETS.week);

      // Bug: 14 days * 100px = 1400px (WRONG)
      // Fixed: 2 weeks * 100px = 200px (CORRECT)
      const buggyWidth = 14 * VIEW_PRESETS.week.columnWidth;
      expect(timeAxis.getTotalWidth()).not.toBe(buggyWidth);
    });

    it("should guard against zero duration", () => {
      // Same start and end date
      const timeRange = createTimeRange("2024-01-01", "2024-01-01");
      const timeAxis = new TimeAxis(adapter, timeRange, VIEW_PRESETS.day);

      // Should return at least one column width, not zero
      expect(timeAxis.getTotalWidth()).toBeGreaterThan(0);
      expect(timeAxis.getTotalWidth()).toBe(VIEW_PRESETS.day.columnWidth);
    });
  });

  describe("snapToGrid (tickInterval fix)", () => {
    it("should snap to grid based on tickInterval for day preset", () => {
      const timeRange = createTimeRange("2024-01-01", "2024-01-31");
      const timeAxis = new TimeAxis(adapter, timeRange, VIEW_PRESETS.day);

      // Get position for Jan 15, 12:00 (mid-day)
      const midDayX = timeAxis.dateToPixel(new Date("2024-01-15T12:00:00"));
      const snappedX = timeAxis.snapToGrid(midDayX);

      // Should snap to nearest tick (day boundary relative to timeline start)
      // The snapped position should be at a column boundary
      const startX = timeAxis.dateToPixel(timeRange.start);
      const offsetFromStart = snappedX - startX;
      const columnWidth = VIEW_PRESETS.day.columnWidth;

      // Offset should be at a column boundary (within floating point tolerance)
      expect(Math.abs(offsetFromStart % columnWidth)).toBeLessThan(1);
    });

    it("should snap to hour boundaries for hour preset", () => {
      const timeRange = createTimeRange(
        "2024-01-01T00:00:00",
        "2024-01-02T00:00:00",
      );
      const timeAxis = new TimeAxis(adapter, timeRange, VIEW_PRESETS.hour);

      // Get position for 12:30 (mid-hour)
      const midHourX = timeAxis.dateToPixel(new Date("2024-01-01T12:30:00"));
      const snappedX = timeAxis.snapToGrid(midHourX);

      // Should snap to nearest hour boundary
      const snappedDate = timeAxis.pixelToDate(snappedX);
      expect(snappedDate.getMinutes()).toBe(0);
    });

    it("should snap to grid boundaries for week preset", () => {
      const timeRange = createTimeRange("2024-01-01", "2024-02-01");
      const timeAxis = new TimeAxis(adapter, timeRange, VIEW_PRESETS.week);

      // Get position for a mid-week date
      const midWeekX = timeAxis.dateToPixel(new Date("2024-01-10"));
      const snappedX = timeAxis.snapToGrid(midWeekX);

      // Snapped X should be different from original (moved to grid)
      expect(snappedX).not.toBe(midWeekX);

      // The snap should move to the nearest week tick
      // Test that snapping twice gives the same result (idempotent)
      const doubleSnappedX = timeAxis.snapToGrid(snappedX);
      expect(Math.abs(doubleSnappedX - snappedX)).toBeLessThan(1);
    });

    it("should not force midnight for non-day presets (regression test)", () => {
      // This test ensures the bug is fixed:
      // Previously, hour view would snap to midnight (setHours(0,0,0,0))
      // Now it should snap to nearest hour
      const timeRange = createTimeRange(
        "2024-01-01T00:00:00",
        "2024-01-02T00:00:00",
      );
      const timeAxis = new TimeAxis(adapter, timeRange, VIEW_PRESETS.hour);

      // Position for 14:45
      const x = timeAxis.dateToPixel(new Date("2024-01-01T14:45:00"));
      const snappedX = timeAxis.snapToGrid(x);
      const snappedDate = timeAxis.pixelToDate(snappedX);

      // Should snap to 15:00, not 00:00
      expect(snappedDate.getHours()).toBe(15);
    });
  });

  describe("dateToPixel and pixelToDate", () => {
    it("should be reversible", () => {
      const timeRange = createTimeRange("2024-01-01", "2024-01-31");
      const timeAxis = new TimeAxis(adapter, timeRange, VIEW_PRESETS.day);

      const originalDate = new Date("2024-01-15T12:00:00");
      const x = timeAxis.dateToPixel(originalDate);
      const recoveredDate = timeAxis.pixelToDate(x);

      // Should be within a few milliseconds
      expect(
        Math.abs(recoveredDate.getTime() - originalDate.getTime()),
      ).toBeLessThan(1000);
    });

    it("should handle string dates", () => {
      const timeRange = createTimeRange("2024-01-01", "2024-01-31");
      const timeAxis = new TimeAxis(adapter, timeRange, VIEW_PRESETS.day);

      const x1 = timeAxis.dateToPixel("2024-01-15");
      const x2 = timeAxis.dateToPixel(new Date("2024-01-15"));

      // String and Date should produce same result
      expect(Math.abs(x1 - x2)).toBeLessThan(1);
    });
  });

  describe("setPreset", () => {
    it("should recalculate total width when preset changes", () => {
      const timeRange = createTimeRange("2024-01-01", "2024-01-15");
      const timeAxis = new TimeAxis(adapter, timeRange, VIEW_PRESETS.day);

      const dayWidth = timeAxis.getTotalWidth();

      // Change to week preset
      timeAxis.setPreset(VIEW_PRESETS.week);
      const weekWidth = timeAxis.getTotalWidth();

      // Week width should be different (2 columns * 100px vs 14 columns * 50px)
      expect(weekWidth).not.toBe(dayWidth);
    });
  });
});
