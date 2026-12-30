import { clientPublic } from '@gredice/client';
import 'server-only';
import { cache } from 'react';
import { PublicApiResponseError, readPublicApi } from '../lib/publicApiRead';

export const getPlantStatistics = cache(() =>
    readPublicApi({
        async read(signal) {
            const response =
                await clientPublic().api.data.statistics.plants.$get(
                    undefined,
                    { init: { cache: 'no-store', signal } },
                );
            if (response.status !== 200)
                throw new PublicApiResponseError(response);
            return response.json();
        },
        async recover(signal) {
            const { getPublicPlantStatistics } = await import(
                '@gredice/storage'
            );
            signal.throwIfAborted();
            return (await getPublicPlantStatistics()).statistics;
        },
        failureMessage: 'Failed to fetch plants statistics',
        recoveryMessage: 'Recovered plant statistics after edge challenge',
    }),
);
