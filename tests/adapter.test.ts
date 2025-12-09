/**
 * NativeDateAdapter tests
 *
 * Tests for the timezone drift fix:
 * - YYYY-MM-DD strings should be parsed as local midnight, not UTC
 * - This prevents date shifting in Western timezones
 */
import { describe, it, expect } from "vitest";
import { NativeDateAdapter } from "../src/adapters/NativeDateAdapter";

describe("NativeDateAdapter", () => {
  const adapter = new NativeDateAdapter();

  describe("create (timezone fix)", () => {
    it("should parse YYYY-MM-DD as local midnight, not UTC", () => {
      const input = "2024-01-01";

      // Create date object
      const date = adapter.create(input);

      // Format back to string
      const output = adapter.format(date, "yyyy-MM-dd");

      // Should not drift - this was the bug:
      // In UTC-5, new Date("2024-01-01") creates 2023-12-31T19:00 local time
      // So format() would return "2023-12-31" (WRONG)
      expect(output).toBe("2024-01-01");
    });

    it("should create date at local midnight for pure date strings", () => {
      const date = adapter.create("2024-06-15");

      // Hour should be 0 (midnight local time)
      expect(date.getHours()).toBe(0);
      expect(date.getMinutes()).toBe(0);
      expect(date.getSeconds()).toBe(0);
    });

    it("should preserve existing behavior for datetime strings", () => {
      // Datetime strings with T separator should work as before
      const dateWithTime = adapter.create("2024-01-01T10:30:00");

      // Should parse the time component
      expect(dateWithTime.getHours()).toBe(10);
      expect(dateWithTime.getMinutes()).toBe(30);
    });

    it("should preserve existing behavior for Date objects", () => {
      const original = new Date(2024, 0, 15, 12, 30);
      const cloned = adapter.create(original);

      // Should create a copy with same time
      expect(cloned.getTime()).toBe(original.getTime());

      // Should be a new instance (not same reference)
      expect(cloned).not.toBe(original);
    });

    it("should return current date when called with undefined", () => {
      const before = Date.now();
      const date = adapter.create();
      const after = Date.now();

      expect(date.getTime()).toBeGreaterThanOrEqual(before);
      expect(date.getTime()).toBeLessThanOrEqual(after);
    });

    it("should handle edge dates correctly", () => {
      // Test dates that are commonly affected by timezone issues
      const testCases = [
        "2024-01-01", // New Year
        "2024-12-31", // Year end
        "2024-03-10", // DST transition (US)
        "2024-11-03", // DST transition (US)
      ];

      for (const input of testCases) {
        const date = adapter.create(input);
        const output = adapter.format(date, "yyyy-MM-dd");
        expect(output).toBe(input);
      }
    });

    it("should work correctly with format round-trip", () => {
      // This is the most important test - simulates what happens in GanttEngine
      const dates = ["2024-01-15", "2024-06-30", "2024-12-25"];

      for (const original of dates) {
        // Create from string
        const date1 = adapter.create(original);

        // Format to string
        const formatted = adapter.format(date1, "yyyy-MM-dd");

        // Create again from formatted string
        const date2 = adapter.create(formatted);

        // Format again
        const formatted2 = adapter.format(date2, "yyyy-MM-dd");

        // Should be identical after multiple round-trips
        expect(formatted).toBe(original);
        expect(formatted2).toBe(original);
      }
    });
  });

  describe("format", () => {
    it("should format dates correctly with various patterns", () => {
      const date = new Date(2024, 5, 15, 14, 30, 45); // June 15, 2024, 14:30:45

      expect(adapter.format(date, "yyyy-MM-dd")).toBe("2024-06-15");
      expect(adapter.format(date, "yyyy/MM/dd")).toBe("2024/06/15");
      expect(adapter.format(date, "HH:mm")).toBe("14:30");
      expect(adapter.format(date, "yyyy-MM-dd HH:mm")).toBe("2024-06-15 14:30");
    });
  });

  describe("date arithmetic", () => {
    it("should add days correctly", () => {
      const date = adapter.create("2024-01-15");
      const newDate = adapter.add(date, 5, "day");

      expect(adapter.format(newDate, "yyyy-MM-dd")).toBe("2024-01-20");
    });

    it("should handle month boundaries", () => {
      const date = adapter.create("2024-01-30");
      const newDate = adapter.add(date, 5, "day");

      expect(adapter.format(newDate, "yyyy-MM-dd")).toBe("2024-02-04");
    });

    it("should handle year boundaries", () => {
      const date = adapter.create("2024-12-30");
      const newDate = adapter.add(date, 5, "day");

      expect(adapter.format(newDate, "yyyy-MM-dd")).toBe("2025-01-04");
    });
  });

  describe("startOf and endOf", () => {
    it("should get start of day correctly", () => {
      const date = new Date(2024, 5, 15, 14, 30, 45);
      const startOfDay = adapter.startOf(date, "day");

      expect(startOfDay.getHours()).toBe(0);
      expect(startOfDay.getMinutes()).toBe(0);
      expect(startOfDay.getSeconds()).toBe(0);
      expect(startOfDay.getMilliseconds()).toBe(0);
    });

    it("should get end of day correctly", () => {
      const date = new Date(2024, 5, 15, 14, 30, 45);
      const endOfDay = adapter.endOf(date, "day");

      expect(endOfDay.getHours()).toBe(23);
      expect(endOfDay.getMinutes()).toBe(59);
      expect(endOfDay.getSeconds()).toBe(59);
    });
  });

  describe("comparison methods", () => {
    it("should compare dates correctly", () => {
      const date1 = adapter.create("2024-01-15");
      const date2 = adapter.create("2024-01-20");

      expect(adapter.isBefore(date1, date2)).toBe(true);
      expect(adapter.isAfter(date1, date2)).toBe(false);
      expect(adapter.isSame(date1, date1, "day")).toBe(true);
    });

    it("should detect weekends correctly", () => {
      // January 13, 2024 is Saturday
      // January 14, 2024 is Sunday
      // January 15, 2024 is Monday
      const saturday = adapter.create("2024-01-13");
      const sunday = adapter.create("2024-01-14");
      const monday = adapter.create("2024-01-15");

      expect(adapter.isWeekend(saturday)).toBe(true);
      expect(adapter.isWeekend(sunday)).toBe(true);
      expect(adapter.isWeekend(monday)).toBe(false);
    });
  });

  describe("ISO week calculations", () => {
    it("should calculate ISO week number correctly for standard dates", () => {
      // 2024-01-15 is in week 3 of 2024
      const jan15 = adapter.create("2024-01-15");
      expect(adapter.isoWeek(jan15)).toBe(3);

      // 2024-06-15 is in week 24 of 2024
      const jun15 = adapter.create("2024-06-15");
      expect(adapter.isoWeek(jun15)).toBe(24);
    });

    it("should handle year boundary - Dec 30, 2024 belongs to 2025-W01", () => {
      // Dec 30, 2024 (Monday) is the start of 2025-W01
      const dec30 = adapter.create("2024-12-30");
      expect(adapter.isoWeek(dec30)).toBe(1);
      expect(adapter.isoWeekYear(dec30)).toBe(2025);
    });

    it("should handle year boundary - Jan 1, 2025 is in 2025-W01", () => {
      const jan1 = adapter.create("2025-01-01");
      expect(adapter.isoWeek(jan1)).toBe(1);
      expect(adapter.isoWeekYear(jan1)).toBe(2025);
    });

    it("should handle Dec 28, 2024 as last week of 2024", () => {
      // Dec 28, 2024 (Saturday) is still in 2024-W52
      const dec28 = adapter.create("2024-12-28");
      expect(adapter.isoWeek(dec28)).toBe(52);
      expect(adapter.isoWeekYear(dec28)).toBe(2024);
    });

    it("should handle years with 53 weeks", () => {
      // 2020 had 53 weeks - Dec 31, 2020 (Thursday) is in 2020-W53
      const dec31_2020 = adapter.create("2020-12-31");
      expect(adapter.isoWeek(dec31_2020)).toBe(53);
      expect(adapter.isoWeekYear(dec31_2020)).toBe(2020);
    });

    it("should handle early January belonging to previous year", () => {
      // Jan 1, 2021 (Friday) belongs to 2020-W53
      const jan1_2021 = adapter.create("2021-01-01");
      expect(adapter.isoWeek(jan1_2021)).toBe(53);
      expect(adapter.isoWeekYear(jan1_2021)).toBe(2020);
    });
  });
});
