/**
 * Native Date implementation of DateAdapter
 * Zero runtime dependencies - uses built-in JavaScript Date
 */
import type { DateAdapter, TimeUnit } from "../types";
import { getIsoWeek, getIsoWeekYear } from "../utils/date";

/**
 * DateAdapter implementation using native JavaScript Date
 *
 * @example
 * ```typescript
 * import { NativeDateAdapter } from '@taskgenius/gantt/native';
 *
 * const adapter = new NativeDateAdapter();
 * const today = adapter.now();
 * const tomorrow = adapter.add(today, 1, 'day');
 * ```
 */
export class NativeDateAdapter implements DateAdapter<Date> {
  // ==========================================================================
  // Creation Methods
  // ==========================================================================

  now(): Date {
    return new Date();
  }

  create(date?: string | Date): Date {
    if (date === undefined) {
      return new Date();
    }
    if (date instanceof Date) {
      return new Date(date.getTime());
    }

    // Fix: Handle YYYY-MM-DD strings as local time to prevent timezone drift.
    // Standard new Date("2024-01-01") parses as UTC midnight, which becomes
    // the previous day in Western timezones when formatted locally.
    if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
      const [y, m, d] = date.split("-").map(Number) as [number, number, number];
      return new Date(y, m - 1, d);
    }

    return new Date(date);
  }

  parse(dateStr: string, _format?: string): Date {
    // Native Date parsing - format parameter is ignored
    // For format-aware parsing, use DayJsAdapter or DateFnsAdapter
    return new Date(dateStr);
  }

  format(date: Date, formatStr: string): string {
    // Simple format implementation supporting common tokens
    // For full format support, use DayJsAdapter or DateFnsAdapter
    const pad = (n: number, len = 2): string => String(n).padStart(len, "0");

    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const hours = date.getHours();
    const minutes = date.getMinutes();
    const seconds = date.getSeconds();
    const dayOfWeek = date.getDay();

    const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
    const weekdaysEn = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const monthsEn = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];

    // Token replacement (order matters - longer tokens first)
    return formatStr
      .replace(/yyyy/g, String(year))
      .replace(/YYYY/g, String(year))
      .replace(/yy/g, String(year).slice(-2))
      .replace(/YY/g, String(year).slice(-2))
      .replace(/MMMM/g, monthsEn[month - 1] || "")
      .replace(/MMM/g, monthsEn[month - 1]?.slice(0, 3) || "")
      .replace(/MM/g, pad(month))
      .replace(/M(?![a-zA-Z])/g, String(month))
      .replace(/dd/g, pad(day))
      .replace(/DD/g, pad(day))
      .replace(/d(?![a-zA-Z])/g, String(day))
      .replace(/D(?![a-zA-Z])/g, String(day))
      .replace(/HH/g, pad(hours))
      .replace(/H(?![a-zA-Z])/g, String(hours))
      .replace(/hh/g, pad(hours % 12 || 12))
      .replace(/h(?![a-zA-Z])/g, String(hours % 12 || 12))
      .replace(/mm/g, pad(minutes))
      .replace(/m(?![a-zA-Z])/g, String(minutes))
      .replace(/ss/g, pad(seconds))
      .replace(/s(?![a-zA-Z])/g, String(seconds))
      .replace(/ddd/g, weekdaysEn[dayOfWeek] || "")
      .replace(/E/g, weekdays[dayOfWeek] || "")
      .replace(/A/g, hours >= 12 ? "PM" : "AM")
      .replace(/a/g, hours >= 12 ? "pm" : "am")
      .replace(/年/g, "年")
      .replace(/月/g, "月")
      .replace(/日/g, "日");
  }

  // ==========================================================================
  // Getter Methods
  // ==========================================================================

  year(date: Date): number {
    return date.getFullYear();
  }

  month(date: Date): number {
    return date.getMonth();
  }

  date(date: Date): number {
    return date.getDate();
  }

  day(date: Date): number {
    return date.getDay();
  }

  hour(date: Date): number {
    return date.getHours();
  }

  minute(date: Date): number {
    return date.getMinutes();
  }

  // ==========================================================================
  // Calculation Methods
  // ==========================================================================

  add(date: Date, amount: number, unit: TimeUnit): Date {
    const result = new Date(date.getTime());

    switch (unit) {
      case "year":
        result.setFullYear(result.getFullYear() + amount);
        break;
      case "month":
        result.setMonth(result.getMonth() + amount);
        break;
      case "week":
        result.setDate(result.getDate() + amount * 7);
        break;
      case "day":
        result.setDate(result.getDate() + amount);
        break;
      case "hour":
        result.setHours(result.getHours() + amount);
        break;
      case "minute":
        result.setMinutes(result.getMinutes() + amount);
        break;
    }

    return result;
  }

  diff(date1: Date, date2: Date, unit: TimeUnit): number {
    const ms1 = date1.getTime();
    const ms2 = date2.getTime();
    const diffMs = ms1 - ms2;

    switch (unit) {
      case "year":
        return date1.getFullYear() - date2.getFullYear();
      case "month":
        return (
          (date1.getFullYear() - date2.getFullYear()) * 12 +
          (date1.getMonth() - date2.getMonth())
        );
      case "week":
        return Math.floor(diffMs / (7 * 24 * 60 * 60 * 1000));
      case "day":
        return Math.floor(diffMs / (24 * 60 * 60 * 1000));
      case "hour":
        return Math.floor(diffMs / (60 * 60 * 1000));
      case "minute":
        return Math.floor(diffMs / (60 * 1000));
      default:
        return 0;
    }
  }

  isoWeek(date: Date): number {
    return getIsoWeek(date);
  }

  isoWeekYear(date: Date): number {
    return getIsoWeekYear(date);
  }

  // ==========================================================================
  // Boundary Methods
  // ==========================================================================

  startOf(date: Date, unit: TimeUnit): Date {
    const result = new Date(date.getTime());

    switch (unit) {
      case "year":
        result.setMonth(0, 1);
        result.setHours(0, 0, 0, 0);
        break;
      case "month":
        result.setDate(1);
        result.setHours(0, 0, 0, 0);
        break;
      case "week": {
        const day = result.getDay();
        result.setDate(result.getDate() - day);
        result.setHours(0, 0, 0, 0);
        break;
      }
      case "day":
        result.setHours(0, 0, 0, 0);
        break;
      case "hour":
        result.setMinutes(0, 0, 0);
        break;
      case "minute":
        result.setSeconds(0, 0);
        break;
    }

    return result;
  }

  endOf(date: Date, unit: TimeUnit): Date {
    const result = new Date(date.getTime());

    switch (unit) {
      case "year":
        result.setMonth(11, 31);
        result.setHours(23, 59, 59, 999);
        break;
      case "month":
        result.setMonth(result.getMonth() + 1, 0);
        result.setHours(23, 59, 59, 999);
        break;
      case "week": {
        const day = result.getDay();
        result.setDate(result.getDate() + (6 - day));
        result.setHours(23, 59, 59, 999);
        break;
      }
      case "day":
        result.setHours(23, 59, 59, 999);
        break;
      case "hour":
        result.setMinutes(59, 59, 999);
        break;
      case "minute":
        result.setSeconds(59, 999);
        break;
    }

    return result;
  }

  // ==========================================================================
  // Comparison Methods
  // ==========================================================================

  isBefore(date1: Date, date2: Date): boolean {
    return date1.getTime() < date2.getTime();
  }

  isAfter(date1: Date, date2: Date): boolean {
    return date1.getTime() > date2.getTime();
  }

  isSame(date1: Date, date2: Date, unit?: TimeUnit): boolean {
    if (!unit) {
      return date1.getTime() === date2.getTime();
    }

    const start1 = this.startOf(date1, unit);
    const start2 = this.startOf(date2, unit);

    return start1.getTime() === start2.getTime();
  }

  isWeekend(date: Date): boolean {
    const day = date.getDay();
    return day === 0 || day === 6;
  }
}
