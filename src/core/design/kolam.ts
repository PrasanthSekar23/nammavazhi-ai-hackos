/**
 * Kolam geometry, generated mathematically (no traced or downloaded artwork).
 *
 * A kolam is a grid of dots (pulli) with lines (kambi) woven around them. Here, two
 * strands weave around each row of dots in opposite phase. They cross midway between
 * neighbouring dots, so every dot sits inside a small lens-shaped loop, and the two
 * strands meet at both ends to form one closed loop. The same idea is used in three
 * places: the voice ring (dots on a circle), the welcome lattice, and the brand mark.
 */

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface KolamGeometry {
  /** SVG viewBox width and height. */
  readonly width: number;
  readonly height: number;
  readonly dots: readonly Point[];
  /** SVG path data, one entry per strand. */
  readonly strands: readonly string[];
}

const round = (value: number): number => Math.round(value * 10) / 10;
const pt = (p: Point): string => `${round(p.x)} ${round(p.y)}`;

/**
 * Dots on a circle with two strands, r = R ± A·cos(n·θ/2), woven around them.
 * With an even number of dots the strands are outside one dot and inside the next.
 */
export function ringGeometry(options: {
  readonly dots: number;
  readonly radius: number;
  readonly amplitude: number;
  readonly padding: number;
  readonly samplesPerDot?: number;
}): KolamGeometry {
  const { dots, radius, amplitude, padding } = options;
  if (dots < 4 || dots % 2 !== 0) throw new Error("A kolam ring needs an even number of at least 4 dots.");
  const extent = radius + amplitude + padding;
  const center = { x: extent, y: extent };
  const start = -Math.PI / 2; // first dot at the top
  const dotPoints: Point[] = [];
  for (let k = 0; k < dots; k += 1) {
    const theta = start + (2 * Math.PI * k) / dots;
    dotPoints.push({ x: center.x + radius * Math.cos(theta), y: center.y + radius * Math.sin(theta) });
  }

  const samples = dots * (options.samplesPerDot ?? 12);
  const strand = (sign: 1 | -1): string => {
    const parts: string[] = [];
    for (let i = 0; i < samples; i += 1) {
      const theta = start + (2 * Math.PI * i) / samples;
      const r = radius + sign * amplitude * Math.cos(((theta - start) * dots) / 2);
      parts.push(`${i === 0 ? "M" : "L"}${pt({ x: center.x + r * Math.cos(theta), y: center.y + r * Math.sin(theta) })}`);
    }
    return `${parts.join(" ")} Z`;
  };

  return { width: extent * 2, height: extent * 2, dots: dotPoints, strands: [strand(1), strand(-1)] };
}

/**
 * Two strands woven along evenly spaced collinear dots, using quadratic curves.
 * `T` reflects the previous control point, so the strand alternates sides and stays smooth.
 */
export function chainStrands(from: Point, to: Point, count: number, amplitude: number): [string, string] {
  if (count < 2) throw new Error("A chain needs at least two dots.");
  const dx = (to.x - from.x) / (count - 1);
  const dy = (to.y - from.y) / (count - 1);
  const length = Math.hypot(dx, dy);
  const normal = { x: -dy / length, y: dx / length };
  const crossing = (k: number): Point => ({ x: from.x + (k - 0.5) * dx, y: from.y + (k - 0.5) * dy });

  const strand = (sign: 1 | -1): string => {
    // A quadratic curve peaks at half its control offset, so the control sits at 2·amplitude.
    const control = { x: from.x + sign * 2 * amplitude * normal.x, y: from.y + sign * 2 * amplitude * normal.y };
    const parts = [`M${pt(crossing(0))}`, `Q${pt(control)} ${pt(crossing(1))}`];
    for (let k = 2; k <= count; k += 1) parts.push(`T${pt(crossing(k))}`);
    return parts.join(" ");
  };
  return [strand(1), strand(-1)];
}

/**
 * A square grid of dots, optionally rotated 45° into the diamond typical of pulli kolam,
 * with a woven chain along every row and every column.
 */
export function latticeGeometry(options: {
  readonly columns: number;
  readonly rows: number;
  readonly spacing: number;
  readonly amplitude: number;
  readonly padding: number;
  readonly diamond: boolean;
}): KolamGeometry {
  const { columns, rows, spacing, amplitude, padding, diamond } = options;
  const gridWidth = (columns - 1) * spacing;
  const gridHeight = (rows - 1) * spacing;
  const angle = diamond ? Math.PI / 4 : 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rotated = (p: Point): Point => ({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos });

  // Work around the grid centre, then shift everything into a positive viewBox.
  const local = (column: number, row: number): Point =>
    rotated({ x: column * spacing - gridWidth / 2, y: row * spacing - gridHeight / 2 });
  const corners = [local(0, 0), local(columns - 1, 0), local(0, rows - 1), local(columns - 1, rows - 1)];
  const reach = spacing / 2 + 2 * amplitude + padding;
  const minX = Math.min(...corners.map((p) => p.x)) - reach;
  const minY = Math.min(...corners.map((p) => p.y)) - reach;
  const maxX = Math.max(...corners.map((p) => p.x)) + reach;
  const maxY = Math.max(...corners.map((p) => p.y)) + reach;
  const place = (p: Point): Point => ({ x: p.x - minX, y: p.y - minY });

  const dots: Point[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) dots.push(place(local(column, row)));
  }
  const strands: string[] = [];
  for (let row = 0; row < rows; row += 1) {
    strands.push(...chainStrands(place(local(0, row)), place(local(columns - 1, row)), columns, amplitude));
  }
  for (let column = 0; column < columns; column += 1) {
    strands.push(...chainStrands(place(local(column, 0)), place(local(column, rows - 1)), rows, amplitude));
  }
  return { width: round(maxX - minX), height: round(maxY - minY), dots, strands };
}
