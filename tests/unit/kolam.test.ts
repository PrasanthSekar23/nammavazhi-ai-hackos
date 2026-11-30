import { describe, expect, it } from "vitest";
import { chainStrands, latticeGeometry, ringGeometry } from "@/core/design/kolam";

const firstPoint = (d: string) => d.match(/^M([\d.-]+) ([\d.-]+)/)?.slice(1).map(Number);
const lastPoint = (d: string) =>
  d
    .trim()
    .split(/[A-Z]/)
    .filter(Boolean)
    .at(-1)
    ?.trim()
    .split(/\s+/)
    .slice(-2)
    .map(Number);

describe("kolam ring", () => {
  const ring = ringGeometry({ dots: 8, radius: 30.5, amplitude: 4.4, padding: 1.1 });

  it("places eight dots on the circle, starting at the top", () => {
    expect(ring.dots).toHaveLength(8);
    const centre = ring.width / 2;
    for (const dot of ring.dots) expect(Math.hypot(dot.x - centre, dot.y - centre)).toBeCloseTo(30.5, 5);
    expect(ring.dots[0]!.x).toBeCloseTo(centre, 5);
    expect(ring.dots[0]!.y).toBeLessThan(centre);
  });

  it("draws two closed strands inside the 72-unit box, clear of the 48-unit mic disc", () => {
    expect(ring.width).toBeCloseTo(72, 5);
    expect(30.5 - 4.4).toBeGreaterThan(24 + 1);
    expect(ring.strands).toHaveLength(2);
    for (const strand of ring.strands) expect(strand.trim().endsWith("Z")).toBe(true);
  });

  it("weaves: one strand passes outside a dot while the other passes inside", () => {
    const centre = ring.width / 2;
    const [outer, inner] = ring.strands.map((d) => firstPoint(d)!);
    expect(centre - outer![1]!).toBeCloseTo(34.9, 1);
    expect(centre - inner![1]!).toBeCloseTo(26.1, 1);
  });

  it("is deterministic and rejects odd dot counts", () => {
    expect(ringGeometry({ dots: 8, radius: 30.5, amplitude: 4.4, padding: 1.1 })).toEqual(ring);
    expect(() => ringGeometry({ dots: 7, radius: 30, amplitude: 3, padding: 2 })).toThrow();
  });
});

describe("kolam chains and lattice", () => {
  it("joins both strands of a chain at its two ends (a closed loop of lenses)", () => {
    const [a, b] = chainStrands({ x: 0, y: 0 }, { x: 40, y: 0 }, 5, 3);
    expect(firstPoint(a)).toEqual(firstPoint(b));
    expect(lastPoint(a)).toEqual(lastPoint(b));
    expect(firstPoint(a)).toEqual([-5, 0]);
    expect(lastPoint(a)).toEqual([45, 0]);
  });

  it("builds a diamond lattice with a chain on every row and column", () => {
    const lattice = latticeGeometry({ columns: 5, rows: 5, spacing: 28, amplitude: 6, padding: 4, diamond: true });
    expect(lattice.dots).toHaveLength(25);
    expect(lattice.strands).toHaveLength(2 * (5 + 5));
    for (const dot of lattice.dots) {
      expect(dot.x).toBeGreaterThan(0);
      expect(dot.y).toBeGreaterThan(0);
      expect(dot.x).toBeLessThan(lattice.width);
      expect(dot.y).toBeLessThan(lattice.height);
    }
  });
});
