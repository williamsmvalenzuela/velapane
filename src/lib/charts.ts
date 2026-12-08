export interface Point2D {
  x: number;
  y: number;
}

/**
 * Generates a smooth Catmull-Rom cubic Bezier SVG path (`M ... C ...`)
 * that eliminates jagged/blocky straight segments while clamping control points
 * to prevent vertical overshoot.
 */
export function buildSmoothLinePath(
  pts: Point2D[],
  tension = 0.22,
  minY = 4,
  maxY = 96
): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;

  const clampY = (y: number) => Math.max(minY, Math.min(maxY, y));
  const parts: string[] = [`M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`];

  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = clampY(p1.y + (p2.y - p0.y) * tension);
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = clampY(p2.y - (p3.y - p1.y) * tension);

    parts.push(
      `C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
    );
  }

  return parts.join(' ');
}
