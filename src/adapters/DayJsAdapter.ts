/**
 * Day.js implementation of DateAdapter
 */
import dayjs, { Dayjs } from "dayjs";
import isoWeekPlugin from "dayjs/plugin/isoWeek";
import type { DateAdapter, TimeUnit } from "../types";

// Register isoWeek plugin for ISO 8601 week calculations
dayjs.extend(isoWeekPlugin);

/**
 * DateAdapter implementation using Day.js
 *
 * @example
 * ```typescript
 * import { DayJsAdapter } from '@taskgenius/gantt/dayjs';
 *
 * const adapter = new DayJsAdapter();
 * const today = adapter.now();
 * const formatted = adapter.format(today, 'YYYY-MM-DD');
 * ```
 */
export class DayJsAdapter implements DateAdapter<Dayjs> {
  // ==========================================================================
  // Creation Methods
  // ==========================================================================

  now(): Dayjs {
    return dayjs();
  }

  create(date?: string | Date | Dayjs): Dayjs {
    return dayjs(date);
  }

  parse(dateStr: string, _format?: string): Dayjs {
    // Day.js auto-parses most formats
    return dayjs(dateStr);
  }

  format(date: Dayjs, formatStr: string): string {
    // Convert unicode tokens to Day.js tokens for compatibility
    // yyyy → YYYY, dd → DD, d → D
    const dayJsFormat = formatStr
      .replace(/yyyy/g, "YYYY")
      .replace(/dd/g, "DD")
      .replace(/\bd\b/g, "D");

    return date.format(dayJsFormat);
  }

  // ==========================================================================
  // Getter Methods
  // ==========================================================================

  year(date: Dayjs): number {
    return date.year();
  }

  month(date: Dayjs): number {
    return date.month();
  }

  date(date: Dayjs): number {
    return date.date();
  }

  day(date: Dayjs): number {
    return date.day();
  }

  hour(date: Dayjs): number {
    return date.hour();
  }

  minute(date: Dayjs): number {
    return date.minute();
  }

  // ==========================================================================
  // Calculation Methods
  // ==========================================================================

  add(date: Dayjs, amount: number, unit: TimeUnit): Dayjs {
    return date.add(amount, unit);
  }

  diff(date1: Dayjs, date2: Dayjs, unit: TimeUnit): number {
    return date1.diff(date2, unit);
  }

  isoWeek(date: Dayjs): number {
    return date.isoWeek();
  }

  isoWeekYear(date: Dayjs): number {
    return date.isoWeekYear();
  }

  // ==========================================================================
  // Boundary Methods
  // ==========================================================================

  startOf(date: Dayjs, unit: TimeUnit): Dayjs {
    return date.startOf(unit);
  }

  endOf(date: Dayjs, unit: TimeUnit): Dayjs {
    return date.endOf(unit);
  }

  // ==========================================================================
  // Comparison Methods
  // ==========================================================================

  isBefore(date1: Dayjs, date2: Dayjs): boolean {
    return date1.isBefore(date2);
  }

  isAfter(date1: Dayjs, date2: Dayjs): boolean {
    return date1.isAfter(date2);
  }

  isSame(date1: Dayjs, date2: Dayjs, unit?: TimeUnit): boolean {
    return date1.isSame(date2, unit);
  }

  isWeekend(date: Dayjs): boolean {
    const day = date.day();
    return day === 0 || day === 6;
  }
}
