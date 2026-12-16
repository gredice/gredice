import { domainSignature } from '@gredice/js/liveActivity';
import { acknowledgeLiveDomain, prepareLiveDomain } from '@gredice/storage';

export async function publishLiveDomain(
    secret: string,
    deps = {
        prepare: prepareLiveDomain,
        acknowledge: acknowledgeLiveDomain,
        send: fetch,
    },
) {
    try {
        const work = await deps.prepare();
        if (!work) return Response.json({ success: true, published: false });
        const body = JSON.stringify(work.publication);
        const result = await deps.send(
            'https://status.gredice.com/api/live/domain',
            {
                method: 'POST',
                redirect: 'error',
                cache: 'no-store',
                signal: AbortSignal.timeout(15000),
                headers: {
                    'content-type': 'application/json',
                    'x-status-domain': domainSignature(secret, body),
                },
                body,
            },
        );
        if (!result.ok || (await result.text()) !== work.publication.version)
            throw new Error('Unconfirmed publication');
        await deps.acknowledge(work.markers);
        console.info('Published live domain snapshot', {
            cutoff: work.publication.cutoff,
            count: work.publication.events.length,
        });
        return Response.json({
            success: true,
            published: true,
            count: work.publication.events.length,
        });
    } catch {
        console.warn('Live domain publication pending retry');
        return Response.json({ success: false }, { status: 503 });
    }
}
