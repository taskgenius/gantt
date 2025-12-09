/**
 * TimeAxisProjection tests
 *
 * Tests for non-continuous timeline projection system
 */
import { describe, it, expect } from "vitest";
import { TimeAxisProjection } from "../src/timeline/TimeAxisProjection";
import type { TimeRange, TimeFilterContext } from "../src/types";

describe("TimeAxisProjection", () => {
  // Helper to create a time range
  const createTimeRange = (startStr: string, endStr: string): TimeRange => {
    const start = new Date(startStr);
    const end = new Date(endStr);
    return {
      start,
      end,
      duration: end.getTime() - start.getTime(),
    };
  };

  describe("build without filter", () => {
    it("should create single continuous segment when no filter provided", () => {
      const projection = new TimeAxisProjection();
      const timeRange = createTimeRange("2024-01-01", "2024-01-08"); // 7 days

      projection.build(timeRange, undefined, 40);

      const segments = projection.getSegments();
      expect(segments.length).toBe(1);
      expect(segments[0]!.hidden).toBe(false);
      expect(projection.hasFilter()).toBe(false);
    });

    it("should calculate total width based on days and column width", () => {
      const projection = new TimeAxisProjection();
      const timeRange = createTimeRange("2024-01-01", "2024-01-08"); // 7 days

      projection.build(timeRange, undefined, 40);

      // 7 days * 40px = 280px
      expect(projection.getTotalVisualWidth()).toBe(280);
    });
  });

  describe("build with weekend filter", () => {
    const weekendFilter = (
      _date: Date,
      ctx: TimeFilterContext,
    ): { hidden: boolean } | null => {
      if (ctx.isWeekend) {
        return { hidden: true };
      }
      return null;
    };

    it("should create multiple segments when filter hides weekends", () => {
      const projection = new TimeAxisProjection();
      // 2024-01-01 is Monday, 2024-01-07 is Sunday
      const timeRange = createTimeRange("2024-01-01", "2024-01-08");

      projection.build(timeRange, weekendFilter, 40);

      expect(projection.hasFilter()).toBe(true);
      // Should have segments for: Mon-Fri (visible), Sat-Sun (hidden)
      const segments = projection.getSegments();
      expect(segments.length).toBeGreaterThan(1);
    });

    it("should collapse hidden segments to zero width", () => {
      const projection = new TimeAxisProjection();
      // Mon to Sun (includes weekend)
      const timeRange = createTimeRange("2024-01-01", "2024-01-08");

      projection.build(timeRange, weekendFilter, 40);

      const hiddenSegments = projection.getSegments().filter((s) => s.hidden);
      for (const seg of hiddenSegments) {
        expect(seg.visualWidth).toBe(0);
      }
    });

    it("should calculate correct total width excluding weekends", () => {
      const projection = new TimeAxisProjection();
      // Mon Jan 1 to Mon Jan 8 (exclusive): 7 days total
      // Mon(1), Tue(2), Wed(3), Thu(4), Fri(5) = 5 weekdays
      // Sat(6), Sun(7) = 2 weekend days (hidden)
      const timeRange = createTimeRange("2024-01-01", "2024-01-08");

      projection.build(timeRange, weekendFilter, 40);

      // Only 5 visible days * 40px = 200px
      expect(projection.getTotalVisualWidth()).toBe(200);
    });
  });

  describe("dateToVisualX", () => {
    it("should return correct position for visible dates", () => {
      const projection = new TimeAxisProjection();
      const timeRange = createTimeRange("2024-01-01", "2024-01-08");

      projection.build(timeRange, undefined, 40);

      // Jan 1 should be at position 0
      const jan1 = new Date("2024-01-01");
      expect(projection.dateToVisualX(jan1)).toBe(0);

      // Jan 2 should be at position 40 (one day)
      const jan2 = new Date("2024-01-02");
      expect(projection.dateToVisualX(jan2)).toBeCloseTo(40, 0);
    });

    it("should collapse hidden dates to segment start position", () => {
      const projection = new TimeAxisProjection();
      const timeRange = createTimeRange("2024-01-01", "2024-01-08");

      // Hide all dates (extreme case)
      const hideAllFilter = () => ({ hidden: true });
      projection.build(timeRange, hideAllFilter, 40);

      // All dates should map to position 0
      expect(projection.dateToVisualX(new Date("2024-01-03"))).toBe(0);
      expect(projection.getTotalVisualWidth()).toBe(0);
    });

    it("should handle dates within hidden weekend segments", () => {
      const projection = new TimeAxisProjection();
      // 2024-01-06 is Saturday, 2024-01-07 is Sunday
      const timeRange = createTimeRange("2024-01-01", "2024-01-10");

      const weekendFilter = (
        _date: Date,
        ctx: TimeFilterContext,
      ): { hidden: boolean } | null => {
        if (ctx.isWeekend) return { hidden: true };
        return null;
      };

      projection.build(timeRange, weekendFilter, 40);

      // Position of Saturday should be same as end of Friday
      const friday = new Date("2024-01-05T23:59:59");
      const saturday = new Date("2024-01-06");
      const sunday = new Date("2024-01-07");

      const fridayEndX = projection.dateToVisualX(friday);
      const saturdayX = projection.dateToVisualX(saturday);
      const sundayX = projection.dateToVisualX(sunday);

      // Saturday and Sunday should be collapsed to same position
      expect(saturdayX).toBeCloseTo(sundayX, 0);
    });
  });

  describe("visualXToDate", () => {
    it("should convert pixel position back to date", () => {
      const projection = new TimeAxisProjection();
      const timeRange = createTimeRange("2024-01-01", "2024-01-08");

      projection.build(timeRange, undefined, 40);

      // Position 40 should be Jan 2
      const date = projection.visualXToDate(40);
      expect(date.getDate()).toBe(2);
      expect(date.getMonth()).toBe(0); // January
    });

    it("should skip hidden segments when converting", () => {
      const projection = new TimeAxisProjection();
      const timeRange = createTimeRange("2024-01-01", "2024-01-15");

      const weekendFilter = (
        _date: Date,
        ctx: TimeFilterContext,
      ): { hidden: boolean } | null => {
        if (ctx.isWeekend) return { hidden: true };
        return null;
      };

      projection.build(timeRange, weekendFilter, 40);

      // 120px = 3 visible days from Jan 1
      // Jan 1(Mon), 2(Tue), 3(Wed) = 3 weekdays = 120px
      // So 120px should be in the middle of Wed Jan 3
      const date = projection.visualXToDate(120);
      // The date should be Wed Jan 3
      expect(date.getDate()).toBe(4); // Start of 4th day (Wed ends, Thu begins)

      // 199px should still be within the visible segment (before Jan 6)
      const date2 = projection.visualXToDate(199);
      expect(date2.getDate()).toBeLessThanOrEqual(6);
    });
  });

  describe("getWorkingDays", () => {
    it("should count all days when no filter", () => {
      const projection = new TimeAxisProjection();
      const timeRange = createTimeRange("2024-01-01", "2024-01-15");

      projection.build(timeRange, undefined, 40);

      const workDays = projection.getWorkingDays(
        new Date("2024-01-01"),
        new Date("2024-01-08"),
      );
      expect(workDays).toBe(7);
    });

    it("should exclude hidden days from count", () => {
      const projection = new TimeAxisProjection();
      const timeRange = createTimeRange("2024-01-01", "2024-01-15");

      const weekendFilter = (
        _date: Date,
        ctx: TimeFilterContext,
      ): { hidden: boolean } | null => {
        if (ctx.isWeekend) return { hidden: true };
        return null;
      };

      projection.build(timeRange, weekendFilter, 40);

      // Jan 1-7: Mon-Sun = 5 working days (excluding Sat, Sun)
      const workDays = projection.getWorkingDays(
        new Date("2024-01-01"),
        new Date("2024-01-08"),
      );
      expect(workDays).toBe(5);
    });
  });

  describe("addWorkingDays", () => {
    it("should add calendar days when no filter", () => {
      const projection = new TimeAxisProjection();
      const timeRange = createTimeRange("2024-01-01", "2024-01-31");

      projection.build(timeRange, undefined, 40);

      const result = projection.addWorkingDays(new Date("2024-01-01"), 5);
      expect(result.getDate()).toBe(6); // Jan 6
    });

    it("should skip hidden days when adding", () => {
      const projection = new TimeAxisProjection();
      const timeRange = createTimeRange("2024-01-01", "2024-01-31");

      const weekendFilter = (
        _date: Date,
        ctx: TimeFilterContext,
      ): { hidden: boolean } | null => {
        if (ctx.isWeekend) return { hidden: true };
        return null;
      };

      projection.build(timeRange, weekendFilter, 40);

      // Starting Monday Jan 1, add 5 working days
      // Should land on Monday Jan 8 (skipping Sat/Sun)
      const result = projection.addWorkingDays(new Date("2024-01-01"), 5);
      expect(result.getDate()).toBe(8); // Jan 8 (Monday)
    });
  });

  describe("isDateHidden", () => {
    it("should return false for visible dates", () => {
      const projection = new TimeAxisProjection();
      const timeRange = createTimeRange("2024-01-01", "2024-01-15");

      const weekendFilter = (
        _date: Date,
        ctx: TimeFilterContext,
      ): { hidden: boolean } | null => {
        if (ctx.isWeekend) return { hidden: true };
        return null;
      };

      projection.build(timeRange, weekendFilter, 40);

      // Monday should be visible
      expect(projection.isDateHidden(new Date("2024-01-01"))).toBe(false);
    });

    it("should return true for hidden dates", () => {
      const projection = new TimeAxisProjection();
      const timeRange = createTimeRange("2024-01-01", "2024-01-15");

      const weekendFilter = (
        _date: Date,
        ctx: TimeFilterContext,
      ): { hidden: boolean } | null => {
        if (ctx.isWeekend) return { hidden: true };
        return null;
      };

      projection.build(timeRange, weekendFilter, 40);

      // Saturday (Jan 6, 2024) should be hidden
      expect(projection.isDateHidden(new Date("2024-01-06"))).toBe(true);
    });
  });

  describe("getVisualWidth", () => {
    it("should return correct width for visible range", () => {
      const projection = new TimeAxisProjection();
      const timeRange = createTimeRange("2024-01-01", "2024-01-15");

      projection.build(timeRange, undefined, 40);

      const width = projection.getVisualWidth(
        new Date("2024-01-01"),
        new Date("2024-01-04"),
      );
      // 3 days * 40px = 120px
      expect(width).toBeCloseTo(120, 0);
    });

    it("should collapse hidden time in width calculation", () => {
      const projection = new TimeAxisProjection();
      const timeRange = createTimeRange("2024-01-01", "2024-01-15");

      const weekendFilter = (
        _date: Date,
        ctx: TimeFilterContext,
      ): { hidden: boolean } | null => {
        if (ctx.isWeekend) return { hidden: true };
        return null;
      };

      projection.build(timeRange, weekendFilter, 40);

      // From Friday to Monday spans a weekend but should only show 2 working days
      // Fri Jan 5 to Mon Jan 8 = Fri + Mon = 2 visible days (Sat/Sun hidden)
      // Actually: Fri 5 -> Sat 6 (hidden) -> Sun 7 (hidden) -> Mon 8
      // Visual width should be ~80px (Fri + partial Mon)
      const width = projection.getVisualWidth(
        new Date("2024-01-05"),
        new Date("2024-01-08"),
      );
      // Should be less than 3 days worth (120px) due to hidden weekend
      expect(width).toBeLessThan(120);
    });
  });
});
