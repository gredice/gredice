/** One star of a picture shell, in a unit square with y up. */
export type FireworkShapePoint = { x: number; y: number; color: string };

export const fireworkShapeNames = [
    'heart',
    'sunflower',
    'carrot',
    'tomato',
    'leaf',
    'year',
] as const;
export type FireworkShapeName = (typeof fireworkShapeNames)[number];

type Point = readonly [x: number, y: number];

const red = '#ff2d20';
const orange = '#ff7a14';
const gold = '#ffb41f';
const amber = '#d8520c';
const green = '#3fdc3a';
const pink = '#ff4b8d';
const cream = '#ffe9b8';

/** Evenly spaced stars along a line, however unevenly its points are set. */
export function sampleFireworkLine(points: readonly Point[], spacing: number) {
    const samples: Point[] = [];
    let carried = 0;
    for (let index = 1; index < points.length; index += 1) {
        const [fromX, fromY] = points[index - 1];
        const [toX, toY] = points[index];
        const length = Math.hypot(toX - fromX, toY - fromY);
        if (length === 0) continue;
        let at = carried;
        while (at < length) {
            const amount = at / length;
            samples.push([
                fromX + (toX - fromX) * amount,
                fromY + (toY - fromY) * amount,
            ]);
            at += spacing;
        }
        carried = at - length;
    }
    return samples;
}

function curve(steps: number, at: (amount: number) => Point) {
    return Array.from({ length: steps + 1 }, (_, index) => at(index / steps));
}

function colored(points: readonly Point[], color: string) {
    return points.map(([x, y]): FireworkShapePoint => ({ x, y, color }));
}

function arc(
    centerX: number,
    centerY: number,
    radiusX: number,
    radiusY: number,
    from = 0,
    to = Math.PI * 2,
    steps = 48,
) {
    return curve(steps, (amount) => {
        const angle = from + (to - from) * amount;
        return [
            centerX + Math.cos(angle) * radiusX,
            centerY + Math.sin(angle) * radiusY,
        ];
    });
}

function heart() {
    const outline = curve(80, (amount) => {
        const angle = amount * Math.PI * 2;
        return [
            Math.sin(angle) ** 3,
            (13 * Math.cos(angle) -
                5 * Math.cos(2 * angle) -
                2 * Math.cos(3 * angle) -
                Math.cos(4 * angle)) /
                16 +
                0.12,
        ];
    });
    return [
        ...colored(sampleFireworkLine(outline, 0.1), red),
        ...colored(
            sampleFireworkLine(
                outline.map(([x, y]): Point => [x * 0.62, y * 0.62 + 0.03]),
                0.13,
            ),
            pink,
        ),
    ];
}

function sunflower() {
    const petals = Array.from({ length: 12 }, (_, index) => {
        const angle = (index / 12) * Math.PI * 2;
        const petal = curve(20, (amount): Point => {
            const along = 0.42 + 0.58 * Math.sin(amount * Math.PI);
            const across = Math.cos(amount * Math.PI) * 0.15;
            return [
                Math.cos(angle) * along - Math.sin(angle) * across,
                Math.sin(angle) * along + Math.cos(angle) * across,
            ];
        });
        return sampleFireworkLine(petal, 0.13);
    }).flat();
    return [
        ...colored(petals, gold),
        ...colored(sampleFireworkLine(arc(0, 0, 0.3, 0.3), 0.105), amber),
        ...colored(sampleFireworkLine(arc(0, 0, 0.14, 0.14), 0.11), orange),
    ];
}

function carrot() {
    const body: Point[] = [
        [-0.3, 0.28],
        [-0.33, 0.12],
        [-0.2, -0.42],
        [0, -1],
        [0.2, -0.42],
        [0.33, 0.12],
        [0.3, 0.28],
        [0, 0.36],
        [-0.3, 0.28],
    ];
    const lines: Point[][] = [
        [
            [-0.28, 0],
            [0.02, -0.02],
        ],
        [
            [0.22, -0.26],
            [-0.02, -0.28],
        ],
        [
            [-0.13, -0.5],
            [0.06, -0.52],
        ],
    ];
    const leaves: Point[][] = [
        [
            [0, 0.38],
            [0.02, 0.7],
            [0, 1],
        ],
        [
            [-0.04, 0.38],
            [-0.22, 0.66],
            [-0.4, 0.84],
        ],
        [
            [0.04, 0.38],
            [0.22, 0.66],
            [0.4, 0.84],
        ],
    ];
    return [
        ...colored(sampleFireworkLine(body, 0.085), orange),
        ...lines.flatMap((line) =>
            colored(sampleFireworkLine(line, 0.1), gold),
        ),
        ...leaves.flatMap((line) =>
            colored(sampleFireworkLine(line, 0.085), green),
        ),
    ];
}

function tomato() {
    const calyx = Array.from({ length: 5 }, (_, index) => {
        const angle = Math.PI / 2 + (index / 5) * Math.PI * 2;
        return sampleFireworkLine(
            [
                [0, 0.58],
                [Math.cos(angle) * 0.36, 0.58 + Math.sin(angle) * 0.24],
            ],
            0.09,
        );
    }).flat();
    return [
        ...colored(sampleFireworkLine(arc(0, -0.12, 0.86, 0.74), 0.1), red),
        ...colored(
            sampleFireworkLine(
                arc(0, -0.12, 0.58, 0.46, Math.PI * 0.62, Math.PI * 0.98, 16),
                0.12,
            ),
            cream,
        ),
        ...colored(calyx, green),
    ];
}

function leaf() {
    const side = (sign: number) =>
        curve(
            28,
            (amount): Point => [
                sign * 0.48 * Math.sin(amount * Math.PI) ** 0.85,
                -0.8 + amount * 1.8,
            ],
        );
    const veins = [-0.3, 0.05, 0.4].flatMap((y) =>
        [-1, 1].map((sign): Point[] => [
            [0, y],
            [sign * 0.26, y + 0.24],
        ]),
    );
    return [
        ...colored(sampleFireworkLine(side(-1), 0.1), green),
        ...colored(sampleFireworkLine(side(1), 0.1), green),
        ...colored(
            sampleFireworkLine(
                [
                    [0, -1],
                    [0, 0.8],
                ],
                0.11,
            ),
            gold,
        ),
        ...veins.flatMap((line) =>
            colored(sampleFireworkLine(line, 0.1), gold),
        ),
    ];
}

/** Digit strokes in a 1 × 2 cell. Only the digits of the new year. */
const digitStrokes: Record<string, readonly Point[]> = {
    '0': arc(0.5, 1, 0.44, 0.92),
    '2': [
        ...arc(0.5, 1.46, 0.44, 0.5, Math.PI * 0.92, -Math.PI * 0.18, 20),
        [0.08, 0.08],
        [0.96, 0.08],
    ],
    '7': [
        [0.06, 1.92],
        [0.94, 1.92],
        [0.36, 0.06],
    ],
};

function year() {
    const text = '2027';
    const advance = 1.32;
    const width = advance * (text.length - 1) + 1;
    const scale = 2 / width;
    // Cool, so it stands out from the gold around it.
    const ice = '#8fe6ff';
    return [...text].flatMap((digit, index) =>
        colored(
            sampleFireworkLine(digitStrokes[digit] ?? [], 0.11).map(
                ([x, y]): Point => [
                    (x + index * advance - width / 2) * scale,
                    (y - 1) * scale,
                ],
            ),
            ice,
        ),
    );
}

const shapes: Record<FireworkShapeName, () => FireworkShapePoint[]> = {
    carrot,
    heart,
    leaf,
    sunflower,
    tomato,
    year,
};
const shapeCache = new Map<FireworkShapeName, FireworkShapePoint[]>();

export function getFireworkShape(name: FireworkShapeName) {
    let points = shapeCache.get(name);
    if (!points) {
        points = shapes[name]();
        shapeCache.set(name, points);
    }
    return points;
}
