import 'server-only';

import timers from 'node:timers/promises';
import type { BufferProvider } from '../config';
import {
    type FetchLike,
    getArray,
    getNestedString,
    getRecord,
    getString,
    invalidDestination,
    invalidRequest,
    isRecord,
    providerUnavailable,
    readJsonResponse,
} from '../http';
import type { SocialPublishError } from '../types';

const graphqlUrl = 'https://api.buffer.com';
const uploadUrl = 'https://uploads.buffer.com/uploads/url';

type Result<T> = { ok: true; value: T } | SocialPublishError;
type Channel = { id: string; organizationId: string };
type Asset = { id: string; type: 'video' | 'image' };

export type BufferMetadata =
    | { tiktok: { title: string } }
    | {
          instagram: {
              type: 'post' | 'reel' | 'story';
              shouldShareToFeed: boolean;
          };
      }
    | {
          facebook: {
              type: 'post' | 'reel' | 'story';
              linkAttachment?: { url: string };
          };
      };

export const channelLabels = {
    tiktok: 'TikTok',
    instagram: 'Instagram',
    facebook: 'Facebook',
};

function handle(name: string) {
    return name.replace(/^@/, '').toLowerCase();
}

function requestError(status: number, code?: string): SocialPublishError {
    if (
        status === 401 ||
        status === 403 ||
        code === 'UNAUTHORIZED' ||
        code === 'FORBIDDEN'
    )
        return {
            ok: false,
            code: 'auth_failed',
            message:
                'Buffer je odbio pristup. Provjeri API ključ i njegove dozvole.',
            retriable: false,
        };
    if (status === 429 || code === 'RATE_LIMIT_EXCEEDED')
        return {
            ok: false,
            code: 'rate_limited',
            message: 'Dosegnuto je ograničenje Buffer API-ja. Pokušaj kasnije.',
            retriable: true,
        };
    if (status >= 500 || code === 'UNEXPECTED')
        return providerUnavailable('Buffer trenutačno nije dostupan.');
    if (status === 422)
        return invalidRequest(
            'Buffer ne može preuzeti medij. Provjeri javnu poveznicu, format i veličinu datoteke.',
        );
    return invalidRequest(
        'Buffer je odbio zahtjev. Provjeri dozvole i podatke objave.',
    );
}

// Do not propagate Buffer responses or exceptions. They may contain private URLs or key details.
export class BufferClient {
    constructor(
        private readonly key: string,
        private readonly fetchImpl: FetchLike,
    ) {}

    private async request(
        url: typeof graphqlUrl | typeof uploadUrl,
        body: Record<string, unknown>,
    ): Promise<Result<Record<string, unknown>>> {
        const uploading = url === uploadUrl;
        try {
            const response = await this.fetchImpl(url, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${this.key}`,
                    'Content-Type': 'application/json',
                    ...(uploading ? { Prefer: 'wait=30' } : {}),
                },
                cache: 'no-store',
                redirect: 'error',
                signal: AbortSignal.timeout(uploading ? 40_000 : 12_000),
                body: JSON.stringify(body),
            });
            const payload = await readJsonResponse(response);
            const errors = getArray(payload, 'errors');
            if (!response.ok || errors.length) {
                // A GraphQL error can accompany a successful mutation.
                const action = getRecord(
                    getRecord(payload, 'data'),
                    'createPost',
                );
                if (getNestedString(action, 'post', 'id'))
                    return providerUnavailable(
                        'Provjeri status objave u Bufferu.',
                    );
                return {
                    ...requestError(
                        response.status,
                        getNestedString(errors[0], 'extensions', 'code'),
                    ),
                    details: { status: response.status },
                };
            }
            const value = uploading ? payload : getRecord(payload, 'data');
            if (isRecord(value)) return { ok: true, value };
        } catch {
            // The caller handles an uncertain result separately for createPost.
        }
        return providerUnavailable(
            'Nema potvrde od Buffera. Provjeri vezu s Bufferom.',
        );
    }

    async postStatus(id: string) {
        const response = await this.request(graphqlUrl, {
            query: `query PostStatus($input: PostInput!) {
                post(input: $input) { id channelId schedulingType status externalLink sentAt }
            }`,
            variables: { input: { id } },
        });
        return response.ok ? getRecord(response.value, 'post') : null;
    }

    async channels(
        provider: BufferProvider,
        destinations: string[],
    ): Promise<Result<Channel[]>> {
        const account = await this.request(graphqlUrl, {
            query: 'query Organizations { account { organizations { id } } }',
        });
        if (!account.ok) return account;
        const organizations = getArray(
            getRecord(account.value, 'account'),
            'organizations',
        );
        const channels: unknown[] = [];
        for (const organization of organizations) {
            const organizationId = getString(organization, 'id');
            if (!organizationId)
                return providerUnavailable(
                    'Buffer nije vratio podatke o organizaciji.',
                );
            const result = await this.request(graphqlUrl, {
                query: `query Channels($input: ChannelsInput!) {
                    channels(input: $input) {
                        id organizationId service type name isLocked isDisconnected isQueuePaused
                    }
                }`,
                variables: { input: { organizationId } },
            });
            if (!result.ok) return result;
            if (!Array.isArray(result.value.channels))
                return providerUnavailable('Buffer nije vratio popis kanala.');
            channels.push(...result.value.channels);
        }

        const label = channelLabels[provider];
        const matches: Channel[] = [];
        for (const destination of destinations) {
            const found = channels.filter(
                (channel) =>
                    getString(channel, 'service') === provider &&
                    (provider === 'tiktok'
                        ? handle(getString(channel, 'name') ?? '') ===
                          handle(destination)
                        : getString(channel, 'id') ===
                          destination.slice('buffer:'.length)),
            );
            if (!found.length)
                return invalidDestination(
                    `U Bufferu nema odgovarajućeg ${label} kanala. Provjeri odredište i povezane kanale.`,
                );
            if (found.length !== 1)
                return invalidDestination(
                    `Više ${label} kanala u Bufferu ima istu oznaku. Provjeri povezane račune.`,
                );
            const [channel] = found;
            const id = getString(channel, 'id');
            const organizationId = getString(channel, 'organizationId');
            if (!id || !organizationId || !isRecord(channel))
                return invalidDestination(
                    `Nedostaju podaci o ${label} kanalu u Bufferu.`,
                );
            if (provider === 'facebook' && channel.type !== 'page')
                return invalidDestination(
                    'Za automatsku objavu odaberi Facebook stranicu u Bufferu.',
                );
            if (
                provider === 'instagram' &&
                channel.type !== 'business' &&
                channel.type !== 'account'
            )
                return invalidDestination(
                    'Za automatsku objavu poveži profesionalni Instagram račun u Bufferu.',
                );
            if (channel.isLocked !== false)
                return invalidDestination(
                    `Otključaj ${label} kanal u Bufferu.`,
                );
            if (channel.isDisconnected !== false)
                return invalidDestination(
                    `Ponovno poveži ${label} kanal u Bufferu.`,
                );
            if (channel.isQueuePaused !== false)
                return invalidDestination(
                    `Nastavi pauzirane objave na ${label} kanalu u Bufferu.`,
                );
            matches.push({ id, organizationId });
        }
        return { ok: true, value: matches };
    }

    async upload(
        organizationId: string,
        media: { url: string; name: string; type: Asset['type'] },
    ): Promise<Result<Asset>> {
        const upload = await this.request(uploadUrl, {
            url: media.url,
            metadata: { organizationId, name: media.name },
        });
        if (!upload.ok) return upload;
        const id = getString(upload.value, 'id');
        if (!id)
            return providerUnavailable(
                'Buffer nije potvrdio prijenos datoteke.',
            );
        let asset: unknown = upload.value;
        // A 202 upload is still processing. Buffer recommends starting at 5s and doubling.
        for (const delay of [5_000, 10_000, 20_000]) {
            if (getString(asset, 'status') !== 'processing') break;
            await timers.setTimeout(delay);
            const poll = await this.request(graphqlUrl, {
                query: `query Assets($input: AssetsInput!) {
                    assets(input:$input) { edges { node { id type status } } }
                }`,
                variables: { input: { organizationId, ids: [id] } },
            });
            if (!poll.ok) return poll;
            asset = getRecord(
                getArray(getRecord(poll.value, 'assets'), 'edges')[0],
                'node',
            );
            if (getString(asset, 'id') !== id)
                return providerUnavailable(
                    'Buffer nije pronašao prenesenu datoteku.',
                );
        }
        if (getString(asset, 'status') === 'processing')
            return providerUnavailable(
                'Buffer još obrađuje datoteku. Objava nije poslana.',
            );
        if (
            getString(asset, 'status') !== 'ready' ||
            getString(asset, 'type') !== media.type
        )
            return invalidRequest(
                'Buffer ne može obraditi datoteku. Provjeri vrstu i format medija.',
            );
        return { ok: true, value: { id, type: media.type } };
    }

    async share(
        channelId: string,
        assets: Asset[],
        text: string,
        metadata?: BufferMetadata,
    ) {
        const result = await this.request(graphqlUrl, {
            query: `mutation Share($input: CreatePostInput!) {
                createPost(input:$input) {
                    __typename
                    ... on PostActionSuccess { post { id status } }
                }
            }`,
            variables: {
                input: {
                    channelId,
                    text,
                    mode: 'shareNow',
                    schedulingType: 'automatic',
                    needsApproval: false,
                    assets: assets.map(({ id, type }) => ({ [type]: { id } })),
                    metadata,
                },
            },
        });
        if (!result.ok && result.code !== 'provider_unavailable') return result;
        const action = result.ok ? getRecord(result.value, 'createPost') : null;
        const kind = getString(action, '__typename');
        if (kind && kind !== 'PostActionSuccess')
            return invalidRequest(
                'Buffer nije prihvatio objavu. Provjeri dozvolu za automatsku objavu, ograničenja kanala i medije.',
            );
        const id = getNestedString(action, 'post', 'id');
        const status = getNestedString(action, 'post', 'status');
        if (!id || !status || kind !== 'PostActionSuccess') {
            return {
                ok: false,
                code: 'provider_unavailable',
                retriable: false,
                message:
                    'Nema potvrde slanja. Prije ponovnog slanja provjeri objavu u Bufferu kako se ne bi objavila dvaput.',
            } satisfies SocialPublishError;
        }
        if (!['scheduled', 'sending', 'sent'].includes(status))
            return invalidRequest(
                'Buffer nije potvrdio automatsku objavu. Provjeri status objave u Bufferu.',
            );
        return {
            ok: true as const,
            providerPostId: id,
            permalink: '',
            metadata: { via: 'buffer', status, channelId },
        };
    }
}
