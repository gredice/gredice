import { timingSafeEqual } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { domainSignature, toPublicEvent } from '@gredice/js/liveActivity';
import {
    parsePublication,
    publishDomain,
    readPublication,
} from '../../../../lib/live/azureDomainActivity';
import { queryDomainEvents } from '../../../../lib/live/getLiveActivitySnapshot';
import { liveStorage } from '../../../../lib/live/liveStorage';
import { liveTables } from '../../../../lib/live/liveTables';

export async function POST(request: Request) {
    const secret = process.env.STATUS_DOMAIN_SECRET?.trim();
    const signature = request.headers.get('x-status-domain');
    if (
        process.env.VERCEL_ENV !== 'production' ||
        request.headers.get('host') !== 'status.gredice.com' ||
        !secret ||
        !signature ||
        !/^[a-f0-9]{64}$/.test(signature)
    )
        return new Response(null, { status: 401 });
    const headers = { 'Cache-Control': 'private, no-store' };
    let publication: ReturnType<typeof parsePublication> | null;
    try {
        const length = Number(request.headers.get('content-length'));
        if (!length || length > 96000)
            return new Response(null, { status: 413 });
        const body = await request.text();
        if (
            Buffer.byteLength(body) !== length ||
            !timingSafeEqual(
                Buffer.from(domainSignature(secret, body)),
                Buffer.from(signature),
            )
        )
            return new Response(null, { status: 401 });
        publication =
            /^parity:\d{13}$/.test(body) &&
            Math.abs(Number(body.slice(7)) - Date.now()) < 30000
                ? null
                : parsePublication(body, Date.now());
    } catch {
        return new Response(null, { status: 400 });
    }
    try {
        if (liveStorage().stage !== 'azure')
            return new Response(null, { status: 503 });
        if (!publication) {
            if (process.env.STATUS_DOMAIN_READ === 'published')
                return new Response(null, { status: 404 });
            const snapshot = await readPublication(liveTables('reader').domain);
            const expected = (
                await queryDomainEvents(new Date(snapshot.cutoff))
            ).map(toPublicEvent);
            return Response.json(
                {
                    matched: isDeepStrictEqual(expected, snapshot.events),
                    cutoff: snapshot.cutoff,
                    count: snapshot.events.length,
                },
                { headers },
            );
        }
        if (
            !(await publishDomain(liveTables('checkpoint').domain, publication))
        )
            return new Response(null, { status: 409 });
        return new Response(publication.version, {
            headers: { 'Cache-Control': 'private, no-store' },
        });
    } catch {
        console.warn('Live domain publication unavailable');
        return new Response(null, { status: 503 });
    }
}
