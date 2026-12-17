import 'server-only';

import {
    publishingMethod,
    readSocialProviderEnv,
    readSocialProviderRuntimeConfig,
    type SocialProviderEnvOptions,
} from '../config';
import {
    type FetchLike,
    getArray,
    getNumber,
    getRecord,
    getString,
    isRecord,
} from '../http';
import { metaGraphVersion, readMetaObject } from './metaGraph';

// Probe only a server-approved destination. Never return the token, remote
// response, account metadata or provider error text to the admin client.
export async function checkMetaDestination(
    provider: 'facebook' | 'instagram',
    destination: string,
    options: SocialProviderEnvOptions,
    fetchImpl: FetchLike = fetch,
) {
    const config = readSocialProviderRuntimeConfig(provider, options);
    const token = readSocialProviderEnv(provider, 'ACCESS_TOKEN', options);
    if (
        !token ||
        publishingMethod(provider, options) !== 'direct' ||
        !/^\d+$/.test(destination) ||
        !config.allowedDestinations.has(destination)
    ) {
        return {
            ok: false,
            message:
                'Za provjeru dopusti ID odredišta u ALLOWED_DESTINATIONS i postavi izravni pristup Meti.',
        };
    }

    const path =
        provider === 'facebook'
            ? 'me?fields=id,can_post'
            : `${destination}/content_publishing_limit?fields=quota_usage,config`;
    const version = metaGraphVersion(provider, options);
    const failed = {
        ok: false,
        message:
            'Meta nije potvrdila pristup. Provjeri token, dozvole i ID odredišta pa pokušaj ponovno.',
    };
    const payload = await readMetaObject(
        fetchImpl,
        `https://graph.facebook.com/${version}/${path}`,
        token,
    );
    if (provider === 'facebook') {
        const page = getString(payload, 'id');
        if (!page) return failed;
        if (page !== destination)
            return {
                ok: false,
                message:
                    'Token ne pripada odabranoj Facebook stranici. Provjeri ID i token stranice.',
            };
        if (!isRecord(payload) || payload.can_post !== true)
            return {
                ok: false,
                message:
                    'Facebook nije potvrdio mogućnost objave. Provjeri dozvolu pages_manage_posts i pristup sadržaju stranice.',
            };
        return {
            ok: true,
            message:
                'Facebook je potvrdio ID stranice i osnovno pravo objave. Za videozapise u alatu Access Token Debugger provjeri i dozvole pages_show_list, pages_read_engagement i pages_manage_posts.',
        };
    }

    const [quota] = getArray(payload, 'data');
    const used = getNumber(quota, 'quota_usage');
    const total = getNumber(getRecord(quota, 'config'), 'quota_total');
    if (used === undefined || total === undefined || used < 0 || total < 1)
        return failed;
    return used >= total
        ? {
              ok: false,
              message:
                  'Instagram račun je povezan, ali dosegnut je limit objava. Pokušaj kasnije.',
          }
        : {
              ok: true,
              message:
                  'Instagram je potvrdio pristup računu. Limit objava nije dosegnut.',
          };
}
