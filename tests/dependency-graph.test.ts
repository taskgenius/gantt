/**
 * DependencyGraph unit tests
 *
 * Comprehensive tests for DAG operations including building,
 * edge manipulation, traversal algorithms, cycle detection,
 * and topological sorting.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { DependencyGraph } from "../src/core/DependencyGraph";
import type { GanttTask } from "../src/types";

describe("DependencyGraph", () => {
  let graph: DependencyGraph;

  beforeEach(() => {
    graph = new DependencyGraph();
  });

  // ===========================================================================
  // Building from Tasks
  // ===========================================================================

  describe("buildFromTasks", () => {
    it("should build graph from tasks with dependencies", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
        { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", dependencies: ["1"] },
        { id: "3", name: "Task 3", start: "2024-01-11", end: "2024-01-15", dependencies: ["2"] },
      ];

      graph.buildFromTasks(tasks);

      expect(graph.size).toBe(3);
      expect(graph.edgeCount).toBe(2);
    });

    it("should handle tasks without dependencies", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
        { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10" },
      ];

      graph.buildFromTasks(tasks);

      expect(graph.size).toBe(2);
      expect(graph.edgeCount).toBe(0);
    });

    it("should handle multiple dependencies per task", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
        { id: "2", name: "Task 2", start: "2024-01-01", end: "2024-01-05" },
        { id: "3", name: "Task 3", start: "2024-01-06", end: "2024-01-10", dependencies: ["1", "2"] },
      ];

      graph.buildFromTasks(tasks);

      expect(graph.edgeCount).toBe(2);
      expect(graph.getDirectPredecessors("3")).toContain("1");
      expect(graph.getDirectPredecessors("3")).toContain("2");
    });

    it("should ignore dependencies to non-existent tasks", () => {
      const tasks: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
        { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", dependencies: ["non-existent"] },
      ];

      graph.buildFromTasks(tasks);

      expect(graph.size).toBe(2);
      expect(graph.edgeCount).toBe(0);
    });

    it("should clear previous graph when rebuilding", () => {
      const tasks1: GanttTask[] = [
        { id: "1", name: "Task 1", start: "2024-01-01", end: "2024-01-05" },
        { id: "2", name: "Task 2", start: "2024-01-06", end: "2024-01-10", dependencies: ["1"] },
      ];

      const tasks2: GanttTask[] = [
        { id: "3", name: "Task 3", start: "2024-01-01", end: "2024-01-05" },
      ];

      graph.buildFromTasks(tasks1);
      graph.buildFromTasks(tasks2);

      expect(graph.size).toBe(1);
      expect(graph.hasNode("1")).toBe(false);
      expect(graph.hasNode("3")).toBe(true);
    });

    it("should handle empty task array", () => {
      graph.buildFromTasks([]);

      expect(graph.size).toBe(0);
      expect(graph.edgeCount).toBe(0);
    });
  });

  // ===========================================================================
  // Edge Operations
  // ===========================================================================

  describe("Edge Operations", () => {
    describe("addEdge", () => {
      it("should add an edge between two nodes", () => {
        graph.addEdge("1", "2");

        expect(graph.hasEdge("1", "2")).toBe(true);
        expect(graph.edgeCount).toBe(1);
      });

      it("should create nodes if they don't exist", () => {
        graph.addEdge("1", "2");

        expect(graph.hasNode("1")).toBe(true);
        expect(graph.hasNode("2")).toBe(true);
      });

      it("should not duplicate edges", () => {
        graph.addEdge("1", "2");
        graph.addEdge("1", "2");

        expect(graph.edgeCount).toBe(1);
      });

      it("should allow multiple edges from same source", () => {
        graph.addEdge("1", "2");
        graph.addEdge("1", "3");

        expect(graph.edgeCount).toBe(2);
        expect(graph.getDirectSuccessors("1")).toContain("2");
        expect(graph.getDirectSuccessors("1")).toContain("3");
      });
    });

    describe("removeEdge", () => {
      beforeEach(() => {
        graph.addEdge("1", "2");
        graph.addEdge("1", "3");
      });

      it("should remove an existing edge", () => {
        graph.removeEdge("1", "2");

        expect(graph.hasEdge("1", "2")).toBe(false);
        expect(graph.hasEdge("1", "3")).toBe(true);
      });

      it("should not fail when removing non-existent edge", () => {
        expect(() => graph.removeEdge("1", "4")).not.toThrow();
      });
    });

    describe("removeNode", () => {
      beforeEach(() => {
        graph.addEdge("1", "2");
        graph.addEdge("2", "3");
        graph.addEdge("1", "3");
      });

      it("should remove a node and all its edges", () => {
        graph.removeNode("2");

        expect(graph.hasNode("2")).toBe(false);
        expect(graph.hasEdge("1", "2")).toBe(false);
        expect(graph.hasEdge("2", "3")).toBe(false);
        expect(graph.hasEdge("1", "3")).toBe(true);
      });

      it("should not fail when removing non-existent node", () => {
        expect(() => graph.removeNode("non-existent")).not.toThrow();
      });
    });

    describe("hasEdge", () => {
      it("should return true for existing edge", () => {
        graph.addEdge("1", "2");

        expect(graph.hasEdge("1", "2")).toBe(true);
      });

      it("should return false for non-existent edge", () => {
        graph.addEdge("1", "2");

        expect(graph.hasEdge("2", "1")).toBe(false);
        expect(graph.hasEdge("1", "3")).toBe(false);
      });
    });
  });

  // ===========================================================================
  // Traversal Algorithms
  // ===========================================================================

  describe("Traversal Algorithms", () => {
    /**
     * Test graph structure:
     *     1
     *    / \
     *   2   3
     *    \ /
     *     4
     *     |
     *     5
     */
    beforeEach(() => {
      graph.addEdge("1", "2");
      graph.addEdge("1", "3");
      graph.addEdge("2", "4");
      graph.addEdge("3", "4");
      graph.addEdge("4", "5");
    });

    describe("getDirectSuccessors", () => {
      it("should return direct successors", () => {
        const successors = graph.getDirectSuccessors("1");

        expect(successors).toContain("2");
        expect(successors).toContain("3");
        expect(successors.length).toBe(2);
      });

      it("should return empty array for leaf nodes", () => {
        const successors = graph.getDirectSuccessors("5");

        expect(successors).toEqual([]);
      });

      it("should return empty array for non-existent node", () => {
        const successors = graph.getDirectSuccessors("non-existent");

        expect(successors).toEqual([]);
      });
    });

    describe("getDirectPredecessors", () => {
      it("should return direct predecessors", () => {
        const predecessors = graph.getDirectPredecessors("4");

        expect(predecessors).toContain("2");
        expect(predecessors).toContain("3");
        expect(predecessors.length).toBe(2);
      });

      it("should return empty array for root nodes", () => {
        const predecessors = graph.getDirectPredecessors("1");

        expect(predecessors).toEqual([]);
      });
    });

    describe("getDownstream", () => {
      it("should return all transitive successors", () => {
        const downstream = graph.getDownstream("1");

        expect(downstream).toContain("2");
        expect(downstream).toContain("3");
        expect(downstream).toContain("4");
        expect(downstream).toContain("5");
        expect(downstream.length).toBe(4);
      });

      it("should not include the source node", () => {
        const downstream = graph.getDownstream("1");

        expect(downstream).not.toContain("1");
      });

      it("should return empty array for leaf nodes", () => {
        const downstream = graph.getDownstream("5");

        expect(downstream).toEqual([]);
      });

      it("should handle diamond dependencies correctly", () => {
        const downstream = graph.getDownstream("2");

        expect(downstream).toContain("4");
        expect(downstream).toContain("5");
        // Should not duplicate nodes
        expect(downstream.filter((n) => n === "4").length).toBe(1);
      });
    });

    describe("getUpstream", () => {
      it("should return all transitive predecessors", () => {
        const upstream = graph.getUpstream("5");

        expect(upstream).toContain("4");
        expect(upstream).toContain("2");
        expect(upstream).toContain("3");
        expect(upstream).toContain("1");
        expect(upstream.length).toBe(4);
      });

      it("should not include the source node", () => {
        const upstream = graph.getUpstream("5");

        expect(upstream).not.toContain("5");
      });

      it("should return empty array for root nodes", () => {
        const upstream = graph.getUpstream("1");

        expect(upstream).toEqual([]);
      });
    });

    describe("getAllEdges", () => {
      it("should return all edges as pairs", () => {
        const edges = graph.getAllEdges();

        expect(edges.length).toBe(5);
        expect(edges).toContainEqual(["1", "2"]);
        expect(edges).toContainEqual(["1", "3"]);
        expect(edges).toContainEqual(["2", "4"]);
        expect(edges).toContainEqual(["3", "4"]);
        expect(edges).toContainEqual(["4", "5"]);
      });
    });
  });

  // ===========================================================================
  // Cycle Detection
  // ===========================================================================

  describe("Cycle Detection", () => {
    describe("hasCycle", () => {
      it("should return false for acyclic graph", () => {
        graph.addEdge("1", "2");
        graph.addEdge("2", "3");
        graph.addEdge("1", "3");

        expect(graph.hasCycle()).toBe(false);
      });

      it("should return true for simple cycle", () => {
        graph.addEdge("1", "2");
        graph.addEdge("2", "3");
        graph.addEdge("3", "1");

        expect(graph.hasCycle()).toBe(true);
      });

      it("should return true for self-loop", () => {
        graph.addEdge("1", "1");

        expect(graph.hasCycle()).toBe(true);
      });

      it("should detect cycle in complex graph", () => {
        graph.addEdge("1", "2");
        graph.addEdge("2", "3");
        graph.addEdge("3", "4");
        graph.addEdge("4", "2"); // Creates cycle: 2 -> 3 -> 4 -> 2

        expect(graph.hasCycle()).toBe(true);
      });

      it("should return false for empty graph", () => {
        expect(graph.hasCycle()).toBe(false);
      });

      it("should return false for disconnected acyclic graph", () => {
        graph.addEdge("1", "2");
        graph.addEdge("3", "4");

        expect(graph.hasCycle()).toBe(false);
      });
    });

    describe("wouldCreateCycle", () => {
      beforeEach(() => {
        graph.addEdge("1", "2");
        graph.addEdge("2", "3");
      });

      it("should return true if edge would create cycle", () => {
        expect(graph.wouldCreateCycle("3", "1")).toBe(true);
      });

      it("should return false if edge would not create cycle", () => {
        expect(graph.wouldCreateCycle("1", "3")).toBe(false);
      });

      it("should return true for self-loop", () => {
        expect(graph.wouldCreateCycle("1", "1")).toBe(true);
      });

      it("should return false for new nodes", () => {
        expect(graph.wouldCreateCycle("4", "5")).toBe(false);
      });
    });
  });

  // ===========================================================================
  // Topological Sort
  // ===========================================================================

  describe("Topological Sort", () => {
    describe("topologicalSort", () => {
      it("should return valid topological order", () => {
        graph.addEdge("1", "2");
        graph.addEdge("1", "3");
        graph.addEdge("2", "4");
        graph.addEdge("3", "4");

        const order = graph.topologicalSort();

        expect(order).not.toBeNull();
        expect(order!.length).toBe(4);

        // Verify order is valid: for each edge (u, v), u comes before v
        const indexOf = (id: string) => order!.indexOf(id);
        expect(indexOf("1")).toBeLessThan(indexOf("2"));
        expect(indexOf("1")).toBeLessThan(indexOf("3"));
        expect(indexOf("2")).toBeLessThan(indexOf("4"));
        expect(indexOf("3")).toBeLessThan(indexOf("4"));
      });

      it("should return null for cyclic graph", () => {
        graph.addEdge("1", "2");
        graph.addEdge("2", "3");
        graph.addEdge("3", "1");

        const order = graph.topologicalSort();

        expect(order).toBeNull();
      });

      it("should handle disconnected components", () => {
        graph.addEdge("1", "2");
        graph.addEdge("3", "4");

        const order = graph.topologicalSort();

        expect(order).not.toBeNull();
        expect(order!.length).toBe(4);
        expect(order!.indexOf("1")).toBeLessThan(order!.indexOf("2"));
        expect(order!.indexOf("3")).toBeLessThan(order!.indexOf("4"));
      });

      it("should return empty array for empty graph", () => {
        const order = graph.topologicalSort();

        expect(order).toEqual([]);
      });
    });
  });

  // ===========================================================================
  // Root and Leaf Nodes
  // ===========================================================================

  describe("Root and Leaf Nodes", () => {
    beforeEach(() => {
      graph.addEdge("1", "2");
      graph.addEdge("1", "3");
      graph.addEdge("2", "4");
      graph.addEdge("3", "4");
    });

    describe("getRoots", () => {
      it("should return nodes with no predecessors", () => {
        const roots = graph.getRoots();

        expect(roots).toContain("1");
        expect(roots.length).toBe(1);
      });

      it("should return multiple roots in forest", () => {
        graph.addEdge("5", "6");

        const roots = graph.getRoots();

        expect(roots).toContain("1");
        expect(roots).toContain("5");
        expect(roots.length).toBe(2);
      });
    });

    describe("getLeaves", () => {
      it("should return nodes with no successors", () => {
        const leaves = graph.getLeaves();

        expect(leaves).toContain("4");
        expect(leaves.length).toBe(1);
      });

      it("should return multiple leaves", () => {
        graph.addEdge("4", "5");
        graph.addEdge("4", "6");

        const leaves = graph.getLeaves();

        expect(leaves).toContain("5");
        expect(leaves).toContain("6");
        expect(leaves.length).toBe(2);
      });
    });
  });

  // ===========================================================================
  // Utility Methods
  // ===========================================================================

  describe("Utility Methods", () => {
    describe("size", () => {
      it("should return number of nodes", () => {
        graph.addEdge("1", "2");
        graph.addEdge("2", "3");

        expect(graph.size).toBe(3);
      });
    });

    describe("edgeCount", () => {
      it("should return number of edges", () => {
        graph.addEdge("1", "2");
        graph.addEdge("1", "3");
        graph.addEdge("2", "3");

        expect(graph.edgeCount).toBe(3);
      });
    });

    describe("hasNode", () => {
      it("should return true for existing node", () => {
        graph.addEdge("1", "2");

        expect(graph.hasNode("1")).toBe(true);
        expect(graph.hasNode("2")).toBe(true);
      });

      it("should return false for non-existent node", () => {
        expect(graph.hasNode("1")).toBe(false);
      });
    });

    describe("clear", () => {
      it("should remove all nodes and edges", () => {
        graph.addEdge("1", "2");
        graph.addEdge("2", "3");

        graph.clear();

        expect(graph.size).toBe(0);
        expect(graph.edgeCount).toBe(0);
      });
    });
  });
});
