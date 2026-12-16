import { timingSafeEqual } from 'node:crypto';
import { domainSignature } from '@gredice/js/liveActivity';
import {
    parsePublication,
    publishDomain,
} from '../../../../lib/live/azureDomainActivity';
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
    let publication: ReturnType<typeof parsePublication>;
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
        publication = parsePublication(body, Date.now());
    } catch {
        return new Response(null, { status: 400 });
    }
    try {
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
