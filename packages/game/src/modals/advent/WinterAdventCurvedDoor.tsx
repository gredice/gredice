import styles from './WinterAdventCalendar.module.css';

const roofSegments = [
    [
        [0, 34],
        [0, 15],
        [26, 0],
        [60, 0],
    ],
    [
        [60, 0],
        [94, 0],
        [120, 15],
        [120, 34],
    ],
] as const;
const roofPath = `M${roofSegments[0][0].join(' ')} ${roofSegments
    .map(
        (segment) =>
            `C${segment
                .slice(1)
                .map((point) => point.join(' '))
                .join(' ')}`,
    )
    .join(' ')}`;
const cardPath = `${roofPath} L120 101 Q120 110 111 110 H9 Q0 110 0 101 Z`;

function roofPoint(offset: number) {
    const [start, left, right, end] = roofSegments[offset <= 0.5 ? 0 : 1];
    const t = offset <= 0.5 ? offset * 2 : offset * 2 - 1;
    const remaining = 1 - t;
    return ([0, 1] as const).map(
        (axis) =>
            remaining ** 3 * start[axis] +
            3 * remaining ** 2 * t * left[axis] +
            3 * remaining * t ** 2 * right[axis] +
            t ** 3 * end[axis],
    );
}

const lumpOffsets = [0.065, 0.205, 0.36, 0.52, 0.695, 0.845, 0.95];
const lumpSizes = [
    [4.5, 2.3],
    [5.8, 2.9],
    [3.8, 2],
    [6.2, 3.2],
    [4.7, 2.5],
    [3.6, 2],
    [4.2, 2.4],
];
const dropOffsets = [0.26, 0.5, 0.72, 0.9];
const dropWidths = [2.1, 2.7, 1.8, 2.4];
const dropHeights = [6.6, 7.8, 6.1, 7.2];

export function WinterAdventCurvedDoor({
    day,
    snowy,
}: {
    day: number;
    snowy: boolean;
}) {
    return (
        <svg
            aria-hidden="true"
            className={styles.curvedDoor}
            focusable="false"
            preserveAspectRatio="none"
            viewBox="-4 -8 128 122"
        >
            <path
                className={styles.curvedShadow}
                d={cardPath}
                transform="translate(0 4)"
            />
            <path className={styles.curvedOutline} d={cardPath} />
            <path className={styles.curvedSurface} d={cardPath} />
            {snowy && (
                <g data-advent-snow="">
                    <path
                        className={styles.roofSnowShadow}
                        d={roofPath}
                        transform="translate(0 2.4)"
                    />
                    <g className={styles.snowMounds}>
                        <path className={styles.roofSnowRidge} d={roofPath} />
                        {lumpOffsets.map((offset, index) => {
                            const [x, y] = roofPoint(
                                offset + (((day + index) % 3) - 1) * 0.009,
                            );
                            const [rx, ry] =
                                lumpSizes[(day + index) % lumpSizes.length];
                            return (
                                <ellipse
                                    key={offset}
                                    cx={x}
                                    cy={y - 2.5}
                                    rx={rx}
                                    ry={ry}
                                />
                            );
                        })}
                        {dropOffsets.map((offset, index) => {
                            const [x, y] = roofPoint(
                                offset + (((day + index) % 3) - 1) * 0.008,
                            );
                            const width =
                                dropWidths[(day + index) % dropWidths.length];
                            const height =
                                dropHeights[(day + index) % dropHeights.length];
                            return (
                                <path
                                    key={offset}
                                    d={`M${x - width} ${y - 1.5} Q${x - width * 0.55} ${y + height} ${x} ${y + height} Q${x + width * 0.55} ${y + height} ${x + width} ${y - 1.5} Z`}
                                />
                            );
                        })}
                    </g>
                </g>
            )}
        </svg>
    );
}
