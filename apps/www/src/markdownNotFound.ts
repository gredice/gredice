import type { NextRequest } from 'next/server';
import { PUBLIC_SITE_ORIGIN } from '../lib/seo/publicMetadata';
import { getPublicHtmlOrigin } from './publicHtmlOrigin';

const notFoundMarkdown = `# 404: Stranica nije pronađena

Tražena stranica ne postoji. Dostupne stranice možeš pronaći u ovim izvorima:

- [Karta web-mjesta](${PUBLIC_SITE_ORIGIN}/sitemap.xml)
- [Vodič kroz sadržaj za AI asistente](${PUBLIC_SITE_ORIGIN}/llms.txt)
`;

function acceptsMarkdown(accept: string) {
    let markdownQuality = 0;
    let htmlQuality = 0;
    for (const range of accept.toLowerCase().split(',')) {
        const [type, ...parameters] = range.trim().split(';');
        const quality = parameters
            .map((parameter) => parameter.trim())
            .find((parameter) => parameter.startsWith('q='));
        const weight = quality === undefined ? 1 : Number(quality.slice(2));
        if (!(weight > 0 && weight <= 1)) continue;

        if (type.trim() === 'text/markdown') {
            markdownQuality = Math.max(markdownQuality, weight);
        } else if (type.trim() === 'text/html') {
            htmlQuality = Math.max(htmlQuality, weight);
        }
    }
    return markdownQuality > 0 && markdownQuality >= htmlQuality;
}

function getProbeUrl(request: NextRequest) {
    const url = new URL(getPublicHtmlOrigin(request.nextUrl.origin));
    url.pathname = request.nextUrl.pathname;
    url.search = request.nextUrl.search;
    return url;
}

export function markdownNotFoundResponse(method: string, varyOnAccept = false) {
    return new Response(method === 'HEAD' ? null : notFoundMarkdown, {
        status: 404,
        headers: {
            'Cache-Control': 'private, no-store',
            'Content-Language': 'hr',
            'Content-Type': 'text/markdown; charset=utf-8',
            'X-Robots-Tag': 'noindex',
            ...(varyOnAccept ? { Vary: 'Accept' } : {}),
        },
    });
}

export async function getMarkdownNotFoundResponse(request: NextRequest) {
    if (
        (request.method !== 'GET' && request.method !== 'HEAD') ||
        request.headers.has('rsc') ||
        request.headers.has('authorization') ||
        request.cookies.has('__prerender_bypass') ||
        /^\/(?:api|_next)(?:\/|$)/.test(request.nextUrl.pathname) ||
        !acceptsMarkdown(request.headers.get('accept') ?? '')
    ) {
        return;
    }

    // Let the normal router resolve CMS pages, dynamic routes and rewrites.
    // The HTML probe cannot re-enter Markdown negotiation or follow redirects.
    const probe = await fetch(getProbeUrl(request), {
        method: 'HEAD',
        headers: { Accept: 'text/html' },
        redirect: 'manual',
        signal: AbortSignal.timeout(5_000),
    }).catch(() => undefined);

    if (probe?.status === 404) {
        return markdownNotFoundResponse(request.method, true);
    }
}
