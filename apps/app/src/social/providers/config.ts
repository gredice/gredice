import 'server-only';

import { credentialOptions, socialProviderEnvVar } from './setupAccess';
import { isMetaBufferDestination } from './setupDestinations';
import type { SocialProviderName } from './types';

export type SocialProviderRuntimeConfig = {
    enabled: boolean;
    defaultDestination: string;
    allowedDestinations: Set<string>;
};

export type SocialProviderEnvOptions = {
    providerAccountKey?: string;
    env?: Record<string, string | undefined>;
};

function parseCsvList(value: string): Set<string> {
    return new Set(
        value
            .split(',')
            .map((entry) => entry.trim())
            .filter(Boolean),
    );
}

export { socialProviderEnvVar };

export function readSocialProviderEnv(
    provider: SocialProviderName,
    field: string,
    { providerAccountKey, env = process.env }: SocialProviderEnvOptions = {},
) {
    const accountSpecificKey = socialProviderEnvVar(
        provider,
        field,
        providerAccountKey,
    );
    const accountSpecificValue = providerAccountKey
        ? env[accountSpecificKey]
        : undefined;
    if (accountSpecificValue !== undefined) {
        return accountSpecificValue.trim();
    }

    return (env[socialProviderEnvVar(provider, field)] ?? '').trim();
}

export function readSocialProviderRuntimeConfig(
    provider: SocialProviderName,
    options: SocialProviderEnvOptions = {},
): SocialProviderRuntimeConfig {
    const defaultDestination = readSocialProviderEnv(
        provider,
        'DEFAULT_DESTINATION',
        options,
    );
    const allowedDestinations = parseCsvList(
        readSocialProviderEnv(provider, 'ALLOWED_DESTINATIONS', options),
    );
    if (defaultDestination) {
        allowedDestinations.add(defaultDestination);
    }

    return {
        enabled: readSocialProviderEnv(provider, 'ENABLED', options) === 'true',
        defaultDestination,
        allowedDestinations,
    };
}

export type BufferProvider = 'instagram' | 'facebook' | 'tiktok';

export function supportsBuffer(
    provider: SocialProviderName,
): provider is BufferProvider {
    return (
        provider === 'tiktok' ||
        provider === 'instagram' ||
        provider === 'facebook'
    );
}

// Reuse one Buffer key only when the server explicitly names its provider.
// Never let the form choose a credential or inherit another account's key.
export function bufferKey(
    provider: BufferProvider,
    options: SocialProviderEnvOptions,
) {
    const source = readSocialProviderEnv(
        provider,
        'BUFFER_KEY_PROVIDER',
        options,
    );
    if (!source)
        return readSocialProviderEnv(provider, 'BUFFER_API_KEY', options);
    if (
        !options.providerAccountKey ||
        (source !== 'tiktok' && source !== 'instagram' && source !== 'facebook')
    )
        return '';
    return (
        (options.env ?? process.env)[
            socialProviderEnvVar(
                source,
                'BUFFER_API_KEY',
                options.providerAccountKey,
            )
        ]?.trim() ?? ''
    );
}

export function publishingMethod(
    provider: BufferProvider,
    options: SocialProviderEnvOptions,
) {
    const method = readSocialProviderEnv(provider, 'PUBLISH_VIA', options);
    if (method === 'buffer' || method === 'direct') return method;
    if (
        !method &&
        !readSocialProviderEnv(provider, 'BUFFER_KEY_PROVIDER', options) &&
        !bufferKey(provider, options)
    )
        return 'direct';
    return 'invalid';
}

export function resolveConfiguredDestination(
    provider: SocialProviderName,
    destination: string | undefined,
    config: SocialProviderRuntimeConfig,
) {
    const resolvedDestination =
        destination?.trim() || config.defaultDestination;
    if (!resolvedDestination) {
        return {
            ok: false as const,
            code: 'invalid_destination' as const,
            message: `${provider} destination is required.`,
        };
    }
    if (
        config.allowedDestinations.size > 0 &&
        !config.allowedDestinations.has(resolvedDestination)
    ) {
        return {
            ok: false as const,
            code: 'invalid_destination' as const,
            message: `${provider} destination is not allowed.`,
        };
    }

    return { ok: true as const, destination: resolvedDestination };
}

/** Only return checks and fixed field names, never values or the server allowlist. */
export function checkSocialSetup(
    provider: SocialProviderName,
    destinations: string[],
    options: SocialProviderEnvOptions,
) {
    const runtime = readSocialProviderRuntimeConfig(provider, options);
    const read = (field: string) =>
        field === 'BUFFER_API_KEY' && supportsBuffer(provider)
            ? bufferKey(provider, options)
            : readSocialProviderEnv(provider, field, options);
    const method = supportsBuffer(provider)
        ? publishingMethod(provider, options)
        : null;
    const optionsByMethod =
        method === 'buffer' || method === 'invalid'
            ? [['BUFFER_API_KEY']]
            : credentialOptions(provider);
    const credentials = optionsByMethod.map((fields) =>
        fields.filter((field) => !read(field)),
    );
    const used = credentials.findIndex((missing) => !missing.length);
    const shared =
        used >= 0 &&
        optionsByMethod[used].some(
            (field) =>
                (options.env ?? process.env)[
                    socialProviderEnvVar(
                        provider,
                        field,
                        options.providerAccountKey,
                    )
                ] === undefined,
        );
    const wrongRoute =
        (provider === 'instagram' || provider === 'facebook') &&
        destinations.some(
            (target) =>
                isMetaBufferDestination(target) !== (method === 'buffer'),
        );
    return {
        enabled: runtime.enabled,
        missing:
            wrongRoute || method === 'invalid'
                ? [
                      [
                          wrongRoute &&
                          !isMetaBufferDestination(destinations[0])
                              ? 'PUBLISH_VIA=direct'
                              : 'PUBLISH_VIA=buffer',
                      ],
                  ]
                : used >= 0
                  ? []
                  : credentials,
        shared,
        destinations: runtime.allowedDestinations.size
            ? destinations.every((item) =>
                  runtime.allowedDestinations.has(item),
              )
                ? 'allowed'
                : 'blocked'
            : provider === 'reddit' || method === 'buffer'
              ? 'blocked'
              : 'unrestricted',
        privateTikTok:
            provider === 'tiktok' &&
            method === 'direct' &&
            (read('PRIVACY_LEVEL') || 'SELF_ONLY') === 'SELF_ONLY',
    } as const;
}
