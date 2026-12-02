import type {
    DeliveryRouteGraphNode,
    SolveDeliveryRouteGraphInput,
} from './deliveryRouteGraph';

const departureAt = new Date('2026-07-15T08:00:00.500Z');

export function deliveryRouteGraphBenchmarkFixture(
    nodesCount: number,
    constrained: boolean,
): SolveDeliveryRouteGraphInput {
    const originKey = 'pickup:0';
    const nodes = Array.from(
        { length: nodesCount },
        (_, index): DeliveryRouteGraphNode => {
            const coordinates = {
                latitude: 45.8 + (index % 10) / 100,
                longitude: 15.9 + (index % 7) / 100,
            };
            if (index < 3) {
                return {
                    kind: 'pickup',
                    key: `pickup:${index}`,
                    ...coordinates,
                    serviceSeconds: 240,
                };
            }
            const windowStartAt = new Date(
                departureAt.getTime() + (index % 4) * 300_000,
            );
            const windowEndAt = new Date(
                departureAt.getTime() + (index === 3 ? 1_350_000 : 21_600_000),
            );
            return {
                kind: 'customer',
                key: `customer:10:županijska ulica ${index},10000 zagreb,hr`,
                ...coordinates,
                serviceSeconds: 180,
                requiredPickupKey: `pickup:${index % 3}`,
                ...(constrained ? { windowStartAt, windowEndAt } : {}),
            };
        },
    );
    const legs = nodes.flatMap((from, i) =>
        nodes.flatMap((to, j) => {
            if (i === j || (constrained && (i + j) % 11 === 10 && j !== i + 1))
                return [];
            const travelSeconds = 60 + (((i + 19) * (j + 7) * 23) % 70);
            const distanceMeters = 430 + (((i + 11) * (j + 31) * 17) % 531);
            return [
                {
                    fromKey: from.key,
                    toKey: to.key,
                    travelSeconds,
                    distanceMeters,
                },
            ];
        }),
    );
    return { nodes, legs, originKey, departureAt, maximumNodes: 28 };
}
