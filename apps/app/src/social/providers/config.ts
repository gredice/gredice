import 'server-only';

import { credentialOptions, socialProviderEnvVar } from './setupAccess';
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
        readSocialProviderEnv(provider, field, options);
    const optionsByMethod = credentialOptions(provider);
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
    return {
        enabled: runtime.enabled,
        missing: used >= 0 ? [] : credentials,
        shared,
        destinations: runtime.allowedDestinations.size
            ? destinations.every((item) =>
                  runtime.allowedDestinations.has(item),
              )
                ? 'allowed'
                : 'blocked'
            : provider === 'reddit'
              ? 'blocked'
              : 'unrestricted',
        privateTikTok:
            provider === 'tiktok' &&
            (read('PRIVACY_LEVEL') || 'SELF_ONLY') === 'SELF_ONLY',
    } as const;
}
