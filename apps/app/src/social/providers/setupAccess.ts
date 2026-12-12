import type { SocialProvider } from '@gredice/storage';

export function socialProviderEnvVar(
    provider: SocialProvider,
    field: string,
    providerAccountKey?: string,
) {
    const key = providerAccountKey
        ?.trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    const prefix = `SOCIAL_PROVIDER_${provider.toUpperCase()}`;
    return key ? `${prefix}_${key}_${field}` : `${prefix}_${field}`;
}

// Each group is a complete alternative accepted by the publishing adapter.
export function credentialOptions(provider: SocialProvider) {
    switch (provider) {
        case 'reddit':
            return [
                ['ACCESS_TOKEN'],
                ['CLIENT_ID', 'CLIENT_SECRET', 'REFRESH_TOKEN', 'USER_AGENT'],
            ];
        case 'google_business':
            return [
                ['ACCESS_TOKEN'],
                ['CLIENT_ID', 'CLIENT_SECRET', 'REFRESH_TOKEN'],
            ];
        case 'whatsapp':
            return [['ACCESS_TOKEN', 'PHONE_NUMBER_ID']];
        default:
            return [['ACCESS_TOKEN']];
    }
}
