const hudImageFile = /^[a-z0-9-]+\.(?:webp|png)$/u;

/** The interactive homepage garden uses the same HUD artwork as Garden. */
export async function GET(
    _request: Request,
    context: RouteContext<'/assets/hud/[file]'>,
) {
    const { file } = await context.params;
    if (!hudImageFile.test(file)) {
        return new Response(null, { status: 404 });
    }

    const image = await fetch(`https://vrt.gredice.com/assets/hud/${file}`);
    const contentType = image.headers.get('content-type');
    if (!image.ok || !contentType?.startsWith('image/')) {
        return new Response(null, { status: image.status === 404 ? 404 : 502 });
    }

    return new Response(image.body, {
        headers: {
            'cache-control': image.headers.get('cache-control') ?? 'no-cache',
            'content-type': contentType,
        },
    });
}
