import {
    acceptsTracking,
    acquisitionProperties,
} from '@gredice/js/acquisition';
import { after } from 'next/server';
import { getPostHogClient } from '../../../lib/posthog-server';

export async function POST(request: Request) {
    const requestUrl = new URL(request.url);
    const origin = request.headers.get('origin');
    const site = request.headers.get('sec-fetch-site');
    // Next normalizes the loopback address in Request.url to localhost.
    const localOrigin =
        requestUrl.hostname === 'localhost' &&
        origin === requestUrl.origin.replace('://localhost', '://127.0.0.1');
    if (
        (origin !== requestUrl.origin && !localOrigin) ||
        (site && site !== 'same-origin') ||
        !acceptsTracking(request.headers)
    )
        return new Response(null, { status: 403 });
    const body: unknown = await request.json().catch(() => null);
    const properties = acquisitionProperties(
        body && typeof body === 'object' && 'touch' in body ? body.touch : null,
    );
    if (!properties) return new Response(null, { status: 400 });
    after(async () => {
        const posthog = await getPostHogClient();
        await posthog.captureImmediate({
            distinctId: crypto.randomUUID(),
            event: 'garden_app_started',
            properties: {
                ...properties,
                deployment_environment: process.env.VERCEL_ENV ?? 'local',
            },
        });
    });
    return new Response(null, { status: 204 });
}
