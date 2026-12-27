/** What `measure` needs of a host view or text. */
interface Measurable {
  measure?: (callback: (x: number, y: number, width: number, height: number) => void) => void;
}

/**
 * The laid-out width of a view. Under Fabric it answers at once, so a layout
 * effect can use it before the first paint.
 */
export function measureWidth(node: unknown, onWidth: (width: number) => void): void {
  (node as Measurable | null)?.measure?.((_x, _y, width) => {
    if (width > 0) onWidth(width);
  });
}
