/**
 * DOM utility functions
 */

/**
 * Create an HTML element with optional class name
 */
export function createElement<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  className?: string,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tagName);
  if (className) {
    el.className = className;
  }
  return el;
}

/**
 * Create an SVG element with optional class name
 */
export function createSvgElement<K extends keyof SVGElementTagNameMap>(
  tagName: K,
  className?: string,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tagName);
  if (className) {
    el.setAttribute("class", className);
  }
  return el;
}

/**
 * Clear all children from an element
 */
export function clearElement(el: HTMLElement | SVGElement): void {
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
}

/**
 * Set multiple styles on an element
 */
export function setStyles(
  el: HTMLElement,
  styles: Record<string, string | undefined>,
): void {
  for (const [key, value] of Object.entries(styles)) {
    if (value !== undefined) {
      // Use index access for camelCase property names
      (el.style as unknown as Record<string, string>)[key] = value;
    }
  }
}

/**
 * Set multiple attributes on an element
 */
export function setAttributes(
  el: Element,
  attrs: Record<string, string | number | undefined>,
): void {
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined) {
      el.setAttribute(key, String(value));
    }
  }
}

/**
 * Add event listener with automatic cleanup
 */
export function addListener<K extends keyof HTMLElementEventMap>(
  el: HTMLElement | Window | Document,
  event: K,
  handler: (e: HTMLElementEventMap[K]) => void,
  options?: boolean | AddEventListenerOptions,
): () => void {
  el.addEventListener(event, handler as EventListener, options);
  return () => el.removeEventListener(event, handler as EventListener, options);
}

/**
 * Query selector with type safety
 */
export function querySelector<T extends Element = Element>(
  parent: Element | Document,
  selector: string,
): T | null {
  return parent.querySelector<T>(selector);
}

/**
 * Query selector all with type safety
 */
export function querySelectorAll<T extends Element = Element>(
  parent: Element | Document,
  selector: string,
): NodeListOf<T> {
  return parent.querySelectorAll<T>(selector);
}

/**
 * Check if element matches selector
 */
export function matches(el: Element, selector: string): boolean {
  return el.matches(selector);
}

/**
 * Get closest ancestor matching selector
 */
export function closest<T extends Element = Element>(
  el: Element,
  selector: string,
): T | null {
  return el.closest<T>(selector);
}

/**
 * Get element's position relative to viewport
 */
export function getRect(el: Element): DOMRect {
  return el.getBoundingClientRect();
}

/**
 * Get element's position relative to a container
 */
export function getRelativePosition(
  el: Element,
  container: Element,
): { x: number; y: number } {
  const elRect = el.getBoundingClientRect();
  const containerRect = container.getBoundingClientRect();
  return {
    x: elRect.left - containerRect.left,
    y: elRect.top - containerRect.top,
  };
}

/**
 * Check if element is visible in viewport
 */
export function isInViewport(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  return (
    rect.top >= 0 &&
    rect.left >= 0 &&
    rect.bottom <=
      (window.innerHeight || document.documentElement.clientHeight) &&
    rect.right <= (window.innerWidth || document.documentElement.clientWidth)
  );
}

/**
 * Request animation frame with cancellation
 */
export function raf(callback: FrameRequestCallback): () => void {
  const id = requestAnimationFrame(callback);
  return () => cancelAnimationFrame(id);
}

/**
 * Debounce a function
 */
export function debounce<T extends (...args: unknown[]) => void>(
  fn: T,
  delay: number,
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout>;
  return (...args: Parameters<T>) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  };
}

/**
 * Throttle a function
 */
export function throttle<T extends (...args: unknown[]) => void>(
  fn: T,
  limit: number,
): (...args: Parameters<T>) => void {
  let inThrottle = false;
  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      fn(...args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
}
