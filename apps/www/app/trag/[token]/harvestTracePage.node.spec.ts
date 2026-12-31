import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import type { PublicHarvestTrace } from '@gredice/storage';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// The formatters take their zone when the page loads, so set it first.
process.env.TZ = 'UTC';
// tsx compiles the JSX of @gredice/ui to React.createElement.
Object.assign(globalThis, { React });

/** One watering and one status of the plant, at the same moment. */
function traceAt(occurredAt: string): PublicHarvestTrace {
    return {
        token: 'test',
        title: 'Rajčica',
        subtitle: 'Put od sjetve do berbe',
        plantSortName: 'Rajčica',
        context: {
            raisedBedPhysicalId: null,
            raisedBedName: 'Gredica',
            fieldLabel: '1',
            harvestLabel: 'Berba',
        },
        statistics: {
            wateringCount: 1,
            imageCount: 0,
            images: [],
            otherOperationCount: 0,
            otherOperationNames: [],
            statusDates: [
                {
                    label: 'Klijanje',
                    occurredAt,
                    status: 'sprouted',
                    tone: 'growth',
                },
            ],
        },
        timeline: [
            {
                id: 'watering',
                isWatering: true,
                kind: 'operation',
                occurredAt,
                title: 'Zalijevanje',
            },
        ],
    };
}

mock.module('@gredice/storage', {
    exports: {
        getPublicHarvestTraceByToken: async (token: string) => traceAt(token),
        recordHarvestTraceScan: async () => undefined,
    },
});
mock.module('next/headers', {
    exports: { headers: async () => new Headers() },
});
// Outside a bundler this import gives the module instead of the component.
mock.module('next/image', { exports: { default: () => null } });
const { default: HarvestTracePage } = await import('./page');

test('a server in UTC shows an event after midnight on its Zagreb day', async () => {
    // Monday 28 December at 00:30 and Wednesday 1 July at 00:30 in Zagreb.
    for (const { occurredAt, texts } of [
        {
            occurredAt: '2026-12-27T23:30:00.000Z',
            texts: [
                '>prosinac 2026.<',
                '>28. prosinca 2026. - 3. siječnja 2027.<',
                '>28. prosinca<',
                '"28. prosinca 2026.: 1 zalijevanje"',
                '>28. pro<',
            ],
        },
        {
            occurredAt: '2026-06-30T22:30:00.000Z',
            texts: [
                '>lipanj 2026.<',
                '>29. lipnja - 5. srpnja 2026.<',
                '>1. srpnja<',
                '"1. srpnja 2026.: 1 zalijevanje"',
                '>1. srp<',
            ],
        },
    ]) {
        const html = renderToStaticMarkup(
            await HarvestTracePage({
                params: Promise.resolve({ token: occurredAt }),
                searchParams: Promise.resolve({}),
            }),
        );
        assert.deepEqual(
            texts.filter((text) => !html.includes(text)),
            [],
            occurredAt,
        );
    }
});
