import { getVercelOidcToken } from '@vercel/functions/oidc';

const DHMZ_BJELOVAR_FORECAST_URL = 'https://meteo.hr/7d_graf_i_simboli.xml';
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const FORECAST_TRANSPORT_TIMEOUT_MS = 5_000;
const GO_FORECAST_TIMEOUT_MS = 3_000;

export type WeatherForecastTransport = 'go' | 'ts';

export function getDhmzForecastUrl() {
    if (process.env.TEST_ENV === '1') {
        const override = URL.parse(
            process.env.GREDICE_WEATHER_TEST_SOURCE_URL ?? '',
        );
        if (
            override?.protocol === 'http:' &&
            LOOPBACK_HOSTS.has(override.hostname) &&
            !override.username &&
            !override.password &&
            !override.hash
        ) {
            return override.href;
        }
    }
    return DHMZ_BJELOVAR_FORECAST_URL;
}

function vercelPreviewOrigin(host: string | undefined) {
    const url = host ? URL.parse(`https://${host}`) : null;
    if (
        !url?.hostname.endsWith('.vercel.app') ||
        url.username ||
        url.password ||
        url.port ||
        url.pathname !== '/' ||
        url.search ||
        url.hash
    ) {
        return null;
    }
    return url.origin;
}

async function tryFetchGoForecast(signal: AbortSignal) {
    const secret = process.env.GREDICE_WEATHER_GO_SECRET;
    if (
        process.env.GREDICE_WEATHER_GO !== '1' ||
        !secret ||
        secret.length < 32
    ) {
        return null;
    }

    const preview = process.env.VERCEL_ENV === 'preview';
    const deploymentOrigin = preview
        ? vercelPreviewOrigin(process.env.VERCEL_URL)
        : null;
    const origin = URL.parse(
        process.env.GREDICE_WEATHER_GO_ORIGIN ?? deploymentOrigin ?? '',
    );
    if (
        !origin ||
        origin.username ||
        origin.password ||
        origin.pathname !== '/' ||
        origin.search ||
        origin.hash ||
        (origin.protocol !== 'https:' &&
            !(
                origin.protocol === 'http:' &&
                LOOPBACK_HOSTS.has(origin.hostname)
            ))
    ) {
        return null;
    }

    try {
        const headers = new Headers({ Authorization: `Bearer ${secret}` });
        const samePreviewProject =
            preview &&
            (origin.origin === deploymentOrigin ||
                origin.origin ===
                    vercelPreviewOrigin(process.env.VERCEL_BRANCH_URL));
        const automation = samePreviewProject
            ? process.env.VERCEL_AUTOMATION_BYPASS_SECRET
            : undefined;
        const oidc = samePreviewProject
            ? await getVercelOidcToken().catch(() => undefined)
            : undefined;
        if (oidc) headers.set('x-vercel-trusted-oidc-idp-token', oidc);
        else if (automation)
            headers.set('x-vercel-protection-bypass', automation);

        const url = new URL('/api/internal/weather/forecast', origin);
        const init = {
            cache: 'no-store',
            headers,
            redirect: 'error',
            signal: AbortSignal.any([
                signal,
                AbortSignal.timeout(GO_FORECAST_TIMEOUT_MS),
            ]),
        } satisfies RequestInit;
        let response = await fetch(url, init);
        if (
            oidc &&
            automation &&
            (response.status === 401 || response.status === 403)
        ) {
            await response.body?.cancel();
            headers.delete('x-vercel-trusted-oidc-idp-token');
            headers.set('x-vercel-protection-bypass', automation);
            response = await fetch(url, init);
        }
        if (
            response.ok &&
            response.headers.get('X-Gredice-Weather-Format') === 'compact-v1'
        ) {
            return await response.text();
        }
        await response.body?.cancel();
    } catch (error) {
        console.warn('Go weather forecast request failed', {
            error: error instanceof Error ? error.name : 'UnknownError',
        });
    }
    return null;
}

export async function fetchRawDhmzForecast(mode?: WeatherForecastTransport) {
    const signal = AbortSignal.timeout(FORECAST_TRANSPORT_TIMEOUT_MS);
    if (mode !== 'ts') {
        const compact = await tryFetchGoForecast(signal);
        if (compact !== null) return { xml: compact, transport: 'go' } as const;
        if (mode === 'go') throw new Error('Go weather forecast unavailable');
    }

    // The native sub-deadline reserves time for a direct request during an outage.
    const url = getDhmzForecastUrl();
    const response = await fetch(url, { cache: 'no-store', signal });
    if (!response.ok) {
        throw new Error(`DHMZ forecast request failed with ${response.status}`);
    }
    return { xml: await response.text(), transport: 'ts' } as const;
}
