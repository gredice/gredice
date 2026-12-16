import { getPublishedPriceList } from '@gredice/storage';

function notFound() {
    return new Response('Not found', {
        status: 404,
        headers: { 'cache-control': 'no-store' },
    });
}

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const { id } = await params;
    if (!/^[1-9]\d{0,9}$/.test(id)) return notFound();
    const eventId = Number(id);
    if (eventId > 2_147_483_647) return notFound();
    const snapshot = await getPublishedPriceList(eventId);
    if (!snapshot) return notFound();
    return new Response(snapshot.csv, {
        headers: {
            'content-type': 'text/csv; charset=utf-8',
            'content-disposition': `attachment; filename="${snapshot.filename}"`,
            'cache-control': 'public, max-age=31536000, immutable',
        },
    });
}
