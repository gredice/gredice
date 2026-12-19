// The minute dispatcher owns the signal. Only the Admin worker has provider
// credentials. Receipt checks and unfinished uploads have separate endpoints.
export async function confirmSocialPosts(send = fetch) {
    return runSocialWorker('confirm', send);
}

export async function processInstagramMedia(send = fetch) {
    return runSocialWorker('instagram-processing', send);
}

async function runSocialWorker(
    path: 'confirm' | 'instagram-processing',
    send: typeof fetch,
) {
    const secret = process.env.SOCIAL_PUBLISHING_QUEUE_SECRET?.trim();
    const app =
        process.env.GREDICE_ADMIN_APP_URL?.trim() ||
        (process.env.VERCEL_ENV === 'production'
            ? 'https://app.gredice.com'
            : '');
    if (!secret || !app)
        return Response.json({ success: false }, { status: 503 });
    const response = await send(
        new URL(`/api/social-publishing/${path}`, app),
        {
            method: 'POST',
            redirect: 'error',
            cache: 'no-store',
            signal: AbortSignal.timeout(40_000),
            headers: { authorization: `Bearer ${secret}` },
        },
    );
    if (!response.ok) return Response.json({ success: false }, { status: 502 });
    const result: unknown = await response.json();
    if (
        !result ||
        typeof result !== 'object' ||
        !('success' in result) ||
        result.success !== true
    )
        return Response.json({ success: false }, { status: 502 });
    return Response.json(result);
}
