import 'server-only';

import type { SelectSocialAccount } from '@gredice/storage';
import { runTasksWithConcurrency } from '../../components/shared/media/runTasksWithConcurrency';
import {
    publishingMethod,
    readSocialProviderEnv,
    readSocialProviderRuntimeConfig,
    resolveConfiguredDestination,
    socialProviderEnvVar,
    supportsBuffer,
} from '../../src/social/providers/config';
import {
    destinationError,
    isMetaBufferDestination,
} from '../../src/social/providers/setupDestinations';
import {
    type PublishSocialPostState,
    publishingChannelKey,
    type SocialPublishOutcome,
    type ValidatedPayload,
    validateSubmission,
} from './socialPublishPayload';

type Account = Pick<
    SelectSocialAccount,
    'id' | 'provider' | 'providerAccountKey' | 'status' | 'allowedDestinations'
>;

type Destination = Pick<
    ValidatedPayload,
    'provider' | 'providerAccountKey' | 'destination'
>;

export function accountIssue(
    accounts: Account[],
    { provider, providerAccountKey, destination }: Destination,
    accountId?: number,
) {
    const match = accounts.find(
        (item) =>
            item.provider === provider &&
            item.providerAccountKey === providerAccountKey,
    );
    if (accountId !== undefined && accountId !== match?.id)
        return 'Odabrani račun nije pronađen. Ponovno odaberi kanal.';
    if (!match) {
        // Account keys with different punctuation or case can resolve to the same credentials.
        const variable = socialProviderEnvVar(
            provider,
            'ENABLED',
            providerAccountKey,
        );
        if (
            accounts.some(
                (item) =>
                    item.provider === provider &&
                    socialProviderEnvVar(
                        provider,
                        'ENABLED',
                        item.providerAccountKey,
                    ) === variable,
            )
        )
            return 'Upotrijebi točan ključ povezanog računa.';
        return null;
    }
    if (match.status !== 'active')
        return 'Odabrani društveni račun nije aktivan.';
    const allowed = match.allowedDestinations;
    if (
        Array.isArray(allowed) &&
        allowed.length &&
        !allowed.includes(destination)
    )
        return 'Odredište nije dopušteno za odabrani društveni račun.';
    return null;
}

export function destinationIssue(payload: Destination) {
    const { provider, destination } = payload;
    const method = supportsBuffer(provider)
        ? publishingMethod(provider, payload)
        : null;
    const config = readSocialProviderRuntimeConfig(provider, payload);
    if (
        destinationError(provider, destination) ||
        method === 'invalid' ||
        (method === 'buffer' && !config.allowedDestinations.size) ||
        ((provider === 'facebook' || provider === 'instagram') &&
            isMetaBufferDestination(destination) !== (method === 'buffer')) ||
        !resolveConfiguredDestination(provider, destination, config).ok
    )
        return 'Odredište nije dopušteno u postavkama poslužitelja.';
    return null;
}

type PublishingOperations = {
    listAccounts: () => Promise<Account[]>;
    reserve: (token: string) => Promise<boolean>;
    save: (
        payload: ValidatedPayload,
        accountId?: number,
    ) => Promise<SocialPublishOutcome>;
};

export async function publishSocialBatch(
    formData: FormData,
    operations: PublishingOperations,
): Promise<PublishSocialPostState> {
    const validation = validateSubmission(formData);
    if (!validation.ok) return validation.state;
    const { targets } = validation;
    const { submissionToken, intent } = targets[0].payload;
    const batch = formData.has('targets');
    try {
        const accounts = await operations.listAccounts();
        const profiles = new Set<string>();
        for (const { id, accountId, payload } of targets) {
            const issue = accountIssue(accounts, payload, accountId);
            if (issue)
                return {
                    ok: false,
                    errorCode: 'invalid_payload',
                    targetId: id || undefined,
                    message: issue,
                };
            if (batch) {
                // Direct X, TikTok and Threads calls post to the authenticated profile.
                // Two handles or keys can still point at that same profile.
                const { provider, providerAccountKey } = payload;
                const method = supportsBuffer(provider)
                    ? publishingMethod(provider, payload)
                    : null;
                if (
                    provider === 'x' ||
                    provider === 'threads' ||
                    (provider === 'tiktok' && method === 'direct')
                ) {
                    const token = readSocialProviderEnv(
                        provider,
                        'ACCESS_TOKEN',
                        payload,
                    );
                    const profile = token
                        ? `${provider}:${token}`
                        : socialProviderEnvVar(
                              provider,
                              'ACCESS_TOKEN',
                              providerAccountKey,
                          );
                    if (profiles.has(profile))
                        return {
                            ok: false,
                            errorCode: 'invalid_payload',
                            targetId: id,
                            message:
                                'Odabrani računi objavljuju na istom profilu.',
                        };
                    profiles.add(profile);
                }
                const routeIssue = destinationIssue(payload);
                if (routeIssue)
                    return {
                        ok: false,
                        errorCode: 'invalid_payload',
                        targetId: id,
                        message: routeIssue,
                    };
            }
        }
        // Reserve only after every target passes. Never release on a partial or uncertain write.
        if (!(await operations.reserve(submissionToken)))
            return {
                ok: false,
                errorCode: 'duplicate_submission',
                message:
                    'Objava je već poslana na obradu. Provjeri status objava.',
            };
    } catch {
        return {
            ok: false,
            errorCode: 'internal_error',
            message:
                'Provjera objave nije uspjela. Nijedna objava nije poslana.',
        };
    }

    const outcomes = await runTasksWithConcurrency(
        targets,
        3,
        async ({ payload, accountId }): Promise<SocialPublishOutcome> => {
            try {
                return await operations.save(payload, accountId);
            } catch {
                return {
                    ok: false,
                    uncertain: true,
                    errorCode: 'internal_error',
                    message:
                        'Slanje nije potvrđeno. Provjeri status objave prije ponovnog pokušaja.',
                };
            }
        },
    );
    if (!batch) return outcomes[0];
    const results = outcomes.map((result, index) => ({
        ...result,
        id: targets[index].id,
    }));
    if (results.length === 1) return { ...outcomes[0], results };
    const failed = results.filter((result) => !result.ok);
    if (failed.length)
        return {
            ok: false,
            errorCode: failed[0].errorCode,
            results,
            message: `Spremljeno ${results.length - failed.length} od ${results.length} objava. Provjeri rezultat svake objave.`,
        };
    const label =
        intent === 'schedule'
            ? 'Zakazano'
            : intent === 'queue'
              ? 'Dodano u red'
              : 'Prihvaćeno za slanje';
    const channelCount = new Set(
        targets.map(({ payload }) => publishingChannelKey(payload)),
    ).size;
    return {
        ok: true,
        message: `${label} · ${results.length} ${results.length < 5 ? 'objave' : 'objava'} · ${channelCount} ${channelCount === 1 ? 'kanal' : 'kanala'}`,
        results,
    };
}
