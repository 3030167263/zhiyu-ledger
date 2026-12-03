/** Coordinates stay chart-relative; bounds are the currently visible viewport. */
export function tooltipPosition(
  point: number[], content: number[], chart: { left: number; top: number },
  viewport: { left: number; top: number; right: number; bottom: number },
) {
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));
  const x = clamp(chart.left + point[0] + 12, viewport.left, viewport.right - content[0]);
  const y = clamp(chart.top + point[1] - content[1] - 12, viewport.top, viewport.bottom - content[1]);
  return [x - chart.left, y - chart.top];
}
