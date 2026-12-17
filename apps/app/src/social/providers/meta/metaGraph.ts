import 'server-only';

import {
    readSocialProviderEnv,
    readSocialProviderRuntimeConfig,
    resolveConfiguredDestination,
    type SocialProviderEnvOptions,
} from '../config';
import {
    type FetchLike,
    getNestedString,
    getString,
    invalidDestination,
    mapHttpProviderError,
    providerDisabled,
    readJsonResponse,
} from '../http';
import type {
    SocialProviderName,
    SocialPublishError,
    SocialPublishResult,
} from '../types';

export type MetaProviderCredentials = {
    accessToken: string;
    graphVersion: string;
    destination: string;
};

export function metaGraphVersion(
    provider: SocialProviderName,
    options: SocialProviderEnvOptions,
) {
    return (
        readSocialProviderEnv(provider, 'GRAPH_VERSION', options) ||
        readSocialProviderEnv('facebook', 'GRAPH_VERSION', {
            env: options.env,
        }) ||
        'v24.0'
    );
}

export function readMetaProviderCredentials({
    provider,
    providerAccountKey,
    destination,
}: {
    provider: SocialProviderName;
    providerAccountKey: string;
    destination?: string;
}): MetaProviderCredentials | SocialPublishError {
    const config = readSocialProviderRuntimeConfig(provider, {
        providerAccountKey,
    });
    if (!config.enabled) return providerDisabled(provider);

    const resolvedDestination = resolveConfiguredDestination(
        provider,
        destination,
        config,
    );
    if (!resolvedDestination.ok) {
        return {
            ok: false,
            code: resolvedDestination.code,
            message: resolvedDestination.message,
            retriable: false,
        };
    }
    if (
        (provider === 'facebook' || provider === 'instagram') &&
        !/^\d+$/.test(resolvedDestination.destination)
    )
        return invalidDestination(
            'Za izravno slanje upotrijebi brojčani ID odredišta iz Mete.',
        );

    const accessToken = readSocialProviderEnv(provider, 'ACCESS_TOKEN', {
        providerAccountKey,
    });
    if (!accessToken) {
        return {
            ok: false,
            code: 'missing_credentials',
            message: `${provider} access token is missing.`,
            retriable: false,
        };
    }

    return {
        accessToken,
        destination: resolvedDestination.destination,
        graphVersion: metaGraphVersion(provider, { providerAccountKey }),
    };
}

export async function postMetaForm({
    provider,
    fetchImpl,
    url,
    params,
}: {
    provider: SocialProviderName;
    fetchImpl: FetchLike;
    url: string;
    params: URLSearchParams;
}): Promise<unknown | SocialPublishError> {
    let response: Response;
    try {
        response = await fetchImpl(url, {
            method: 'POST',
            redirect: 'error',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: params,
        });
    } catch (error) {
        return {
            ok: false,
            code: 'provider_unavailable',
            message: `${provider} publish request failed.`,
            retriable: true,
            details: {
                errorType: error instanceof Error ? error.name : typeof error,
            },
        };
    }

    const payload = await readJsonResponse(response);
    if (!response.ok) {
        return mapHttpProviderError(provider, response.status, payload);
    }

    return payload;
}

export async function readMetaObject(
    fetchImpl: FetchLike,
    url: string,
    accessToken: string,
) {
    const result = await readMetaResponse(fetchImpl, url, accessToken);
    return result?.ok ? result.payload : null;
}

export async function readMetaResponse(
    fetchImpl: FetchLike,
    url: string,
    accessToken: string,
) {
    try {
        const response = await fetchImpl(url, {
            method: 'GET',
            headers: { Authorization: `Bearer ${accessToken}` },
            cache: 'no-store',
            redirect: 'error',
            signal: AbortSignal.timeout(8000),
        });
        return {
            ok: response.ok,
            status: response.status,
            payload: await readJsonResponse(response),
        };
    } catch {
        return null;
    }
}

export async function getMetaPermalink({
    fetchImpl,
    baseUrl,
    objectId,
    accessToken,
    field = 'permalink',
}: {
    fetchImpl: FetchLike;
    baseUrl: string;
    objectId: string;
    accessToken: string;
    field?: 'permalink' | 'permalink_url';
}) {
    const payload = await readMetaObject(
        fetchImpl,
        `${baseUrl}/${encodeURIComponent(objectId)}?fields=${field}`,
        accessToken,
    );
    return getString(payload, field) ?? '';
}

export function normalizeMetaPublishResult({
    provider,
    providerPostId,
    permalink,
    metadata,
}: {
    provider: SocialProviderName;
    providerPostId: string | undefined;
    permalink?: string;
    metadata?: Record<string, unknown>;
}): SocialPublishResult {
    if (!providerPostId) {
        return {
            ok: false,
            code: 'provider_unavailable',
            message: `${provider} publish succeeded without post id.`,
            retriable: true,
        };
    }

    return {
        ok: true,
        providerPostId,
        permalink: permalink ?? '',
        metadata,
    };
}

export function getMetaCreatedId(payload: unknown) {
    return getString(payload, 'id') ?? getNestedString(payload, 'data', 'id');
}
