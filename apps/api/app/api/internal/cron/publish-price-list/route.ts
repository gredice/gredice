import {
    backfillPublishedPriceLists,
    publishPublicPriceList,
} from '@gredice/storage';

export const dynamic = 'force-dynamic';

function authorized(request: Request) {
    const secret = process.env.CRON_SECRET;
    return (
        !!secret && request.headers.get('authorization') === `Bearer ${secret}`
    );
}

export async function GET(request: Request) {
    if (!authorized(request)) {
        return new Response('Unauthorized', { status: 401 });
    }
    try {
        const snapshot = await publishPublicPriceList();
        return Response.json({
            id: snapshot.id,
            publishedAt: snapshot.createdAt,
        });
    } catch (error) {
        console.error('Failed to publish public price list', { error });
        return Response.json(
            { error: 'Price list publication failed' },
            { status: 500 },
        );
    }
}

// Operator-only repair. Never run publication or accept caller-supplied bytes.
export async function POST(request: Request) {
    if (!authorized(request))
        return new Response('Unauthorized', { status: 401 });
    const before = new URL(request.url).searchParams.get('before');
    if (
        before !== null &&
        (!/^[1-9]\d{0,9}$/.test(before) || Number(before) > 2_147_483_647)
    )
        return new Response('Invalid cursor', { status: 400 });
    try {
        return Response.json(
            await backfillPublishedPriceLists(
                before === null ? undefined : Number(before),
            ),
            { headers: { 'cache-control': 'no-store' } },
        );
    } catch {
        console.error('Failed to backfill published price lists', { before });
        return Response.json(
            { error: 'Price list backfill failed' },
            { status: 500 },
        );
    }
}
