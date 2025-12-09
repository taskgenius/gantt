/**
 * TimeAxis - Date to Pixel conversion engine
 *
 * Handles all time-to-pixel and pixel-to-time conversions for the timeline.
 * This is a pure calculation class with no DOM dependencies.
 */
import type {
  DateAdapter,
  ViewPreset,
  TimeRange,
  TimeUnit,
  HeaderCell,
  TimeFilter,
} from "../types";
import { getViewPreset } from "./ViewPreset";
import { TimeAxisProjection } from "./TimeAxisProjection";

// Re-export HeaderCell for backward compatibility
export type { HeaderCell } from "../types";

/**
 * TimeAxis manages date-to-pixel conversions for the Gantt timeline
 *
 * @example
 * ```typescript
 * const axis = new TimeAxis(adapter, {
 *   start: new Date('2024-01-01'),
 *   end: new Date('2024-03-31'),
 *   duration: ...
 * }, 'day');
 *
 * // Convert date to pixel position
 * const x = axis.dateToPixel(new Date('2024-01-15'));
 *
 * // Convert pixel to date
 * const date = axis.pixelToDate(500);
 *
 * // Get header cells for rendering
 * const cells = axis.getHeaderCells();
 * ```
 */
export class TimeAxis<T = Date> {
  private adapter: DateAdapter<T>;
  private timeRange: TimeRange;
  private preset: ViewPreset;
  private totalWidth: number = 0;
  private projection: TimeAxisProjection | null = null;
  private dayFilter: TimeFilter | undefined;

  constructor(
    adapter: DateAdapter<T>,
    timeRange: TimeRange,
    presetOrType: ViewPreset | string = "day",
    dayFilter?: TimeFilter,
  ) {
    this.adapter = adapter;
    this.timeRange = timeRange;
    this.dayFilter = dayFilter;
    this.preset =
      typeof presetOrType === "string"
        ? getViewPreset(presetOrType as "day" | "week" | "month")
        : presetOrType;

    this.calculateTotalWidth();
    this.buildProjection();
  }

  /**
   * Build or rebuild the projection based on dayFilter
   */
  private buildProjection(): void {
    // Only build projection if dayFilter can hide days
    if (!this.dayFilter) {
      this.projection = null;
      return;
    }

    this.projection = new TimeAxisProjection();
    this.projection.build(
      this.timeRange,
      this.dayFilter,
      this.preset.columnWidth,
      this.preset.tickInterval,
    );

    // Update total width from projection if it has hidden segments
    if (this.projection.hasFilter()) {
      this.totalWidth = this.projection.getTotalVisualWidth();
    }
  }

  /**
   * Calculate total timeline width based on date range and preset tick interval.
   *
   * Uses tickInterval from ViewPreset to correctly scale for different view types
   * (hour/day/week/month). Guards against zero duration to prevent invalid width.
   */
  private calculateTotalWidth(): void {
    // Guard against zero or negative duration
    if (this.timeRange.duration <= 0) {
      this.totalWidth = this.preset.columnWidth;
      return;
    }

    // Calculate columns based on tickInterval (not hardcoded MS_PER_DAY)
    // This ensures week view shows 1 column per week, hour view shows 1 column per hour, etc.
    const ticks = Math.ceil(this.timeRange.duration / this.preset.tickInterval);
    this.totalWidth = ticks * this.preset.columnWidth;
  }

  /**
   * Convert a date to pixel X position
   *
   * When a projection is active (dayFilter with hidden days), uses the projection
   * for non-continuous timeline support.
   *
   * @param date - Date to convert (can be Date, string, or adapter type)
   * @returns X position in pixels from start of timeline
   */
  dateToPixel(date: Date | string | T): number {
    const targetDate =
      date instanceof Date
        ? date
        : typeof date === "string"
          ? new Date(date)
          : this.toNativeDate(date);

    // Use projection if available
    if (this.projection?.hasFilter()) {
      return this.projection.dateToVisualX(targetDate);
    }

    const startMs = this.timeRange.start.getTime();
    const targetMs = targetDate.getTime();
    const diffMs = targetMs - startMs;

    // Calculate position based on milliseconds
    const ratio = diffMs / this.timeRange.duration;
    return ratio * this.totalWidth;
  }

  /**
   * Convert pixel X position to date
   *
   * @param x - X position in pixels
   * @returns Date at that position
   */
  pixelToDate(x: number): Date {
    // Use projection if available
    if (this.projection?.hasFilter()) {
      return this.projection.visualXToDate(x);
    }

    const ratio = x / this.totalWidth;
    const ms = ratio * this.timeRange.duration;
    return new Date(this.timeRange.start.getTime() + ms);
  }

  /**
   * Get width in pixels for a duration
   *
   * When a projection is active, hidden days are collapsed (zero width).
   *
   * @param startDate - Start date
   * @param endDate - End date
   * @returns Width in pixels
   */
  getDurationWidth(
    startDate: Date | string | T,
    endDate: Date | string | T,
  ): number {
    const startX = this.dateToPixel(startDate);
    const endX = this.dateToPixel(endDate);
    return Math.max(endX - startX, 0);
  }

  /**
   * Get the number of working (visible) days between two dates
   *
   * @param start - Start date
   * @param end - End date
   * @returns Number of working days
   */
  getWorkingDays(start: Date, end: Date): number {
    if (this.projection?.hasFilter()) {
      return this.projection.getWorkingDays(start, end);
    }
    // No filter: count calendar days
    const diffMs = end.getTime() - start.getTime();
    return Math.floor(diffMs / (24 * 60 * 60 * 1000));
  }

  /**
   * Add working days to a date
   *
   * @param start - Start date
   * @param days - Number of working days to add
   * @returns Resulting date
   */
  addWorkingDays(start: Date, days: number): Date {
    if (this.projection?.hasFilter()) {
      return this.projection.addWorkingDays(start, days);
    }
    // No filter: add calendar days
    const result = new Date(start);
    result.setDate(result.getDate() + days);
    return result;
  }

  /**
   * Check if a date is hidden by the dayFilter
   *
   * @param date - Date to check
   * @returns true if the date is hidden
   */
  isDateHidden(date: Date): boolean {
    return this.projection?.isDateHidden(date) ?? false;
  }

  /**
   * Get the projection instance (for advanced usage)
   */
  getProjection(): TimeAxisProjection | null {
    return this.projection;
  }

  /**
   * Snap a pixel position to the nearest grid line based on preset tick interval.
   *
   * Uses tickInterval to determine snap granularity:
   * - Hour view: snaps to nearest hour
   * - Day view: snaps to nearest day
   * - Week view: snaps to nearest week
   *
   * @param x - X position in pixels
   * @returns Snapped X position
   */
  snapToGrid(x: number): number {
    const date = this.pixelToDate(x);
    const ms = date.getTime();
    const startMs = this.timeRange.start.getTime();
    const tickInterval = this.preset.tickInterval;

    // Calculate the offset from timeline start, then snap to nearest tick
    const offsetMs = ms - startMs;
    const snappedOffsetMs = Math.round(offsetMs / tickInterval) * tickInterval;
    const snappedMs = startMs + snappedOffsetMs;

    return this.dateToPixel(new Date(snappedMs));
  }

  /**
   * Snap a date to the nearest day boundary
   *
   * @param date - Date to snap
   * @returns Snapped date
   */
  snapDateToDay(date: Date): Date {
    const result = new Date(date);
    result.setHours(0, 0, 0, 0);
    return result;
  }

  /**
   * Get header cells for the primary (top) header row
   *
   * @returns Array of header cell data
   */
  getPrimaryHeaderCells(): HeaderCell[] {
    const cells: HeaderCell[] = [];
    const format = this.preset.headerFormats.primary;

    // Determine grouping unit based on preset
    let unit: TimeUnit;
    switch (this.preset.type) {
      case "hour":
        unit = "day";
        break;
      case "day":
      case "week":
        unit = "month";
        break;
      case "month":
      case "quarter":
      case "year":
        unit = "year";
        break;
      default:
        unit = "month";
    }

    // Generate cells
    let current = this.adapter.startOf(
      this.adapter.create(this.timeRange.start),
      unit,
    );
    const end = this.adapter.create(this.timeRange.end);

    while (
      this.adapter.isBefore(current, end) ||
      this.adapter.isSame(current, end, unit)
    ) {
      const cellStart = current;
      const cellEnd = this.adapter.endOf(current, unit);

      // Calculate raw positions
      let x = this.dateToPixel(this.toNativeDate(cellStart));
      const endX = this.dateToPixel(this.toNativeDate(cellEnd));

      // Clip cells that extend before the visible range
      // This ensures cells starting before timeRange.start are still visible
      if (x < 0) {
        x = 0;
      }

      const width = endX - x;

      // Only add cells with positive width (visible portion)
      if (width > 0) {
        cells.push({
          start: this.toNativeDate(cellStart),
          end: this.toNativeDate(cellEnd),
          x,
          width,
          label: this.adapter.format(current, format),
          isToday: false,
          isWeekend: false,
        });
      }

      current = this.adapter.add(current, 1, unit);
    }

    return cells;
  }

  /**
   * Get header cells for the secondary (bottom) header row
   *
   * @returns Array of header cell data
   */
  getSecondaryHeaderCells(): HeaderCell[] {
    const cells: HeaderCell[] = [];
    const format = this.preset.headerFormats.secondary || "d";

    if (!format) {
      return cells;
    }

    // For day preset, generate daily cells
    if (this.preset.type === "day") {
      let current = this.adapter.startOf(
        this.adapter.create(this.timeRange.start),
        "day",
      );
      const end = this.adapter.create(this.timeRange.end);
      const today = this.adapter.startOf(this.adapter.now(), "day");

      while (
        this.adapter.isBefore(current, end) ||
        this.adapter.isSame(current, end, "day")
      ) {
        const x = this.dateToPixel(this.toNativeDate(current));
        const nextDay = this.adapter.add(current, 1, "day");
        const endX = this.dateToPixel(this.toNativeDate(nextDay));

        cells.push({
          start: this.toNativeDate(current),
          end: this.toNativeDate(nextDay),
          x,
          width: endX - x,
          label: this.adapter.format(current, format),
          isToday: this.adapter.isSame(current, today, "day"),
          isWeekend: this.adapter.isWeekend(current),
        });

        current = nextDay;
      }
    }
    // For hour preset, generate hourly cells
    else if (this.preset.type === "hour") {
      let current = this.adapter.startOf(
        this.adapter.create(this.timeRange.start),
        "hour",
      );
      const end = this.adapter.create(this.timeRange.end);

      while (this.adapter.isBefore(current, end)) {
        const x = this.dateToPixel(this.toNativeDate(current));
        const nextHour = this.adapter.add(current, 1, "hour");
        const endX = this.dateToPixel(this.toNativeDate(nextHour));

        cells.push({
          start: this.toNativeDate(current),
          end: this.toNativeDate(nextHour),
          x,
          width: endX - x,
          label: this.adapter.format(current, format),
          isToday: false,
          isWeekend: this.adapter.isWeekend(current),
        });

        current = nextHour;
      }
    }
    // For week/month presets, show weeks or days
    else if (this.preset.type === "week") {
      let current = this.adapter.startOf(
        this.adapter.create(this.timeRange.start),
        "week",
      );
      const end = this.adapter.create(this.timeRange.end);

      while (this.adapter.isBefore(current, end)) {
        const x = this.dateToPixel(this.toNativeDate(current));
        const nextWeek = this.adapter.add(current, 1, "week");
        const endX = this.dateToPixel(this.toNativeDate(nextWeek));

        // Calculate ISO 8601 week number
        const weekNum = this.adapter.isoWeek(current);

        cells.push({
          start: this.toNativeDate(current),
          end: this.toNativeDate(nextWeek),
          x,
          width: endX - x,
          label: `W${weekNum}`,
          isToday: false,
          isWeekend: false,
        });

        current = nextWeek;
      }
    }
    // For month preset, show months
    else if (this.preset.type === "month") {
      let current = this.adapter.startOf(
        this.adapter.create(this.timeRange.start),
        "month",
      );
      const end = this.adapter.create(this.timeRange.end);

      while (this.adapter.isBefore(current, end)) {
        const x = this.dateToPixel(this.toNativeDate(current));
        const nextMonth = this.adapter.add(current, 1, "month");
        const endX = this.dateToPixel(this.toNativeDate(nextMonth));

        cells.push({
          start: this.toNativeDate(current),
          end: this.toNativeDate(nextMonth),
          x,
          width: endX - x,
          label: this.adapter.format(current, "M月"),
          isToday: false,
          isWeekend: false,
        });

        current = nextMonth;
      }
    }

    return cells;
  }

  /**
   * Get the X position for today's indicator line
   *
   * @returns X position in pixels, or null if today is outside the range
   */
  getTodayPosition(): number | null {
    const today = new Date();
    today.setHours(12, 0, 0, 0); // Center of day

    if (today < this.timeRange.start || today > this.timeRange.end) {
      return null;
    }

    return this.dateToPixel(today);
  }

  /**
   * Get scroll position to center a specific date
   *
   * @param date - Date to center
   * @param viewportWidth - Width of the visible viewport
   * @returns Scroll position (scrollLeft value)
   */
  getScrollPositionForDate(
    date: Date | string | T,
    viewportWidth: number,
  ): number {
    const x = this.dateToPixel(date);
    return Math.max(0, x - viewportWidth / 2);
  }

  // ==========================================================================
  // Getters
  // ==========================================================================

  /**
   * Get the total width of the timeline in pixels
   */
  getTotalWidth(): number {
    return this.totalWidth;
  }

  /**
   * Get the current time range
   */
  getTimeRange(): TimeRange {
    return { ...this.timeRange };
  }

  /**
   * Get the current view preset
   */
  getPreset(): ViewPreset {
    return { ...this.preset };
  }

  /**
   * Get the column width for the current preset
   */
  getColumnWidth(): number {
    return this.preset.columnWidth;
  }

  // ==========================================================================
  // Setters
  // ==========================================================================

  /**
   * Update the time range
   *
   * @param range - New time range
   */
  setTimeRange(range: TimeRange): void {
    this.timeRange = range;
    this.calculateTotalWidth();
    this.buildProjection();
  }

  /**
   * Update the view preset
   *
   * @param preset - New preset or preset type
   */
  setPreset(preset: ViewPreset | string): void {
    this.preset =
      typeof preset === "string"
        ? getViewPreset(preset as "day" | "week" | "month")
        : preset;
    this.calculateTotalWidth();
    this.buildProjection();
  }

  /**
   * Update the day filter
   *
   * @param filter - New day filter function
   */
  setDayFilter(filter: TimeFilter | undefined): void {
    this.dayFilter = filter;
    this.buildProjection();
  }

  // ==========================================================================
  // Helpers
  // ==========================================================================

  /**
   * Convert adapter date type to native Date
   */
  private toNativeDate(adapterDate: T): Date {
    return new Date(
      this.adapter.year(adapterDate),
      this.adapter.month(adapterDate),
      this.adapter.date(adapterDate),
      this.adapter.hour(adapterDate),
      this.adapter.minute(adapterDate),
    );
  }
}
