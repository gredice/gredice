import 'server-only';

import { getServerGrediceApiOrigin } from '@gredice/js/apiOrigin';
import { decryptOverrides, encryptOverrides } from 'flags';
import { evaluate } from 'flags/next';
import { cookies, headers } from 'next/headers';
import { connection, NextRequest } from 'next/server';
import type {
    FeatureFlagOverrideResult,
    FeatureFlagOverrideRow,
} from '../featureFlagOverrideTypes';

type App = 'garden' | 'farm' | 'www' | 'news';
type FlagMap = Parameters<typeof evaluate>[0];
type FlagValue = boolean | number | string;
type CookieStore = Awaited<ReturnType<typeof cookies>>;

const overrideLifetimeSeconds = 60 * 60;
const authMessage =
    'Prijavi se s administratorskim računom za pristup postavkama.';
const missingSecretMessage = 'Postavi FLAGS_SECRET za ovu aplikaciju.';

function getSecret() {
    const secret = process.env.FLAGS_SECRET;
    return secret && /^[A-Za-z0-9_+/-]{43}=?$/u.test(secret)
        ? secret
        : undefined;
}

function getCookieName(app: App) {
    return `gredice-${app}-flag-overrides`;
}

async function readOverrides(
    app: App,
    cookieStore: CookieStore,
    secret: string,
) {
    const token = cookieStore.get(getCookieName(app))?.value;
    if (!token) {
        return undefined;
    }

    // The SDK validates token expiry using the request-time clock.
    await connection();
    const values = await decryptOverrides(token, secret);
    return values ? { token, values } : undefined;
}

async function getOverrideRequest(token: string) {
    // WWW and News can share a host. Forward this app's cookie under the
    // SDK's standard name only for this evaluation.
    const request = new NextRequest('http://localhost', {
        headers: await headers(),
    });
    request.cookies.set('vercel-flag-overrides', token);
    return request;
}

export async function getFeatureFlagRequest(app: App) {
    const cookieStore = await cookies();
    const secret = getSecret();
    const overrides = secret && (await readOverrides(app, cookieStore, secret));
    return overrides ? getOverrideRequest(overrides.token) : undefined;
}

async function isAdmin(cookieStore: CookieStore) {
    const sessionCookies = ['gredice_session', 'gredice_refresh'].flatMap(
        (name) => {
            const value = cookieStore.get(name)?.value;
            return value ? [`${name}=${encodeURIComponent(value)}`] : [];
        },
    );
    if (sessionCookies.length === 0) {
        return false;
    }

    try {
        const response = await fetch(
            `${getServerGrediceApiOrigin()}/api/auth/current-claims`,
            {
                cache: 'no-store',
                headers: { cookie: sessionCookies.join('; ') },
                redirect: 'error',
                signal: AbortSignal.timeout(5000),
            },
        );
        if (!response.ok) {
            return false;
        }
        const claims: unknown = await response.json();
        return (
            typeof claims === 'object' &&
            claims !== null &&
            'role' in claims &&
            claims.role === 'admin'
        );
    } catch {
        return false;
    }
}

function isFlagValue(value: unknown): value is FlagValue {
    return (
        typeof value === 'boolean' ||
        typeof value === 'string' ||
        (typeof value === 'number' && Number.isFinite(value))
    );
}

export function createFeatureFlagOverrides(app: App, flags: FlagMap) {
    const cookieName = getCookieName(app);
    const definitions = Object.entries(flags).flatMap(([name, flag]) => {
        const options = (flag.options ?? []).flatMap(({ label, value }) =>
            isFlagValue(value)
                ? [
                      {
                          label: label ?? String(value),
                          rawValue: value,
                          value: JSON.stringify(value),
                      },
                  ]
                : [],
        );
        return options.length > 0
            ? [{ name, key: flag.key, description: flag.description, options }]
            : [];
    });

    async function load(): Promise<
        { message: string } | { rows: FeatureFlagOverrideRow[] }
    > {
        const cookieStore = await cookies();
        if (!(await isAdmin(cookieStore))) {
            return { message: authMessage };
        }
        const secret = getSecret();
        if (!secret) {
            return { message: missingSecretMessage };
        }

        const overrides = await readOverrides(app, cookieStore, secret);
        const request =
            overrides && (await getOverrideRequest(overrides.token));
        const values = await evaluate(flags, request);
        return {
            rows: definitions.map(({ name, key, description, options }) => {
                const currentValue: unknown = values[name];
                const overrideValue: unknown = overrides?.values[key];
                return {
                    key,
                    description,
                    effectiveLabel:
                        options.find(
                            (option) => option.rawValue === currentValue,
                        )?.label ??
                        (isFlagValue(currentValue)
                            ? String(currentValue)
                            : '—'),
                    selectedValue:
                        options.find(
                            (option) => option.rawValue === overrideValue,
                        )?.value ?? '',
                    options: options.map(({ value, label }) => ({
                        value,
                        label,
                    })),
                };
            }),
        };
    }

    async function save(
        formData: FormData,
    ): Promise<FeatureFlagOverrideResult> {
        const cookieStore = await cookies();
        if (!(await isAdmin(cookieStore))) {
            return { success: false, message: authMessage };
        }
        const secret = getSecret();
        if (!secret) {
            return { success: false, message: missingSecretMessage };
        }

        const overrides: Record<string, FlagValue> = {};
        if (formData.get('intent') !== 'reset') {
            for (const { key, options } of definitions) {
                const selections = formData.getAll(key);
                if (selections.length === 1 && selections[0] === '') {
                    continue;
                }
                const option = options.find(
                    (value) => value.value === selections[0],
                );
                if (selections.length !== 1 || !option) {
                    return {
                        success: false,
                        message:
                            'Odaberi ponuđene vrijednosti i pokušaj ponovno.',
                    };
                }
                overrides[key] = option.rawValue;
            }
        }

        const hasOverrides = Object.keys(overrides).length > 0;
        const token = hasOverrides
            ? await encryptOverrides(overrides, secret, '1h')
            : '';
        cookieStore.set(cookieName, token, {
            path: '/',
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            maxAge: hasOverrides ? overrideLifetimeSeconds : 0,
        });

        return {
            success: true,
            message: hasOverrides
                ? 'Vrijednosti su spremljene.'
                : 'Zadane vrijednosti su vraćene.',
        };
    }

    return { load, save };
}
