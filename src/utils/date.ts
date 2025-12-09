/**
 * Date utility functions
 *
 * Provides ISO 8601 week-related calculations for use by DateAdapter implementations.
 */

/**
 * Get the ISO 8601 week number of a date.
 *
 * ISO 8601 defines:
 * - Week 1 is the week containing the first Thursday of the year
 * - Weeks start on Monday
 * - Week numbers range from 1 to 52 or 53
 *
 * @param date - The date to get the week number for
 * @returns The ISO week number (1-53)
 *
 * @example
 * ```typescript
 * getIsoWeek(new Date('2024-12-30')); // 1 (belongs to 2025-W01)
 * getIsoWeek(new Date('2025-01-01')); // 1
 * ```
 */
export function getIsoWeek(date: Date): number {
  const tempDate = new Date(date.getTime());
  tempDate.setHours(0, 0, 0, 0);

  // ISO week date: Thursday determines the week's year
  // Move to Thursday of the current week (Mon=0, Tue=1, Wed=2, Thu=3, Fri=4, Sat=5, Sun=6)
  // getDay() returns 0=Sun, so we convert: (day + 6) % 7 gives Mon=0
  const dayIndex = (tempDate.getDay() + 6) % 7;
  tempDate.setDate(tempDate.getDate() - dayIndex + 3); // Move to Thursday

  // Get January 4th of the same year (always in week 1)
  const week1 = new Date(tempDate.getFullYear(), 0, 4);
  const week1DayIndex = (week1.getDay() + 6) % 7;
  week1.setDate(week1.getDate() - week1DayIndex + 3); // Thursday of week 1

  // Calculate difference in days and convert to weeks
  const diffDays = Math.round(
    (tempDate.getTime() - week1.getTime()) / (24 * 60 * 60 * 1000),
  );

  return 1 + Math.round(diffDays / 7);
}

/**
 * Get the ISO 8601 week-numbering year.
 *
 * The ISO week-numbering year may differ from the calendar year:
 * - Dec 29-31 may belong to W01 of the next year
 * - Jan 1-3 may belong to W52/W53 of the previous year
 *
 * @param date - The date to get the ISO year for
 * @returns The ISO week-numbering year
 *
 * @example
 * ```typescript
 * getIsoWeekYear(new Date('2024-12-30')); // 2025 (belongs to 2025-W01)
 * getIsoWeekYear(new Date('2025-01-01')); // 2025
 * ```
 */
export function getIsoWeekYear(date: Date): number {
  const tempDate = new Date(date.getTime());
  tempDate.setHours(0, 0, 0, 0);

  // The ISO year is determined by the year of the Thursday of the week
  const dayIndex = (tempDate.getDay() + 6) % 7;
  tempDate.setDate(tempDate.getDate() - dayIndex + 3); // Move to Thursday

  return tempDate.getFullYear();
}
