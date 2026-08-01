"""Trace the high-resolution logo alpha into deterministic glyph contours.

This keeps the custom Blueprint letterforms reproducible without depending on a
font file. Run with the bundled workspace Python runtime; it only needs Pillow
and NumPy. The generated TypeScript is intentionally committed as source data.
"""

from __future__ import annotations

from collections import defaultdict
from pathlib import Path
from typing import Iterable

import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public" / "logoheader.png"
OUTPUT = ROOT / "src" / "components" / "hero" / "logo-glyph-paths.ts"

# Clean alpha runs measured on the main word in the source artwork.
GLYPH_RUNS = (
    ("b", 35, 1235),
    ("l", 1414, 1680),
    ("u", 1819, 2781),
    ("e", 2822, 3869),
    ("p", 3949, 4912),
    ("r", 5024, 5654),
    ("i", 5748, 6049),
    ("n", 6172, 7132),
    ("t", 7174, 8018),
    (".", 8202, 8442),
)

WORD_BOTTOM = 1900
BASELINE_Y = 1500
SOURCE_UNITS_PER_WORLD_UNIT = 1000
DOWNSAMPLE = 3
ALPHA_THRESHOLD = 128
# Preserve the custom bowls, shoulders, counters and terminals to within about
# three high-resolution source pixels while still removing raster stair-steps.
SIMPLIFY_EPSILON = 1.0
MIN_LOOP_AREA = 3.0

Point = tuple[float, float]
Edge = tuple[tuple[int, int], tuple[int, int]]


def direction(edge: Edge) -> int:
    """E, S, W, N in image coordinates."""
    (x0, y0), (x1, y1) = edge
    return {(1, 0): 0, (0, 1): 1, (-1, 0): 2, (0, -1): 3}[(x1 - x0, y1 - y0)]


def boundary_edges(mask: np.ndarray) -> list[Edge]:
    h, w = mask.shape
    edges: list[Edge] = []
    for y, x in np.argwhere(mask):
        y = int(y)
        x = int(x)
        if y == 0 or not mask[y - 1, x]:
            edges.append(((x, y), (x + 1, y)))
        if x == w - 1 or not mask[y, x + 1]:
            edges.append(((x + 1, y), (x + 1, y + 1)))
        if y == h - 1 or not mask[y + 1, x]:
            edges.append(((x + 1, y + 1), (x, y + 1)))
        if x == 0 or not mask[y, x - 1]:
            edges.append(((x, y + 1), (x, y)))
    return edges


def assemble_loops(edges: Iterable[Edge]) -> list[list[Point]]:
    outgoing: dict[tuple[int, int], list[Edge]] = defaultdict(list)
    unused: set[Edge] = set(edges)
    for edge in unused:
        outgoing[edge[0]].append(edge)

    loops: list[list[Point]] = []
    while unused:
        first = next(iter(unused))
        unused.remove(first)
        loop: list[Point] = [first[0], first[1]]
        current = first

        while loop[-1] != loop[0]:
            candidates = [edge for edge in outgoing[loop[-1]] if edge in unused]
            if not candidates:
                break

            incoming_direction = direction(current)

            def turn_priority(edge: Edge) -> int:
                turn = (direction(edge) - incoming_direction) % 4
                return {1: 0, 0: 1, 3: 2, 2: 3}[turn]

            current = min(candidates, key=turn_priority)
            unused.remove(current)
            loop.append(current[1])

        if len(loop) >= 4 and loop[-1] == loop[0]:
            loops.append(loop[:-1])
    return loops


def perpendicular_distance(point: Point, start: Point, end: Point) -> float:
    px, py = point
    x0, y0 = start
    x1, y1 = end
    dx = x1 - x0
    dy = y1 - y0
    if dx == 0 and dy == 0:
        return float(np.hypot(px - x0, py - y0))
    return abs(dy * px - dx * py + x1 * y0 - y1 * x0) / float(np.hypot(dx, dy))


def rdp(points: list[Point], epsilon: float) -> list[Point]:
    if len(points) < 3:
        return points
    distances = [perpendicular_distance(p, points[0], points[-1]) for p in points[1:-1]]
    if not distances:
        return [points[0], points[-1]]
    index = int(np.argmax(distances)) + 1
    if distances[index - 1] <= epsilon:
        return [points[0], points[-1]]
    left = rdp(points[: index + 1], epsilon)
    right = rdp(points[index:], epsilon)
    return left[:-1] + right


def simplify_closed(points: list[Point], epsilon: float) -> list[Point]:
    if len(points) < 5:
        return points
    anchor = points[0]
    split = max(
        range(1, len(points)),
        key=lambda i: (points[i][0] - anchor[0]) ** 2 + (points[i][1] - anchor[1]) ** 2,
    )
    first_half = rdp(points[: split + 1], epsilon)
    second_half = rdp(points[split:] + [points[0]], epsilon)
    return first_half[:-1] + second_half[:-1]


def signed_area(points: list[Point]) -> float:
    return 0.5 * sum(
        points[i][0] * points[(i + 1) % len(points)][1]
        - points[(i + 1) % len(points)][0] * points[i][1]
        for i in range(len(points))
    )


def fmt(value: float) -> str:
    rounded = round(value, 4)
    if rounded == 0:
        rounded = 0
    return f"{rounded:.4f}".rstrip("0").rstrip(".")


def trace_glyph(alpha: Image.Image, x0: int, x1: int) -> list[list[Point]]:
    crop = alpha.crop((x0, 0, x1 + 1, WORD_BOTTOM))
    target_size = (
        max(1, round(crop.width / DOWNSAMPLE)),
        max(1, round(crop.height / DOWNSAMPLE)),
    )
    sampled = crop.resize(target_size, Image.Resampling.LANCZOS)
    mask = np.asarray(sampled, dtype=np.uint8) >= ALPHA_THRESHOLD

    x_factor = crop.width / target_size[0]
    y_factor = crop.height / target_size[1]
    contours: list[list[Point]] = []
    for loop in assemble_loops(boundary_edges(mask)):
        if abs(signed_area(loop)) < MIN_LOOP_AREA:
            continue
        simplified = simplify_closed(loop, SIMPLIFY_EPSILON)
        contours.append(
            [
                (
                    x * x_factor / SOURCE_UNITS_PER_WORLD_UNIT,
                    (BASELINE_Y - y * y_factor) / SOURCE_UNITS_PER_WORLD_UNIT,
                )
                for x, y in simplified
            ]
        )
    contours.sort(key=lambda contour: abs(signed_area(contour)), reverse=True)
    return contours


def main() -> None:
    image = Image.open(SOURCE).convert("RGBA")
    alpha = image.getchannel("A")
    lines = [
        "// Generated by scripts/trace-logo-glyphs.py from public/logoheader.png.",
        "// These contours preserve the custom logo silhouettes without a font dependency.",
        'export type GlyphPoint = readonly [number, number]',
        'export type GlyphContour = readonly GlyphPoint[]',
        'export type LogoGlyph = { readonly advance: number; readonly sourceX: number; readonly contours: readonly GlyphContour[] }',
        f'export const LOGO_TEXTURE_SIZE = [{image.width}, {image.height}] as const',
        f'export const LOGO_BASELINE_Y = {BASELINE_Y}',
        f'export const LOGO_SOURCE_SCALE = {SOURCE_UNITS_PER_WORLD_UNIT}',
        "",
        "export const LOGO_GLYPHS: Record<string, LogoGlyph> = {",
    ]

    for char, x0, x1 in GLYPH_RUNS:
        contours = trace_glyph(alpha, x0, x1)
        lines.append(f'  "{char}": {{')
        lines.append(f"    advance: {fmt((x1 - x0 + 1) / SOURCE_UNITS_PER_WORLD_UNIT)},")
        lines.append(f"    sourceX: {x0},")
        lines.append("    contours: [")
        for contour in contours:
            points = ", ".join(f"[{fmt(x)}, {fmt(y)}]" for x, y in contour)
            lines.append(f"      [{points}],")
        lines.append("    ],")
        lines.append("  },")

    lines.extend(["} as const", ""])
    OUTPUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"Wrote {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
