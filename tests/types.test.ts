/**
 * Type definition tests
 *
 * Tests for the new custom renderer and time filter types
 */
import { describe, it, expect } from "vitest";
import type {
  TimeFilterContext,
  TimeFilterResult,
  TimeFilter,
  SidebarRowRenderContext,
  HeaderCellRenderContext,
  CustomDependencyRenderContext,
  CustomRenderers,
  GanttConfig,
  RowItem,
  HeaderCell,
  GanttTask,
  TaskCoordinates,
} from "../src/types";

describe("TimeFilter Types", () => {
  describe("TimeFilterContext", () => {
    it("should have correct structure", () => {
      const context: TimeFilterContext = {
        isWeekend: true,
        dayOfWeek: 6,
        weekOfYear: 52,
        monthOfYear: 11,
        year: 2024,
      };

      expect(context.isWeekend).toBe(true);
      expect(context.dayOfWeek).toBe(6);
      expect(context.weekOfYear).toBe(52);
      expect(context.monthOfYear).toBe(11);
      expect(context.year).toBe(2024);
    });

    it("should allow optional fields to be omitted", () => {
      const context: TimeFilterContext = {
        isWeekend: false,
        dayOfWeek: 1,
      };

      expect(context.isWeekend).toBe(false);
      expect(context.dayOfWeek).toBe(1);
      expect(context.weekOfYear).toBeUndefined();
    });
  });

  describe("TimeFilterResult", () => {
    it("should support hidden flag", () => {
      const result: TimeFilterResult = { hidden: true };
      expect(result.hidden).toBe(true);
    });

    it("should support className", () => {
      const result: TimeFilterResult = { className: "holiday" };
      expect(result.className).toBe("holiday");
    });

    it("should support style object", () => {
      const result: TimeFilterResult = {
        style: { backgroundColor: "#f0f0f0", opacity: "0.5" },
      };
      expect(result.style?.backgroundColor).toBe("#f0f0f0");
    });

    it("should support label", () => {
      const result: TimeFilterResult = { label: "Holiday" };
      expect(result.label).toBe("Holiday");
    });

    it("should support all fields together", () => {
      const result: TimeFilterResult = {
        hidden: false,
        className: "special-day",
        style: { backgroundColor: "yellow" },
        label: "Special Event",
      };
      expect(result.hidden).toBe(false);
      expect(result.className).toBe("special-day");
      expect(result.style?.backgroundColor).toBe("yellow");
      expect(result.label).toBe("Special Event");
    });
  });

  describe("TimeFilter function", () => {
    it("should work as a filter function returning result", () => {
      const dayFilter: TimeFilter = (date, context) => {
        if (context.isWeekend) {
          return { hidden: true };
        }
        return null;
      };

      const weekendContext: TimeFilterContext = {
        isWeekend: true,
        dayOfWeek: 6,
      };
      const weekdayContext: TimeFilterContext = {
        isWeekend: false,
        dayOfWeek: 1,
      };

      const weekendResult = dayFilter(new Date("2024-01-06"), weekendContext);
      const weekdayResult = dayFilter(new Date("2024-01-01"), weekdayContext);

      expect(weekendResult?.hidden).toBe(true);
      expect(weekdayResult).toBeNull();
    });

    it("should support returning undefined", () => {
      const dayFilter: TimeFilter = () => undefined;

      const result = dayFilter(new Date(), { isWeekend: false, dayOfWeek: 1 });
      expect(result).toBeUndefined();
    });
  });
});

describe("Custom Renderer Context Types", () => {
  describe("SidebarRowRenderContext", () => {
    it("should support task row context", () => {
      const task: GanttTask = {
        id: "task-1",
        name: "Test Task",
        start: "2024-01-01",
        end: "2024-01-05",
      };

      const row: RowItem = {
        type: "task",
        task,
        y: 0,
        height: 48,
        depth: 0,
      };

      const context: SidebarRowRenderContext = {
        row,
        task,
        depth: 0,
      };

      expect(context.row.type).toBe("task");
      expect(context.task?.name).toBe("Test Task");
      expect(context.group).toBeUndefined();
    });

    it("should support group row context", () => {
      const row: RowItem = {
        type: "group",
        group: { id: "group-1", name: "Test Group" },
        y: 0,
        height: 36,
        depth: 0,
      };

      const context: SidebarRowRenderContext = {
        row,
        group: row.group,
        depth: 0,
        isExpanded: true,
      };

      expect(context.row.type).toBe("group");
      expect(context.group?.name).toBe("Test Group");
      expect(context.isExpanded).toBe(true);
    });
  });

  describe("HeaderCellRenderContext", () => {
    it("should have cell and level", () => {
      const cell: HeaderCell = {
        start: new Date("2024-01-01"),
        end: new Date("2024-01-02"),
        x: 0,
        width: 50,
        label: "Jan 1",
        isToday: false,
        isWeekend: false,
      };

      const primaryContext: HeaderCellRenderContext = {
        cell,
        level: "primary",
      };

      const secondaryContext: HeaderCellRenderContext = {
        cell,
        level: "secondary",
      };

      expect(primaryContext.level).toBe("primary");
      expect(secondaryContext.level).toBe("secondary");
      expect(primaryContext.cell.label).toBe("Jan 1");
    });
  });

  describe("CustomDependencyRenderContext", () => {
    it("should have all required fields", () => {
      const fromTask: GanttTask = {
        id: "task-1",
        name: "Task 1",
        start: "2024-01-01",
        end: "2024-01-05",
      };

      const toTask: GanttTask = {
        id: "task-2",
        name: "Task 2",
        start: "2024-01-06",
        end: "2024-01-10",
      };

      const fromCoords: TaskCoordinates = {
        x: 0,
        y: 0,
        width: 100,
        height: 28,
        rowIndex: 0,
        visible: true,
      };

      const toCoords: TaskCoordinates = {
        x: 150,
        y: 48,
        width: 100,
        height: 28,
        rowIndex: 1,
        visible: true,
      };

      const context: CustomDependencyRenderContext = {
        from: fromTask,
        to: toTask,
        fromCoords,
        toCoords,
        path: "M 100 14 C 125 14, 125 62, 150 62",
      };

      expect(context.from.id).toBe("task-1");
      expect(context.to.id).toBe("task-2");
      expect(context.fromCoords.x).toBe(0);
      expect(context.toCoords.x).toBe(150);
      expect(context.path).toContain("M 100 14");
    });
  });
});

describe("CustomRenderers Interface", () => {
  it("should allow all renderers to be optional", () => {
    const emptyRenderers: CustomRenderers = {};
    expect(emptyRenderers.sidebarRow).toBeUndefined();
    expect(emptyRenderers.sidebarHeader).toBeUndefined();
    expect(emptyRenderers.headerCell).toBeUndefined();
    expect(emptyRenderers.dependency).toBeUndefined();
  });

  it("should support sidebarRow renderer", () => {
    const renderers: CustomRenderers = {
      sidebarRow: (ctx) => {
        const div = document.createElement("div");
        div.textContent = ctx.task?.name || ctx.group?.name || "";
        return div;
      },
    };

    const mockContext: SidebarRowRenderContext = {
      row: { type: "task", y: 0, height: 48, depth: 0 },
      task: { id: "1", name: "Test", start: "2024-01-01", end: "2024-01-02" },
      depth: 0,
    };

    const result = renderers.sidebarRow!(mockContext);
    expect(result).toBeInstanceOf(HTMLDivElement);
    expect(result?.textContent).toBe("Test");
  });

  it("should support sidebarHeader renderer", () => {
    const renderers: CustomRenderers = {
      sidebarHeader: () => {
        const header = document.createElement("div");
        header.textContent = "Custom Header";
        return header;
      },
    };

    const result = renderers.sidebarHeader!();
    expect(result).toBeInstanceOf(HTMLDivElement);
    expect(result?.textContent).toBe("Custom Header");
  });

  it("should support headerCell renderer returning null", () => {
    const renderers: CustomRenderers = {
      headerCell: () => null,
    };

    const mockContext: HeaderCellRenderContext = {
      cell: {
        start: new Date(),
        end: new Date(),
        x: 0,
        width: 50,
        label: "Test",
        isToday: false,
        isWeekend: false,
      },
      level: "primary",
    };

    const result = renderers.headerCell!(mockContext);
    expect(result).toBeNull();
  });
});

describe("GanttConfig with new fields", () => {
  it("should accept customRenderers in config", () => {
    const config: GanttConfig = {
      tasks: [],
      customRenderers: {
        sidebarRow: () => document.createElement("div"),
      },
    };

    expect(config.customRenderers).toBeDefined();
    expect(config.customRenderers?.sidebarRow).toBeDefined();
  });

  it("should accept dayFilter in config", () => {
    const config: GanttConfig = {
      tasks: [],
      dayFilter: (date, ctx) => {
        if (ctx.isWeekend) return { hidden: true };
        return null;
      },
    };

    expect(config.dayFilter).toBeDefined();

    const result = config.dayFilter!(new Date(), {
      isWeekend: true,
      dayOfWeek: 6,
    });
    expect(result?.hidden).toBe(true);
  });

  it("should accept both customRenderers and dayFilter together", () => {
    const config: GanttConfig = {
      tasks: [],
      customRenderers: {
        sidebarHeader: () => document.createElement("div"),
        dependency: () => null,
      },
      dayFilter: () => ({ className: "custom-day" }),
    };

    expect(config.customRenderers?.sidebarHeader).toBeDefined();
    expect(config.customRenderers?.dependency).toBeDefined();
    expect(config.dayFilter).toBeDefined();
  });
});
