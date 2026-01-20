/**
 * Object manipulation utilities
 *
 * Provides safe access to nested object properties using dot-notation paths.
 * Essential for dynamic grouping where users specify field paths like "metadata.priority".
 */

/**
 * Get nested property value from an object using a dot-notation path
 *
 * @param obj - The object to query
 * @param path - The path string (e.g., "metadata.priority", "status")
 * @returns The value at the path or undefined if not found
 *
 * @example
 * ```typescript
 * const task = { id: '1', metadata: { priority: 'high', assignee: { name: 'John' } } };
 *
 * getNestedValue(task, 'metadata.priority');        // 'high'
 * getNestedValue(task, 'metadata.assignee.name');   // 'John'
 * getNestedValue(task, 'status');                    // undefined
 * getNestedValue(task, 'nonexistent.path');          // undefined
 * ```
 */
export function getNestedValue(obj: unknown, path: string): unknown {
  if (obj === null || obj === undefined || !path) {
    return undefined;
  }

  // Handle direct property access (optimization for common case)
  if (!path.includes(".")) {
    return (obj as Record<string, unknown>)[path];
  }

  // Handle nested path
  const keys = path.split(".");
  let result: unknown = obj;

  for (const key of keys) {
    if (result === null || result === undefined) {
      return undefined;
    }

    if (typeof result !== "object") {
      return undefined;
    }

    result = (result as Record<string, unknown>)[key];
  }

  return result;
}

/**
 * Check if an object has a nested property at the given path
 *
 * @param obj - The object to check
 * @param path - The path string (e.g., "metadata.priority")
 * @returns True if the path exists (even if value is null/undefined)
 *
 * @example
 * ```typescript
 * const task = { metadata: { priority: null } };
 *
 * hasNestedPath(task, 'metadata.priority');  // true
 * hasNestedPath(task, 'metadata.other');     // false
 * ```
 */
export function hasNestedPath(obj: unknown, path: string): boolean {
  if (obj === null || obj === undefined || !path) {
    return false;
  }

  const keys = path.split(".");
  let current: unknown = obj;

  for (let i = 0; i < keys.length; i++) {
    if (current === null || current === undefined) {
      return false;
    }

    if (typeof current !== "object") {
      return false;
    }

    const key = keys[i]!;
    if (!(key in (current as Record<string, unknown>))) {
      return false;
    }

    current = (current as Record<string, unknown>)[key];
  }

  return true;
}
