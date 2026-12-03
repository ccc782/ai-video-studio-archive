// FaceWarpX's authored organ and boundary meshes address 194 points. The first
// 106 are detections; the remaining points extend the forehead and face organs.
export function faceWarpPoints(landmarks, width, height) {
    const points = landmarks.map(([x, y]) => [x * width, y * height]);
    const center = [0, 0];
    for (const i of [45, 46, 47, 48, 49, 50, 51, 80, 81, 82, 83]) {
        center[0] += points[i][0] / 11;
        center[1] += points[i][1] / 11;
    }
    const extend = (point, origin, amount) => [
        point[0] + (point[0] - origin[0]) * amount,
        point[1] + (point[1] - origin[1]) * amount,
    ];
    const midpoint = (a, b) => [
        (points[a][0] + points[b][0]) / 2,
        (points[a][1] + points[b][1]) / 2,
    ];
    points.push(extend(points[66], center, 1));
    points.push(extend(points[69], center, 1));
    points.push(extend(midpoint(37, 38), center, 1.1));
    points.push(extend(midpoint(0, 106), center, 0.1));
    points.push(extend(midpoint(32, 107), center, 0.1));
    const radius = Math.max(...points
        .slice(0, 33)
        .map(([x, y]) => Math.hypot(x - points[43][0], y - points[43][1])));
    for (const i of [
        ...Array.from({ length: 33 }, (_, index) => index),
        106,
        107,
        108,
        109,
        110,
    ]) {
        const point = points[i];
        const distance = Math.hypot(point[0] - points[43][0], point[1] - points[43][1]);
        points.push(extend(point, points[43], distance ? (2 * radius) / distance : 0));
    }
    const interpolate = (a, b, divisions) => {
        for (let i = 1; i < divisions; i++) {
            const t = i / divisions;
            points.push([
                points[a][0] + (points[b][0] - points[a][0]) * t,
                points[a][1] + (points[b][1] - points[a][1]) * t,
            ]);
        }
    };
    for (const [a, b] of [
        [0, 109],
        [32, 110],
        [111, 147],
        [143, 148],
    ])
        interpolate(a, b, 4);
    for (const [a, b, amount] of [
        [52, 104, 1],
        [61, 105, 1],
        [34, 64, 0.6],
        [35, 65, 1],
        [36, 66, 1],
        [37, 67, 1],
        [38, 68, 1],
        [39, 69, 1],
        [40, 70, 1],
        [41, 71, 0.75],
        [95, 86, 0.75],
        [94, 86, 0.75],
        [93, 87, 0.75],
        [92, 88, 0.75],
        [91, 88, 0.75],
    ])
        points.push(extend(points[a], points[b], amount));
    points.push(extend(points[84], midpoint(97, 103), 0.8));
    points.push(extend(points[90], midpoint(99, 101), 0.8));
    interpolate(84, 161, 3);
    interpolate(90, 162, 3);
    for (const [a, b] of [
        [110, 107],
        [107, 108],
        [108, 106],
        [106, 109],
    ])
        interpolate(a, b, 4);
    return points.map(([x, y]) => [x / width, y / height]);
}
