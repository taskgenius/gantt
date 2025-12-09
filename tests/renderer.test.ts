/**
 * VanillaRenderer tests
 *
 * Tests for the fixed issues:
 * - Event listener cleanup before each render (memory leak fix)
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { VanillaRenderer } from "../src/renderers/VanillaRenderer";
import { GanttEngine } from "../src/core/GanttEngine";
import type { GanttTask } from "../src/types";

describe("VanillaRenderer", () => {
  let container: HTMLElement;
  let engine: GanttEngine;
  let renderer: VanillaRenderer;

  const tasks: GanttTask[] = [
    { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
    { id: "2", name: "Task 2", start: "2024-01-03", end: "2024-01-08" },
  ];

  beforeEach(() => {
    // Create container
    container = document.createElement("div");
    container.id = "gantt-container";
    document.body.appendChild(container);

    // Create engine and renderer
    engine = new GanttEngine({ tasks, viewPreset: "day" });
    renderer = new VanillaRenderer(engine);
  });

  afterEach(() => {
    renderer.destroy();
    document.body.removeChild(container);
  });

  describe("event listener cleanup (memory leak fix)", () => {
    it("should not accumulate global event listeners on multiple renders", () => {
      // Spy on document.addEventListener and removeEventListener
      const addSpy = vi.spyOn(document, "addEventListener");
      const removeSpy = vi.spyOn(document, "removeEventListener");

      // Mount and render
      renderer.mount(container);

      // Count initial listeners
      const initialAddCalls = addSpy.mock.calls.length;

      // Trigger multiple re-renders (simulating engine events)
      renderer.render();
      renderer.render();
      renderer.render();

      // After each render, old listeners should be removed before new ones are added
      // So the net number of active listeners should stay constant

      // Check that removeEventListener was called for cleanup
      expect(removeSpy).toHaveBeenCalled();

      // The number of remove calls should match the pattern:
      // Each render after the first should clean up previous listeners
      const totalRenders = 4; // 1 initial + 3 additional
      const listenersPerRender = 2; // mousemove + mouseup

      // After first render: 2 listeners added, 0 removed
      // After 2nd render: 2 removed, 2 added
      // After 3rd render: 2 removed, 2 added
      // After 4th render: 2 removed, 2 added
      // Total removes: 6 (for 3 re-renders)

      const expectedRemoveCalls = (totalRenders - 1) * listenersPerRender;
      expect(removeSpy.mock.calls.length).toBeGreaterThanOrEqual(
        expectedRemoveCalls,
      );

      addSpy.mockRestore();
      removeSpy.mockRestore();
    });

    it("should cleanup listeners on destroy", () => {
      const removeSpy = vi.spyOn(document, "removeEventListener");

      renderer.mount(container);

      // Destroy should cleanup all listeners
      renderer.destroy();

      // Should have removed mousemove and mouseup listeners
      const removeTypes = removeSpy.mock.calls.map((call) => call[0]);
      expect(removeTypes).toContain("mousemove");
      expect(removeTypes).toContain("mouseup");

      removeSpy.mockRestore();
    });

    it("should not have duplicate event handlers after re-render", () => {
      renderer.mount(container);

      // Create a mock to count handler invocations
      let mouseMoveCount = 0;
      const originalDispatch = document.dispatchEvent.bind(document);

      // Render multiple times
      renderer.render();
      renderer.render();

      // Simulate mouse events by directly testing the engine
      // If there were duplicate handlers, the engine would receive multiple calls
      const dragMoveSpy = vi.spyOn(engine, "updateDrag");

      // Start a drag
      engine.startDrag("1", "move", 0, 0);

      // Dispatch a mousemove event
      const moveEvent = new MouseEvent("mousemove", {
        clientX: 100,
        clientY: 50,
        bubbles: true,
      });
      document.dispatchEvent(moveEvent);

      // If there are no duplicate handlers, updateDrag should be called at most once
      // (It might be called 0 times if the handlers check for drag state)
      expect(dragMoveSpy.mock.calls.length).toBeLessThanOrEqual(1);

      dragMoveSpy.mockRestore();
    });
  });

  describe("render", () => {
    it("should render task bars", () => {
      renderer.mount(container);

      const taskBars = container.querySelectorAll(".gantt__task");
      expect(taskBars.length).toBe(2);
    });

    it("should render sidebar when visible", () => {
      const engineWithSidebar = new GanttEngine({
        tasks,
        viewPreset: "day",
        sidebar: { visible: true, width: 300 },
      });
      const rendererWithSidebar = new VanillaRenderer(engineWithSidebar);

      rendererWithSidebar.mount(container);

      const sidebar = container.querySelector(".gantt__sidebar");
      expect(sidebar).not.toBeNull();

      rendererWithSidebar.destroy();
    });

    it("should render timeline header", () => {
      renderer.mount(container);

      const header = container.querySelector(".gantt__header");
      expect(header).not.toBeNull();
    });

    it("should render today line when enabled", () => {
      const engineWithToday = new GanttEngine({
        tasks: [
          {
            id: "1",
            name: "Current Task",
            start: new Date().toISOString().split("T")[0],
            end: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
              .toISOString()
              .split("T")[0],
          },
        ],
        viewPreset: "day",
        showTodayLine: true,
      });
      const rendererWithToday = new VanillaRenderer(engineWithToday);

      rendererWithToday.mount(container);

      const todayLine = container.querySelector(".gantt__today-marker");
      expect(todayLine).not.toBeNull();

      rendererWithToday.destroy();
    });
  });

  describe("scrollTo", () => {
    it("should scroll to specified position", () => {
      renderer.mount(container);

      // Mock scrollTo since jsdom doesn't support it
      const scrollContainer = container.querySelector(
        ".gantt__scroll-container",
      ) as HTMLElement;
      if (scrollContainer) {
        scrollContainer.scrollTo = vi.fn();
      }

      // Should not throw when calling scrollTo
      expect(() => renderer.scrollTo(100)).not.toThrow();
      expect(() => renderer.scrollTo(100, 50)).not.toThrow();
    });
  });

  describe("getScrollPosition", () => {
    it("should return current scroll position", () => {
      renderer.mount(container);

      const pos = renderer.getScrollPosition();
      expect(pos).toHaveProperty("x");
      expect(pos).toHaveProperty("y");
      expect(typeof pos.x).toBe("number");
      expect(typeof pos.y).toBe("number");
    });

    it("should return zeros when not mounted", () => {
      // Don't mount the renderer
      const unmountedRenderer = new VanillaRenderer(engine);

      const pos = unmountedRenderer.getScrollPosition();
      expect(pos.x).toBe(0);
      expect(pos.y).toBe(0);

      unmountedRenderer.destroy();
    });
  });

  describe("scroll position restoration on re-render", () => {
    it("should capture scroll position before re-render", () => {
      renderer.mount(container);

      // Spy on getScrollPosition to verify it's called during render
      const getScrollSpy = vi.spyOn(renderer, "getScrollPosition");

      // Trigger render
      renderer.render();

      // Verify getScrollPosition was called to capture position before DOM rebuild
      expect(getScrollSpy).toHaveBeenCalled();

      getScrollSpy.mockRestore();
    });

    it("should not schedule scroll restoration when at origin (0, 0)", async () => {
      renderer.mount(container);

      // Mock scroll position at origin
      const getScrollSpy = vi
        .spyOn(renderer, "getScrollPosition")
        .mockReturnValue({ x: 0, y: 0 });

      // Mock requestAnimationFrame to track if it's called for scroll restoration
      const rafCalls: FrameRequestCallback[] = [];
      const originalRaf = globalThis.requestAnimationFrame;
      globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
        rafCalls.push(cb);
        return rafCalls.length;
      };

      // Trigger render
      renderer.render();

      // No rAF should be scheduled for scroll restoration at origin (optimization)
      // Note: there may be other rAF calls, but scroll restoration is skipped at (0,0)
      expect(rafCalls.length).toBe(0);

      globalThis.requestAnimationFrame = originalRaf;
      getScrollSpy.mockRestore();
    });

    it("should use requestAnimationFrame for scroll restoration", async () => {
      renderer.mount(container);

      // Mock scroll position
      const getScrollSpy = vi
        .spyOn(renderer, "getScrollPosition")
        .mockReturnValue({ x: 50, y: 100 });

      // Track rAF calls
      let rafCallback: FrameRequestCallback | null = null;
      const originalRaf = globalThis.requestAnimationFrame;
      globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
        rafCallback = cb;
        return 1;
      };

      // Verify scrollTo is NOT called (direct assignment via rAF is used)
      const scrollToSpy = vi.spyOn(renderer, "scrollTo");

      // Trigger render
      renderer.render();

      // scrollTo should NOT be called - rAF with direct assignment is used
      expect(scrollToSpy).not.toHaveBeenCalled();

      // rAF should have been scheduled for non-zero scroll position
      expect(rafCallback).not.toBeNull();

      globalThis.requestAnimationFrame = originalRaf;
      getScrollSpy.mockRestore();
      scrollToSpy.mockRestore();
    });
  });

  describe("sidebar click to scroll (Feature: scrollToTask)", () => {
    it("should have scrollToTask method", () => {
      renderer.mount(container);
      expect(typeof renderer.scrollToTask).toBe("function");
    });

    it("should scroll to task position when scrollToTask is called", () => {
      renderer.mount(container);

      // Mock scrollTo
      const scrollToSpy = vi
        .spyOn(renderer, "scrollTo")
        .mockImplementation(() => {});

      // Call scrollToTask with a task
      const task = tasks[0]!;
      renderer.scrollToTask(task);

      // Verify scrollTo was called
      expect(scrollToSpy).toHaveBeenCalled();
      // First argument should be a number (x position)
      expect(typeof scrollToSpy.mock.calls[0]![0]).toBe("number");

      scrollToSpy.mockRestore();
    });

    it("should render clickable task rows in sidebar", () => {
      const engineWithSidebar = new GanttEngine({
        tasks,
        viewPreset: "day",
        sidebar: { visible: true, width: 300 },
      });
      const rendererWithSidebar = new VanillaRenderer(engineWithSidebar);

      rendererWithSidebar.mount(container);

      // Find sidebar rows (cursor is now handled by CSS class, not inline style)
      const sidebarRows = container.querySelectorAll(".gantt__sidebar-row");
      expect(sidebarRows.length).toBeGreaterThan(0);

      // Task rows don't have --group modifier class
      const taskRows = Array.from(sidebarRows).filter((row) => {
        return !row.classList.contains("gantt__sidebar-row--group");
      });
      expect(taskRows.length).toBe(2); // We have 2 tasks

      rendererWithSidebar.destroy();
    });

    it("should call scrollToTask when clicking sidebar task row", () => {
      const engineWithSidebar = new GanttEngine({
        tasks,
        viewPreset: "day",
        sidebar: { visible: true, width: 300 },
      });
      const rendererWithSidebar = new VanillaRenderer(engineWithSidebar);

      rendererWithSidebar.mount(container);

      // Spy on scrollToTask
      const scrollToTaskSpy = vi
        .spyOn(rendererWithSidebar, "scrollToTask")
        .mockImplementation(() => {});

      // Find and click a task row (not a group row)
      const sidebarRows = container.querySelectorAll(".gantt__sidebar-row");
      const taskRow = Array.from(sidebarRows).find((row) => {
        return !row.classList.contains("gantt__sidebar-row--group");
      }) as HTMLElement;

      expect(taskRow).not.toBeNull();
      taskRow.click();

      // Verify scrollToTask was called
      expect(scrollToTaskSpy).toHaveBeenCalled();

      scrollToTaskSpy.mockRestore();
      rendererWithSidebar.destroy();
    });
  });

  describe("custom sidebar renderers", () => {
    it("should use custom sidebarHeader renderer when provided", () => {
      const customHeader = document.createElement("div");
      customHeader.className = "custom-header";
      customHeader.textContent = "My Custom Header";

      const engineWithCustom = new GanttEngine({
        tasks,
        viewPreset: "day",
        sidebar: { visible: true, width: 300 },
        customRenderers: {
          sidebarHeader: () => customHeader,
        },
      });
      const rendererWithCustom = new VanillaRenderer(engineWithCustom);

      rendererWithCustom.mount(container);

      // Find custom header
      const header = container.querySelector(".custom-header");
      expect(header).not.toBeNull();
      expect(header?.textContent).toBe("My Custom Header");

      rendererWithCustom.destroy();
    });

    it("should fall back to default header when custom returns null", () => {
      const engineWithNull = new GanttEngine({
        tasks,
        viewPreset: "day",
        sidebar: { visible: true, width: 300 },
        customRenderers: {
          sidebarHeader: () => null,
        },
      });
      const rendererWithNull = new VanillaRenderer(engineWithNull);

      rendererWithNull.mount(container);

      // Should have default header
      const header = container.querySelector(".gantt__sidebar-header");
      expect(header).not.toBeNull();
      expect(header?.textContent).toBe("Task Name");

      rendererWithNull.destroy();
    });

    it("should use custom sidebarRow renderer when provided", () => {
      const engineWithCustomRow = new GanttEngine({
        tasks,
        viewPreset: "day",
        sidebar: { visible: true, width: 300 },
        customRenderers: {
          sidebarRow: (ctx) => {
            const div = document.createElement("div");
            div.className = "custom-row";
            div.textContent = ctx.task?.name || ctx.group?.name || "Unknown";
            return div;
          },
        },
      });
      const rendererWithCustomRow = new VanillaRenderer(engineWithCustomRow);

      rendererWithCustomRow.mount(container);

      // Find custom rows
      const customRows = container.querySelectorAll(".custom-row");
      expect(customRows.length).toBe(2); // 2 tasks

      rendererWithCustomRow.destroy();
    });

    it("should attach events to custom sidebar rows", () => {
      const engineWithCustomRow = new GanttEngine({
        tasks,
        viewPreset: "day",
        sidebar: { visible: true, width: 300 },
        customRenderers: {
          sidebarRow: (ctx) => {
            const div = document.createElement("div");
            div.className = "custom-row";
            div.textContent = ctx.task?.name || "";
            return div;
          },
        },
      });
      const rendererWithCustomRow = new VanillaRenderer(engineWithCustomRow);

      rendererWithCustomRow.mount(container);

      // Spy on scrollToTask
      const scrollToTaskSpy = vi
        .spyOn(rendererWithCustomRow, "scrollToTask")
        .mockImplementation(() => {});

      // Click custom row
      const customRow = container.querySelector(".custom-row") as HTMLElement;
      expect(customRow).not.toBeNull();
      customRow.click();

      // Should have called scrollToTask
      expect(scrollToTaskSpy).toHaveBeenCalled();

      scrollToTaskSpy.mockRestore();
      rendererWithCustomRow.destroy();
    });
  });

  describe("custom header cell renderer", () => {
    it("should use custom headerCell renderer when provided", () => {
      const engineWithCustomHeader = new GanttEngine({
        tasks,
        viewPreset: "day",
        customRenderers: {
          headerCell: (ctx) => {
            const div = document.createElement("div");
            div.className = `custom-header-cell custom-header-cell--${ctx.level}`;
            div.textContent = `${ctx.level}: ${ctx.cell.label}`;
            return div;
          },
        },
      });
      const rendererWithCustomHeader = new VanillaRenderer(
        engineWithCustomHeader,
      );

      rendererWithCustomHeader.mount(container);

      // Find custom header cells
      const primaryCells = container.querySelectorAll(
        ".custom-header-cell--primary",
      );
      const secondaryCells = container.querySelectorAll(
        ".custom-header-cell--secondary",
      );

      expect(primaryCells.length).toBeGreaterThan(0);
      expect(secondaryCells.length).toBeGreaterThan(0);

      // Check that the label includes the level prefix
      expect(primaryCells[0]?.textContent).toContain("primary:");
      expect(secondaryCells[0]?.textContent).toContain("secondary:");

      rendererWithCustomHeader.destroy();
    });

    it("should fall back to default header cell when custom returns null", () => {
      const engineWithNullHeader = new GanttEngine({
        tasks,
        viewPreset: "day",
        customRenderers: {
          headerCell: () => null,
        },
      });
      const rendererWithNullHeader = new VanillaRenderer(engineWithNullHeader);

      rendererWithNullHeader.mount(container);

      // Should have default header cells
      const defaultCells = container.querySelectorAll(".gantt__header-cell");
      expect(defaultCells.length).toBeGreaterThan(0);

      rendererWithNullHeader.destroy();
    });

    it("should position custom header cells correctly", () => {
      const engineWithCustomHeader = new GanttEngine({
        tasks,
        viewPreset: "day",
        customRenderers: {
          headerCell: (ctx) => {
            const div = document.createElement("div");
            div.className = "custom-positioned-cell";
            div.textContent = ctx.cell.label;
            return div;
          },
        },
      });
      const rendererWithCustomHeader = new VanillaRenderer(
        engineWithCustomHeader,
      );

      rendererWithCustomHeader.mount(container);

      // Check that custom cells have position styles
      const cells = container.querySelectorAll(".custom-positioned-cell");
      expect(cells.length).toBeGreaterThan(0);

      const firstCell = cells[0] as HTMLElement;
      expect(firstCell.style.position).toBe("absolute");
      expect(firstCell.style.left).not.toBe("");
      expect(firstCell.style.width).not.toBe("");

      rendererWithCustomHeader.destroy();
    });
  });

  describe("custom dependency renderer", () => {
    const tasksWithDependencies: GanttTask[] = [
      { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
      {
        id: "2",
        name: "Task 2",
        start: "2024-01-06",
        end: "2024-01-10",
        dependencies: ["1"],
      },
    ];

    it("should use custom dependency renderer when provided", () => {
      const customRenderCalls: Array<{
        fromId: string;
        toId: string;
        path: string;
      }> = [];

      const engineWithCustomDep = new GanttEngine({
        tasks: tasksWithDependencies,
        viewPreset: "day",
        dependencies: { enabled: true },
        customRenderers: {
          dependency: (ctx) => {
            // Track the call
            customRenderCalls.push({
              fromId: ctx.from.id,
              toId: ctx.to.id,
              path: ctx.path,
            });

            // Create custom SVG path with special styling
            const path = document.createElementNS(
              "http://www.w3.org/2000/svg",
              "path",
            );
            path.setAttribute("d", ctx.path);
            path.setAttribute("class", "custom-dependency-path");
            path.setAttribute("stroke", "#ff0000");
            path.setAttribute("stroke-width", "3");
            path.setAttribute("fill", "none");
            return path;
          },
        },
      });
      const rendererWithCustomDep = new VanillaRenderer(engineWithCustomDep);

      rendererWithCustomDep.mount(container);

      // Verify custom renderer was called
      expect(customRenderCalls.length).toBe(1);
      expect(customRenderCalls[0]!.fromId).toBe("1");
      expect(customRenderCalls[0]!.toId).toBe("2");
      expect(customRenderCalls[0]!.path).toBeTruthy();

      // Verify custom path was rendered
      const customPaths = container.querySelectorAll(".custom-dependency-path");
      expect(customPaths.length).toBe(1);

      const customPath = customPaths[0] as SVGPathElement;
      expect(customPath.getAttribute("stroke")).toBe("#ff0000");
      expect(customPath.getAttribute("stroke-width")).toBe("3");

      rendererWithCustomDep.destroy();
    });

    it("should fall back to default when custom dependency renderer returns null", () => {
      const engineWithNullDep = new GanttEngine({
        tasks: tasksWithDependencies,
        viewPreset: "day",
        dependencies: { enabled: true },
        customRenderers: {
          dependency: () => null,
        },
      });
      const rendererWithNullDep = new VanillaRenderer(engineWithNullDep);

      rendererWithNullDep.mount(container);

      // Should have default path (no custom class)
      const svg = container.querySelector(".gantt__dependencies");
      expect(svg).not.toBeNull();

      const paths = svg?.querySelectorAll("path:not([id])");
      // Should have at least one path (the dependency line, excluding marker paths)
      expect(paths?.length).toBeGreaterThan(0);

      // Default paths should not have the custom class
      const customPaths = container.querySelectorAll(".custom-dependency-path");
      expect(customPaths.length).toBe(0);

      rendererWithNullDep.destroy();
    });

    it("should provide correct context to custom dependency renderer", () => {
      let capturedContext: {
        from: GanttTask;
        to: GanttTask;
        fromCoords: { x: number; width: number };
        toCoords: { x: number; width: number };
        path: string;
      } | null = null;

      const engineWithContextCheck = new GanttEngine({
        tasks: tasksWithDependencies,
        viewPreset: "day",
        dependencies: { enabled: true },
        customRenderers: {
          dependency: (ctx) => {
            capturedContext = {
              from: ctx.from,
              to: ctx.to,
              fromCoords: { x: ctx.fromCoords.x, width: ctx.fromCoords.width },
              toCoords: { x: ctx.toCoords.x, width: ctx.toCoords.width },
              path: ctx.path,
            };
            return null; // Use default rendering
          },
        },
      });
      const rendererWithContextCheck = new VanillaRenderer(
        engineWithContextCheck,
      );

      rendererWithContextCheck.mount(container);

      // Verify context was provided
      expect(capturedContext).not.toBeNull();
      expect(capturedContext!.from.id).toBe("1");
      expect(capturedContext!.from.name).toBe("Task 1");
      expect(capturedContext!.to.id).toBe("2");
      expect(capturedContext!.to.name).toBe("Task 2");

      // Verify coordinates are provided
      expect(typeof capturedContext!.fromCoords.x).toBe("number");
      expect(typeof capturedContext!.fromCoords.width).toBe("number");
      expect(typeof capturedContext!.toCoords.x).toBe("number");
      expect(typeof capturedContext!.toCoords.width).toBe("number");

      // Verify path string is provided
      expect(capturedContext!.path).toBeTruthy();
      expect(capturedContext!.path.startsWith("M")).toBe(true);

      rendererWithContextCheck.destroy();
    });

    it("should render multiple custom dependencies correctly", () => {
      const tasksWithMultipleDeps: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-03" },
        { id: "2", name: "Task 2", start: "2024-01-02", end: "2024-01-04" },
        {
          id: "3",
          name: "Task 3",
          start: "2024-01-05",
          end: "2024-01-07",
          dependencies: ["1", "2"],
        },
      ];

      let renderCount = 0;

      const engineWithMultipleDeps = new GanttEngine({
        tasks: tasksWithMultipleDeps,
        viewPreset: "day",
        dependencies: { enabled: true },
        customRenderers: {
          dependency: (ctx) => {
            renderCount++;
            const path = document.createElementNS(
              "http://www.w3.org/2000/svg",
              "path",
            );
            path.setAttribute("d", ctx.path);
            path.setAttribute("class", `custom-dep custom-dep--${ctx.from.id}`);
            path.setAttribute("fill", "none");
            path.setAttribute("stroke", "#333");
            return path;
          },
        },
      });
      const rendererWithMultipleDeps = new VanillaRenderer(
        engineWithMultipleDeps,
      );

      rendererWithMultipleDeps.mount(container);

      // Should render 2 dependencies (1->3 and 2->3)
      expect(renderCount).toBe(2);

      const dep1 = container.querySelector(".custom-dep--1");
      const dep2 = container.querySelector(".custom-dep--2");
      expect(dep1).not.toBeNull();
      expect(dep2).not.toBeNull();

      rendererWithMultipleDeps.destroy();
    });
  });

  describe("dayFilter styling", () => {
    it("should apply custom className to header cells via dayFilter", () => {
      const engineWithDayFilter = new GanttEngine({
        tasks,
        viewPreset: "day",
        dayFilter: (date, ctx) => {
          // Mark Mondays with a special class
          if (ctx.dayOfWeek === 1) {
            return { className: "monday-highlight" };
          }
          return null;
        },
      });
      const rendererWithDayFilter = new VanillaRenderer(engineWithDayFilter);

      rendererWithDayFilter.mount(container);

      // Find header cells with the custom class
      const mondayCells = container.querySelectorAll(
        ".gantt__header-cell.monday-highlight",
      );
      expect(mondayCells.length).toBeGreaterThan(0);

      rendererWithDayFilter.destroy();
    });

    it("should apply custom inline styles to header cells via dayFilter", () => {
      const engineWithStyles = new GanttEngine({
        tasks,
        viewPreset: "day",
        dayFilter: (date, ctx) => {
          // Highlight weekends with red background
          if (ctx.isWeekend) {
            return { style: { backgroundColor: "rgba(255, 0, 0, 0.2)" } };
          }
          return null;
        },
      });
      const rendererWithStyles = new VanillaRenderer(engineWithStyles);

      rendererWithStyles.mount(container);

      // Find secondary header cells (day level)
      const secondaryCells = container.querySelectorAll(
        ".gantt__header-cell--secondary",
      );
      expect(secondaryCells.length).toBeGreaterThan(0);

      // Check that some cells have the custom background
      const styledCells = Array.from(secondaryCells).filter((cell) => {
        const el = cell as HTMLElement;
        return el.style.backgroundColor === "rgba(255, 0, 0, 0.2)";
      });
      expect(styledCells.length).toBeGreaterThan(0);

      rendererWithStyles.destroy();
    });

    it("should apply custom label to header cells via dayFilter", () => {
      const engineWithLabel = new GanttEngine({
        tasks,
        viewPreset: "day",
        dayFilter: (date, ctx) => {
          // Replace Sunday label
          if (ctx.dayOfWeek === 0) {
            return { label: "休" };
          }
          return null;
        },
      });
      const rendererWithLabel = new VanillaRenderer(engineWithLabel);

      rendererWithLabel.mount(container);

      // Find header cells with the custom label
      const secondaryCells = container.querySelectorAll(
        ".gantt__header-cell--secondary",
      );
      const sundayCells = Array.from(secondaryCells).filter(
        (cell) => cell.textContent === "休",
      );
      expect(sundayCells.length).toBeGreaterThan(0);

      rendererWithLabel.destroy();
    });

    it("should apply className to grid column overlays via dayFilter", () => {
      const engineWithGridFilter = new GanttEngine({
        tasks,
        viewPreset: "day",
        dayFilter: (date, ctx) => {
          // Mark Fridays with a special class
          if (ctx.dayOfWeek === 5) {
            return { className: "friday-column" };
          }
          return null;
        },
      });
      const rendererWithGridFilter = new VanillaRenderer(engineWithGridFilter);

      rendererWithGridFilter.mount(container);

      // Find grid column overlays with the custom class
      const fridayColumns = container.querySelectorAll(
        ".gantt__column-overlay.friday-column",
      );
      expect(fridayColumns.length).toBeGreaterThan(0);

      rendererWithGridFilter.destroy();
    });

    it("should apply inline styles to grid column overlays via dayFilter", () => {
      const engineWithGridStyles = new GanttEngine({
        tasks,
        viewPreset: "day",
        dayFilter: (date, ctx) => {
          // Highlight specific days with custom background
          if (ctx.dayOfWeek === 3) {
            // Wednesday
            return { style: { backgroundColor: "rgba(0, 255, 0, 0.1)" } };
          }
          return null;
        },
      });
      const rendererWithGridStyles = new VanillaRenderer(engineWithGridStyles);

      rendererWithGridStyles.mount(container);

      // Find grid column overlays with the custom style
      const overlays = container.querySelectorAll(".gantt__column-overlay");
      const styledOverlays = Array.from(overlays).filter((overlay) => {
        const el = overlay as HTMLElement;
        return el.style.backgroundColor === "rgba(0, 255, 0, 0.1)";
      });
      expect(styledOverlays.length).toBeGreaterThan(0);

      rendererWithGridStyles.destroy();
    });

    it("should provide correct context to dayFilter", () => {
      const capturedContexts: Array<{
        date: Date;
        isWeekend: boolean;
        dayOfWeek: number;
        weekOfYear?: number;
        monthOfYear?: number;
        year?: number;
      }> = [];

      const engineWithContextCheck = new GanttEngine({
        tasks,
        viewPreset: "day",
        dayFilter: (date, ctx) => {
          capturedContexts.push({
            date: new Date(date),
            isWeekend: ctx.isWeekend,
            dayOfWeek: ctx.dayOfWeek,
            weekOfYear: ctx.weekOfYear,
            monthOfYear: ctx.monthOfYear,
            year: ctx.year,
          });
          return null;
        },
      });
      const rendererWithContextCheck = new VanillaRenderer(
        engineWithContextCheck,
      );

      rendererWithContextCheck.mount(container);

      // Should have captured contexts for multiple days
      expect(capturedContexts.length).toBeGreaterThan(0);

      // Verify context structure
      const firstContext = capturedContexts[0]!;
      expect(typeof firstContext.isWeekend).toBe("boolean");
      expect(typeof firstContext.dayOfWeek).toBe("number");
      expect(firstContext.dayOfWeek).toBeGreaterThanOrEqual(0);
      expect(firstContext.dayOfWeek).toBeLessThanOrEqual(6);
      expect(typeof firstContext.weekOfYear).toBe("number");
      expect(typeof firstContext.monthOfYear).toBe("number");
      expect(firstContext.monthOfYear).toBeGreaterThanOrEqual(1);
      expect(firstContext.monthOfYear).toBeLessThanOrEqual(12);
      expect(typeof firstContext.year).toBe("number");

      rendererWithContextCheck.destroy();
    });

    it("should combine weekend overlay with dayFilter styles", () => {
      const engineWithCombined = new GanttEngine({
        tasks,
        viewPreset: "day",
        showNonWorkingTime: true,
        dayFilter: (date, ctx) => {
          if (ctx.isWeekend) {
            return { className: "custom-weekend" };
          }
          return null;
        },
      });
      const rendererWithCombined = new VanillaRenderer(engineWithCombined);

      rendererWithCombined.mount(container);

      // Find overlays that have both weekend class and custom class
      const combinedOverlays = container.querySelectorAll(
        ".gantt__weekend-overlay.custom-weekend",
      );
      expect(combinedOverlays.length).toBeGreaterThan(0);

      rendererWithCombined.destroy();
    });
  });
});
