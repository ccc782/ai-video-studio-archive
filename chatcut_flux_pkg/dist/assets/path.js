export function pathSvgData(points, closed) {
    if (!points.length)
        return "";
    const segments = points
        .slice(0, closed ? points.length : -1)
        .map((a, index) => {
        const b = points[(index + 1) % points.length];
        const c = a.out ?? [a.x, a.y], d = b.in ?? [b.x, b.y];
        return `C${c[0]},${c[1]} ${d[0]},${d[1]} ${b.x},${b.y}`;
    });
    return `M${points[0].x},${points[0].y} ${segments.join(" ")}${closed ? " Z" : ""}`;
}
