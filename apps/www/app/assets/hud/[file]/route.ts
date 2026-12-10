const hudImageFile = /^[a-z0-9-]+\.(?:webp|png)$/u;

/** The interactive homepage garden uses the same HUD artwork as Garden. */
export async function GET(
    request: Request,
    context: RouteContext<'/assets/hud/[file]'>,
) {
    const { file } = await context.params;
    if (!hudImageFile.test(file)) {
        return new Response(null, { status: 404 });
    }

    const validators = new Headers();
    for (const header of ['if-none-match', 'if-modified-since']) {
        const value = request.headers.get(header);
        if (value) validators.set(header, value);
    }
    const image = await fetch(`https://vrt.gredice.com/assets/hud/${file}`, {
        headers: validators,
        cache: 'no-store',
    });
    const headers = new Headers({ 'Cache-Control': 'public, no-cache' });
    for (const header of ['etag', 'last-modified']) {
        const value = image.headers.get(header);
        if (value) headers.set(header, value);
    }
    if (image.status === 304)
        return new Response(null, { status: 304, headers });
    const contentType = image.headers.get('content-type');
    if (!image.ok || !contentType?.startsWith('image/')) {
        return new Response(null, { status: image.status === 404 ? 404 : 502 });
    }

    headers.set('Content-Type', contentType);
    return new Response(image.body, { headers });
}
