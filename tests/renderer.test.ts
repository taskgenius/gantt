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
    it("should restore scroll position after re-render", () => {
      renderer.mount(container);

      // Mock scroll position to return non-zero values
      const getScrollSpy = vi
        .spyOn(renderer, "getScrollPosition")
        .mockReturnValue({ x: 123, y: 456 });

      // Mock the scrollTo method to track calls
      const scrollToSpy = vi
        .spyOn(renderer, "scrollTo")
        .mockImplementation(() => {
          // No-op implementation for testing
        });

      // Trigger render (which should capture scroll position, clear DOM, rebuild, then restore)
      renderer.render();

      // Verify that scrollTo was called with the captured position and instant=true
      expect(scrollToSpy).toHaveBeenCalledWith(123, 456, true);

      getScrollSpy.mockRestore();
      scrollToSpy.mockRestore();
    });

    it("should not restore scroll position when at origin (0, 0)", () => {
      renderer.mount(container);

      // Mock scroll position at origin
      const getScrollSpy = vi
        .spyOn(renderer, "getScrollPosition")
        .mockReturnValue({ x: 0, y: 0 });
      const scrollToSpy = vi
        .spyOn(renderer, "scrollTo")
        .mockImplementation(() => {
          // No-op implementation for testing
        });

      // Trigger render
      renderer.render();

      // Verify that scrollTo was NOT called (optimization for origin position)
      expect(scrollToSpy).not.toHaveBeenCalled();

      getScrollSpy.mockRestore();
      scrollToSpy.mockRestore();
    });

    it("should use instant scroll behavior for position restoration", () => {
      renderer.mount(container);

      // Mock scroll position
      const getScrollSpy = vi
        .spyOn(renderer, "getScrollPosition")
        .mockReturnValue({ x: 50, y: 100 });

      // Track calls to the actual scrollTo method
      let capturedInstantFlag: boolean | undefined;
      const scrollToSpy = vi
        .spyOn(renderer, "scrollTo")
        .mockImplementation((x, y, instant) => {
          capturedInstantFlag = instant;
        });

      // Trigger render
      renderer.render();

      // Verify scrollTo was called with instant=true
      expect(scrollToSpy).toHaveBeenCalledWith(50, 100, true);
      expect(capturedInstantFlag).toBe(true);

      getScrollSpy.mockRestore();
      scrollToSpy.mockRestore();
    });
  });
});
