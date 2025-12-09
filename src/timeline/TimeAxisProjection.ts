/**
 * TimeAxisProjection - Non-continuous timeline projection system
 *
 * Manages the mapping between logical (calendar) time and visual (pixel) space,
 * allowing certain time periods to be hidden (collapsed) while maintaining
 * correct task positioning and duration calculations.
 *
 * Key concepts:
 * - Logical time: The actual calendar dates
 * - Visual space: The pixel positions on screen
 * - Hidden segments: Time periods with zero visual width
 *
 * @example
 * ```typescript
 * const projection = new TimeAxisProjection();
 *
 * // Build projection that hides weekends
 * projection.build(timeRange, (date, ctx) => {
 *   if (ctx.isWeekend) return { hidden: true };
 *   return null;
 * }, 40);
 *
 * // Convert dates to visual positions (weekends are collapsed)
 * const x = projection.dateToVisualX(someDate);
 *
 * // Calculate working days between dates
 * const workDays = projection.getWorkingDays(start, end);
 * ```
 */

import type { TimeRange, TimeFilter, TimeFilterContext } from "../types";
import { getIsoWeek } from "../utils/date";

/**
 * A segment in the projection mapping
 *
 * Represents a contiguous time period with uniform visibility.
 * Hidden segments have visualWidth = 0.
 */
export interface ProjectionSegment {
  /** Logical (calendar) start time */
  logicalStart: Date;
  /** Logical (calendar) end time */
  logicalEnd: Date;
  /** Visual X position start (in pixels) */
  visualStart: number;
  /** Visual width (0 for hidden segments) */
  visualWidth: number;
  /** Whether this segment is hidden */
  hidden: boolean;
  /** Column width for this segment (used for non-hidden) */
  columnWidth: number;
}

/**
 * TimeAxisProjection manages non-continuous timeline rendering
 */
export class TimeAxisProjection {
  private segments: ProjectionSegment[] = [];
  private totalVisualWidth: number = 0;
  private builtWithFilter: boolean = false;

  /**
   * Build the projection segments based on a time filter
   *
   * @param timeRange - The full time range to project
   * @param dayFilter - Filter function that determines visibility
   * @param columnWidth - Width of each visible day column in pixels
   * @param tickInterval - Time interval per column in milliseconds (default: 1 day)
   */
  build(
    timeRange: TimeRange,
    dayFilter: TimeFilter | undefined,
    columnWidth: number,
    tickInterval: number = 24 * 60 * 60 * 1000,
  ): void {
    this.segments = [];
    this.totalVisualWidth = 0;

    // If no filter, create a single continuous segment
    if (!dayFilter) {
      this.builtWithFilter = false;
      const ticks = Math.ceil(timeRange.duration / tickInterval);
      this.totalVisualWidth = ticks * columnWidth;
      this.segments.push({
        logicalStart: new Date(timeRange.start),
        logicalEnd: new Date(timeRange.end),
        visualStart: 0,
        visualWidth: this.totalVisualWidth,
        hidden: false,
        columnWidth,
      });
      return;
    }

    this.builtWithFilter = true;

    // Iterate through each tick (day) and build segments
    let currentDate = new Date(timeRange.start);
    currentDate.setHours(0, 0, 0, 0);

    // Normalize end date to start of day for consistent comparison
    const endDate = new Date(timeRange.end);
    endDate.setHours(0, 0, 0, 0);

    let currentVisualX = 0;

    // Track current segment being built
    let currentSegmentStart: Date | null = null;
    let currentSegmentHidden: boolean | null = null;
    let currentSegmentVisualStart = 0;
    let currentSegmentWidth = 0;

    while (currentDate < endDate) {
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);

      // Get filter result for this day
      const context = this.buildFilterContext(currentDate);
      const filterResult = dayFilter(currentDate, context);
      const isHidden = filterResult?.hidden === true;

      // Start new segment if visibility changes
      if (currentSegmentHidden === null || currentSegmentHidden !== isHidden) {
        // Save previous segment if exists
        if (currentSegmentStart !== null) {
          this.segments.push({
            logicalStart: currentSegmentStart,
            logicalEnd: new Date(currentDate),
            visualStart: currentSegmentVisualStart,
            visualWidth: currentSegmentWidth,
            hidden: currentSegmentHidden!,
            columnWidth,
          });
        }

        // Start new segment
        currentSegmentStart = new Date(currentDate);
        currentSegmentHidden = isHidden;
        currentSegmentVisualStart = currentVisualX;
        currentSegmentWidth = 0;
      }

      // Add width for visible days
      if (!isHidden) {
        currentSegmentWidth += columnWidth;
        currentVisualX += columnWidth;
      }

      currentDate = nextDate;
    }

    // Save final segment
    if (currentSegmentStart !== null) {
      this.segments.push({
        logicalStart: currentSegmentStart,
        logicalEnd: new Date(currentDate),
        visualStart: currentSegmentVisualStart,
        visualWidth: currentSegmentWidth,
        hidden: currentSegmentHidden!,
        columnWidth,
      });
    }

    this.totalVisualWidth = currentVisualX;
  }

  /**
   * Build the filter context for a given date
   */
  private buildFilterContext(date: Date): TimeFilterContext {
    const dayOfWeek = date.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

    return {
      isWeekend,
      dayOfWeek,
      weekOfYear: getIsoWeek(date),
      monthOfYear: date.getMonth() + 1,
      year: date.getFullYear(),
    };
  }

  /**
   * Convert a logical date to visual X position
   *
   * For dates within hidden segments, returns the visual position
   * at the start of the hidden segment (collapsed).
   *
   * @param date - The logical date
   * @returns Visual X position in pixels
   */
  dateToVisualX(date: Date): number {
    if (this.segments.length === 0) {
      return 0;
    }

    const dateMs = date.getTime();

    // If no filter was applied, use simple linear calculation
    if (!this.builtWithFilter) {
      const segment = this.segments[0]!;
      const startMs = segment.logicalStart.getTime();
      const endMs = segment.logicalEnd.getTime();
      const duration = endMs - startMs;

      if (duration <= 0) return 0;

      const ratio = (dateMs - startMs) / duration;
      return Math.max(0, ratio * segment.visualWidth);
    }

    // Find the segment containing this date
    for (const segment of this.segments) {
      const segStartMs = segment.logicalStart.getTime();
      const segEndMs = segment.logicalEnd.getTime();

      if (dateMs >= segStartMs && dateMs < segEndMs) {
        if (segment.hidden) {
          // Hidden segment: return the start position (collapsed)
          return segment.visualStart;
        }

        // Visible segment: interpolate within
        const segDuration = segEndMs - segStartMs;
        const offsetMs = dateMs - segStartMs;
        const ratio = offsetMs / segDuration;
        return segment.visualStart + ratio * segment.visualWidth;
      }
    }

    // Date is after all segments
    const lastSegment = this.segments[this.segments.length - 1];
    if (lastSegment) {
      return lastSegment.visualStart + lastSegment.visualWidth;
    }

    return this.totalVisualWidth;
  }

  /**
   * Convert a visual X position to logical date
   *
   * @param x - Visual X position in pixels
   * @returns Logical date
   */
  visualXToDate(x: number): Date {
    if (this.segments.length === 0 || x <= 0) {
      return this.segments[0]?.logicalStart ?? new Date();
    }

    // If no filter was applied, use simple linear calculation
    if (!this.builtWithFilter) {
      const segment = this.segments[0]!;
      const ratio = x / segment.visualWidth;
      const startMs = segment.logicalStart.getTime();
      const duration =
        segment.logicalEnd.getTime() - segment.logicalStart.getTime();
      return new Date(startMs + ratio * duration);
    }

    // Find the segment containing this X position
    for (const segment of this.segments) {
      if (segment.hidden) continue; // Skip hidden segments

      const segEndX = segment.visualStart + segment.visualWidth;

      if (x >= segment.visualStart && x < segEndX) {
        // Interpolate within segment
        const ratio = (x - segment.visualStart) / segment.visualWidth;
        const segDuration =
          segment.logicalEnd.getTime() - segment.logicalStart.getTime();
        return new Date(segment.logicalStart.getTime() + ratio * segDuration);
      }
    }

    // X is after all segments
    const lastSegment = this.segments[this.segments.length - 1];
    return lastSegment?.logicalEnd ?? new Date();
  }

  /**
   * Calculate the number of working (visible) days between two dates
   *
   * Uses day-by-day iteration for accurate counting, as segment boundaries
   * may not align perfectly with query boundaries.
   *
   * @param start - Start date (inclusive)
   * @param end - End date (exclusive)
   * @returns Number of working days
   */
  getWorkingDays(start: Date, end: Date): number {
    const MS_PER_DAY = 24 * 60 * 60 * 1000;

    if (!this.builtWithFilter) {
      // No filter: all days are working days
      const diffMs = end.getTime() - start.getTime();
      return Math.max(0, Math.floor(diffMs / MS_PER_DAY));
    }

    // Normalize dates to start of day
    const startDay = new Date(start);
    startDay.setHours(0, 0, 0, 0);

    const endDay = new Date(end);
    endDay.setHours(0, 0, 0, 0);

    // Count working days by iterating through each day
    let workingDays = 0;
    const currentDay = new Date(startDay);

    while (currentDay < endDay) {
      const segment = this.findSegmentForDate(currentDay);
      if (segment && !segment.hidden) {
        workingDays++;
      }

      currentDay.setDate(currentDay.getDate() + 1);
    }

    return workingDays;
  }

  /**
   * Add a number of working days to a start date
   *
   * @param start - Start date
   * @param days - Number of working days to add
   * @returns Resulting date
   */
  addWorkingDays(start: Date, days: number): Date {
    if (!this.builtWithFilter || days <= 0) {
      // No filter: add calendar days
      const result = new Date(start);
      result.setDate(result.getDate() + days);
      return result;
    }

    let remainingDays = days;
    let currentDate = new Date(start);
    currentDate.setHours(0, 0, 0, 0);

    while (remainingDays > 0) {
      currentDate.setDate(currentDate.getDate() + 1);

      // Check if this day is visible
      const segment = this.findSegmentForDate(currentDate);
      if (segment && !segment.hidden) {
        remainingDays--;
      }
    }

    return currentDate;
  }

  /**
   * Find the segment containing a given date
   */
  private findSegmentForDate(date: Date): ProjectionSegment | null {
    const dateMs = date.getTime();

    for (const segment of this.segments) {
      const segStartMs = segment.logicalStart.getTime();
      const segEndMs = segment.logicalEnd.getTime();

      if (dateMs >= segStartMs && dateMs < segEndMs) {
        return segment;
      }
    }

    return null;
  }

  /**
   * Check if a specific date is hidden
   *
   * @param date - Date to check
   * @returns true if the date is hidden
   */
  isDateHidden(date: Date): boolean {
    const segment = this.findSegmentForDate(date);
    return segment?.hidden ?? false;
  }

  /**
   * Get the total visual width of the timeline
   */
  getTotalVisualWidth(): number {
    return this.totalVisualWidth;
  }

  /**
   * Get all segments (for debugging or advanced rendering)
   */
  getSegments(): ReadonlyArray<ProjectionSegment> {
    return this.segments;
  }

  /**
   * Get only visible segments
   */
  getVisibleSegments(): ProjectionSegment[] {
    return this.segments.filter((s) => !s.hidden);
  }

  /**
   * Check if projection was built with a filter
   */
  hasFilter(): boolean {
    return this.builtWithFilter;
  }

  /**
   * Get visual width for a date range, accounting for hidden segments
   *
   * @param start - Start date
   * @param end - End date
   * @returns Visual width in pixels
   */
  getVisualWidth(start: Date, end: Date): number {
    const startX = this.dateToVisualX(start);
    const endX = this.dateToVisualX(end);
    return Math.max(0, endX - startX);
  }
}
