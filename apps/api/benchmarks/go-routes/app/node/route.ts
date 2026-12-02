import { readFileSync } from 'node:fs';
import {
    evaluateGardenAchievementProgress,
    type GardenAchievementCommand,
} from '@gredice/js/achievements';
import { createGardenPreviewSourceRevision } from '../../../../lib/garden/gardenPreview';
import {
    decryptMacOSDynamicWallpaperBytes,
    encryptMacOSDynamicWallpaperBytes,
} from '../../../../lib/wallpapers/macOSDynamicWallpaperEncryption';
import { parseBjelovarForecastXml } from '../../../../lib/weather/forecast';
import { findClosestForecastEntry } from '../../../../lib/weather/weatherNowContract';
import { createGardenStacksBenchmark } from './gardenStacks';

export const dynamic = 'force-dynamic';

const fixtureTime = new Date('2026-03-01T10:00:00Z');
const fixtureKey = Buffer.alloc(32, 4).toString('base64url');

function fixtures() {
    const forecastFile = process.env.GREDICE_BENCH_FORECAST;
    const forecastClock = process.env.GREDICE_BENCH_FORECAST_CLOCK;
    if (!forecastFile || !forecastClock) {
        throw new Error(
            'Set GREDICE_BENCH_FORECAST and GREDICE_BENCH_FORECAST_CLOCK',
        );
    }
    const garden = {
        backgroundPalette: 'spring',
        farmId: 7,
        homeCamera: { zoom: 2, position: [1, 2, 3] },
        isSandbox: false,
        latitude: 45.9,
        longitude: 16.2,
        raisedBeds: Array.from({ length: 64 }, (_, offset) => ({
            id: 64 - offset,
            fields: Array.from({ length: 12 }, (_, index) => ({
                id: offset * 12 + index,
                positionIndex: 11 - index,
                plantName: 'Rajčica',
                updatedAt: fixtureTime,
            })),
            appliedOperations: [{ id: 2 }, { id: 1 }],
        })),
        stacks: Object.fromEntries(
            Array.from({ length: 40 }, (_, x) => [
                x - 20,
                Object.fromEntries(
                    Array.from({ length: 40 }, (_, y) => [
                        y - 20,
                        [
                            {
                                id: `block-${x}-${y}`,
                                name: 'Grass',
                                rotation: (x + y) % 4,
                            },
                        ],
                    ]),
                ),
            ]),
        ),
    };
    const commands: GardenAchievementCommand[] = [];
    for (let index = 0; index < 6_000; index++) {
        const cycleId = `cycle-${index}`;
        const at = new Date(fixtureTime.getTime() + index * 3_600_000);
        commands.push(
            {
                kind: 'start',
                cycleId,
                at,
                accountId: `account-${index % 80}`,
                plantSortId: index % 151,
            },
            { kind: 'sow', cycleId, at },
        );
        if (index % 3 !== 0) {
            commands.push({
                kind: 'harvest',
                cycleId,
                at: new Date(at.getTime() + 30 * 86_400_000),
            });
        }
    }
    const plantIds = new Map(
        Array.from({ length: 151 }, (_, id) => [id, Math.floor(id / 3)]),
    );
    const frames = Array.from({ length: 4 }, (_, index) => {
        const pathname = `frame-${index}`;
        return {
            pathname,
            bytes: encryptMacOSDynamicWallpaperBytes({
                bytes: Buffer.alloc(5 * 1024 * 1024, 42 + index),
                encodedKey: fixtureKey,
                pathname,
            }),
        };
    });
    return {
        forecast: readFileSync(forecastFile, 'utf8'),
        now: new Date(forecastClock),
        garden,
        stacks: createGardenStacksBenchmark(),
        commands,
        plantIds,
        frames,
        wallpaperOutput: Buffer.alloc(4 * 1024 * 1024, 21),
    };
}

let sharedFixtures: ReturnType<typeof fixtures> | undefined;

export async function GET(request: Request) {
    const params = new URL(request.url).searchParams;
    const workload = params.get('workload');
    sharedFixtures ??= fixtures();
    const data = sharedFixtures;
    const startedAt = performance.now();
    let result: unknown;

    switch (workload) {
        case 'weather-now':
        case 'farm-weather':
        case 'weather-forecast': {
            const forecast = await parseBjelovarForecastXml(
                data.forecast,
                data.now,
            );
            const maxDistance =
                workload === 'farm-weather' ? 90 * 60 * 1000 : undefined;
            result =
                workload === 'weather-forecast'
                    ? forecast
                    : findClosestForecastEntry(
                          forecast,
                          data.now.getTime(),
                          maxDistance,
                      );
            break;
        }
        case 'garden-preview':
            result = Array.from({ length: 3 }, () =>
                createGardenPreviewSourceRevision(data.garden, fixtureTime),
            );
            break;
        case 'garden-stacks':
            result =
                params.get('mode') === 'indexed'
                    ? data.stacks.indexed()
                    : data.stacks.current();
            break;
        case 'wallpaper': {
            let inputBytes = 0;
            let checksum = 0;
            for (const frame of data.frames) {
                const bytes = decryptMacOSDynamicWallpaperBytes({
                    ...frame,
                    encodedKey: fixtureKey,
                });
                inputBytes += bytes.byteLength;
                checksum += bytes[0] ?? 0;
            }
            const output = encryptMacOSDynamicWallpaperBytes({
                bytes: data.wallpaperOutput,
                encodedKey: fixtureKey,
                pathname: 'result',
            });
            result = { inputBytes, checksum, outputBytes: output.byteLength };
            break;
        }
        case 'achievements':
            result = Object.fromEntries(
                Array.from(
                    evaluateGardenAchievementProgress(
                        data.commands,
                        data.plantIds,
                    ),
                    ([account, progress]) => [
                        account,
                        {
                            ...progress,
                            seasons: Object.fromEntries(progress.seasons),
                        },
                    ],
                ),
            );
            break;
        default:
            return new Response('Unknown workload', { status: 404 });
    }

    return Response.json(result, {
        headers: {
            'Cache-Control': 'no-store',
            'Server-Timing': `workload;dur=${(performance.now() - startedAt).toFixed(3)}`,
        },
    });
}
