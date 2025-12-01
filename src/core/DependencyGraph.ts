/**
 * DependencyGraph - Directed Acyclic Graph for task dependencies
 *
 * Manages dependency relationships between tasks and provides
 * algorithms for traversing the dependency tree.
 */
import type { GanttTask } from "../types";

/**
 * Manages task dependency relationships using a DAG structure
 *
 * @example
 * ```typescript
 * const graph = new DependencyGraph();
 *
 * // Build from tasks
 * graph.buildFromTasks(tasks);
 *
 * // Get all downstream tasks (tasks that depend on this one)
 * const downstream = graph.getDownstream('task-1');
 *
 * // Get all upstream tasks (tasks this one depends on)
 * const upstream = graph.getUpstream('task-1');
 *
 * // Check for cycles
 * const hasCycle = graph.hasCycle();
 * ```
 */
export class DependencyGraph {
  /** Map of task ID to its direct successors (tasks that depend on it) */
  private successors: Map<string, Set<string>> = new Map();

  /** Map of task ID to its direct predecessors (tasks it depends on) */
  private predecessors: Map<string, Set<string>> = new Map();

  /** Set of all task IDs in the graph */
  private nodes: Set<string> = new Set();

  /**
   * Build the dependency graph from an array of tasks
   *
   * @param tasks - Array of tasks with dependencies
   */
  buildFromTasks(tasks: GanttTask[]): void {
    this.clear();

    // First pass: add all nodes
    for (const task of tasks) {
      this.nodes.add(task.id);
      this.successors.set(task.id, new Set());
      this.predecessors.set(task.id, new Set());
    }

    // Second pass: add edges
    for (const task of tasks) {
      if (task.dependencies && task.dependencies.length > 0) {
        for (const depId of task.dependencies) {
          // Only add edge if predecessor exists
          if (this.nodes.has(depId)) {
            this.addEdge(depId, task.id);
          }
        }
      }
    }
  }

  /**
   * Add a dependency edge from predecessor to successor
   *
   * @param fromId - Predecessor task ID
   * @param toId - Successor task ID (depends on fromId)
   */
  addEdge(fromId: string, toId: string): void {
    // Ensure nodes exist
    if (!this.nodes.has(fromId)) {
      this.nodes.add(fromId);
      this.successors.set(fromId, new Set());
      this.predecessors.set(fromId, new Set());
    }
    if (!this.nodes.has(toId)) {
      this.nodes.add(toId);
      this.successors.set(toId, new Set());
      this.predecessors.set(toId, new Set());
    }

    // Add edge
    this.successors.get(fromId)!.add(toId);
    this.predecessors.get(toId)!.add(fromId);
  }

  /**
   * Remove a dependency edge
   *
   * @param fromId - Predecessor task ID
   * @param toId - Successor task ID
   */
  removeEdge(fromId: string, toId: string): void {
    this.successors.get(fromId)?.delete(toId);
    this.predecessors.get(toId)?.delete(fromId);
  }

  /**
   * Remove a node and all its edges
   *
   * @param nodeId - Task ID to remove
   */
  removeNode(nodeId: string): void {
    // Remove edges to this node
    const preds = this.predecessors.get(nodeId);
    if (preds) {
      for (const predId of preds) {
        this.successors.get(predId)?.delete(nodeId);
      }
    }

    // Remove edges from this node
    const succs = this.successors.get(nodeId);
    if (succs) {
      for (const succId of succs) {
        this.predecessors.get(succId)?.delete(nodeId);
      }
    }

    // Remove node
    this.nodes.delete(nodeId);
    this.successors.delete(nodeId);
    this.predecessors.delete(nodeId);
  }

  /**
   * Get direct successors (tasks that directly depend on this one)
   *
   * @param taskId - Task ID
   * @returns Array of direct successor task IDs
   */
  getDirectSuccessors(taskId: string): string[] {
    return Array.from(this.successors.get(taskId) || []);
  }

  /**
   * Get direct predecessors (tasks this one directly depends on)
   *
   * @param taskId - Task ID
   * @returns Array of direct predecessor task IDs
   */
  getDirectPredecessors(taskId: string): string[] {
    return Array.from(this.predecessors.get(taskId) || []);
  }

  /**
   * Get all downstream tasks (transitive successors)
   * Uses BFS to find all tasks that directly or indirectly depend on this one
   *
   * @param taskId - Task ID
   * @returns Array of all downstream task IDs (not including the input task)
   */
  getDownstream(taskId: string): string[] {
    const visited = new Set<string>();
    const queue: string[] = [...this.getDirectSuccessors(taskId)];

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;

      visited.add(current);

      const successors = this.getDirectSuccessors(current);
      for (const succ of successors) {
        if (!visited.has(succ)) {
          queue.push(succ);
        }
      }
    }

    return Array.from(visited);
  }

  /**
   * Get all upstream tasks (transitive predecessors)
   * Uses BFS to find all tasks this one directly or indirectly depends on
   *
   * @param taskId - Task ID
   * @returns Array of all upstream task IDs (not including the input task)
   */
  getUpstream(taskId: string): string[] {
    const visited = new Set<string>();
    const queue: string[] = [...this.getDirectPredecessors(taskId)];

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;

      visited.add(current);

      const predecessors = this.getDirectPredecessors(current);
      for (const pred of predecessors) {
        if (!visited.has(pred)) {
          queue.push(pred);
        }
      }
    }

    return Array.from(visited);
  }

  /**
   * Get all dependency pairs as edges
   *
   * @returns Array of [fromId, toId] pairs
   */
  getAllEdges(): Array<[string, string]> {
    const edges: Array<[string, string]> = [];

    for (const [fromId, toIds] of this.successors) {
      for (const toId of toIds) {
        edges.push([fromId, toId]);
      }
    }

    return edges;
  }

  /**
   * Check if adding an edge would create a cycle
   *
   * @param fromId - Predecessor task ID
   * @param toId - Successor task ID
   * @returns true if adding this edge would create a cycle
   */
  wouldCreateCycle(fromId: string, toId: string): boolean {
    // If toId can reach fromId through existing edges, adding fromId -> toId would create a cycle
    const downstream = this.getDownstream(toId);
    return downstream.includes(fromId) || fromId === toId;
  }

  /**
   * Check if the graph has any cycles
   * Uses DFS with coloring (white/gray/black) to detect cycles
   *
   * @returns true if the graph contains a cycle
   */
  hasCycle(): boolean {
    const WHITE = 0; // Not visited
    const GRAY = 1;  // Being visited (in current DFS path)
    const BLACK = 2; // Visited (all descendants processed)

    const color = new Map<string, number>();

    // Initialize all nodes as white
    for (const node of this.nodes) {
      color.set(node, WHITE);
    }

    // DFS helper
    const dfs = (nodeId: string): boolean => {
      color.set(nodeId, GRAY);

      const successors = this.successors.get(nodeId) || new Set();
      for (const succ of successors) {
        const succColor = color.get(succ);
        if (succColor === GRAY) {
          // Found a back edge - cycle detected
          return true;
        }
        if (succColor === WHITE) {
          if (dfs(succ)) {
            return true;
          }
        }
      }

      color.set(nodeId, BLACK);
      return false;
    };

    // Run DFS from each unvisited node
    for (const node of this.nodes) {
      if (color.get(node) === WHITE) {
        if (dfs(node)) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Topological sort of all nodes
   * Returns nodes in order such that for every edge (u, v), u comes before v
   *
   * @returns Array of task IDs in topological order, or null if cycle exists
   */
  topologicalSort(): string[] | null {
    const inDegree = new Map<string, number>();
    const result: string[] = [];

    // Initialize in-degrees
    for (const node of this.nodes) {
      inDegree.set(node, this.predecessors.get(node)?.size || 0);
    }

    // Queue of nodes with no incoming edges
    const queue: string[] = [];
    for (const [node, degree] of inDegree) {
      if (degree === 0) {
        queue.push(node);
      }
    }

    // Process nodes
    while (queue.length > 0) {
      const current = queue.shift()!;
      result.push(current);

      const successors = this.successors.get(current) || new Set();
      for (const succ of successors) {
        const newDegree = (inDegree.get(succ) || 0) - 1;
        inDegree.set(succ, newDegree);
        if (newDegree === 0) {
          queue.push(succ);
        }
      }
    }

    // If result doesn't contain all nodes, there's a cycle
    if (result.length !== this.nodes.size) {
      return null;
    }

    return result;
  }

  /**
   * Get root nodes (nodes with no predecessors)
   *
   * @returns Array of root task IDs
   */
  getRoots(): string[] {
    const roots: string[] = [];

    for (const node of this.nodes) {
      const preds = this.predecessors.get(node);
      if (!preds || preds.size === 0) {
        roots.push(node);
      }
    }

    return roots;
  }

  /**
   * Get leaf nodes (nodes with no successors)
   *
   * @returns Array of leaf task IDs
   */
  getLeaves(): string[] {
    const leaves: string[] = [];

    for (const node of this.nodes) {
      const succs = this.successors.get(node);
      if (!succs || succs.size === 0) {
        leaves.push(node);
      }
    }

    return leaves;
  }

  /**
   * Get number of nodes in the graph
   */
  get size(): number {
    return this.nodes.size;
  }

  /**
   * Get number of edges in the graph
   */
  get edgeCount(): number {
    let count = 0;
    for (const succs of this.successors.values()) {
      count += succs.size;
    }
    return count;
  }

  /**
   * Check if a node exists in the graph
   *
   * @param nodeId - Task ID to check
   */
  hasNode(nodeId: string): boolean {
    return this.nodes.has(nodeId);
  }

  /**
   * Check if an edge exists
   *
   * @param fromId - Predecessor task ID
   * @param toId - Successor task ID
   */
  hasEdge(fromId: string, toId: string): boolean {
    return this.successors.get(fromId)?.has(toId) || false;
  }

  /**
   * Clear all nodes and edges
   */
  clear(): void {
    this.successors.clear();
    this.predecessors.clear();
    this.nodes.clear();
  }
}
