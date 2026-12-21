import { createHash } from 'node:crypto';
import { unstable_cache } from 'next/cache';
import type { NextRequest } from 'next/server';
import { homepageMarkdownPath } from '../../src/landingContent';
import { markdownNotFoundResponse } from '../../src/markdownNotFound';
import { markdownContentType } from '../../src/pageNegotiation';
import { getPublicHtmlOrigin } from '../../src/publicHtmlOrigin';
import { isPublicMarkdownSourcePath } from '../../src/publicMarkdownPath';
import { logPageFormat } from '../pageFormatLog';
import { PUBLIC_SITE_ORIGIN } from './publicMetadata';
import {
    renderPublicPageMarkdown,
    resolvePageLink,
} from './renderPublicPageMarkdown';

const markdownHeaders = {
    'Cache-Control': 'no-store',
    'Content-Type': markdownContentType,
};
const redirectStatuses = new Set([301, 302, 303, 307, 308]);

// Validate the current anonymous HTML before reusing its derived representation.
// This preserves timed availability, redirects and unpublishing from any source.
async function markdownForHtml(html: string, pageUrl: URL) {
    const digest = createHash('sha256').update(html).digest('hex');
    return unstable_cache(
        async () => {
            const page = renderPublicPageMarkdown(html, pageUrl);
            return (
                page && {
                    body: page.body,
                    language: page.language,
                    canonical: page.canonical.href,
                }
            );
        },
        [
            'public-markdown-v1',
            process.env.VERCEL_GIT_COMMIT_SHA ?? 'local',
            pageUrl.href,
            digest,
        ],
        { revalidate: 86400 },
    )();
}

function unavailable(method: string) {
    return new Response(
        method === 'HEAD' ? null : '# Stranica trenutačno nije dostupna\n',
        {
            status: 502,
            headers: { ...markdownHeaders, 'Content-Language': 'hr' },
        },
    );
}

function markdownRedirect(
    location: string,
    status: number,
    source: URL,
    negotiated: boolean,
) {
    const target = resolvePageLink(location, source);
    if (!target) return;

    const sameSite =
        target.origin === source.origin || target.origin === PUBLIC_SITE_ORIGIN;
    let destination = target.href;
    if (negotiated && sameSite && !target.pathname.startsWith('//')) {
        destination = target.pathname + target.search + target.hash;
    } else if (!negotiated && sameSite && target.pathname === '/') {
        destination = homepageMarkdownPath;
    } else if (
        !negotiated &&
        sameSite &&
        isPublicMarkdownSourcePath(target.pathname)
    ) {
        destination = `${target.pathname}.md`;
    }

    return new Response(null, {
        status,
        headers: { 'Cache-Control': 'no-store', Location: destination },
    });
}

export async function getPublicMarkdownResponse(
    request: NextRequest,
    segments: string[],
    delivery: 'explicit' | 'negotiated',
) {
    const pathname = `/${segments.map(encodeURIComponent).join('/')}`;
    if (!isPublicMarkdownSourcePath(pathname)) {
        return markdownNotFoundResponse(request.method);
    }

    const negotiated = delivery === 'negotiated';
    const response = await renderMarkdown(request, pathname, negotiated);
    if (negotiated) {
        response.headers.set('Vary', 'Accept');
    } else {
        response.headers.set('X-Robots-Tag', 'noindex');
    }
    logPageFormat(request, pathname, delivery, response);
    return response;
}

async function renderMarkdown(
    request: NextRequest,
    pathname: string,
    negotiated: boolean,
) {
    // Always use a trusted origin and fetch the anonymous HTML representation.
    // Keep cookies, authorization and arbitrary query parameters out of the fetch.
    const source = new URL(getPublicHtmlOrigin(request.nextUrl.origin));
    source.pathname = pathname;
    const pageUrl = new URL(source.pathname, PUBLIC_SITE_ORIGIN);

    try {
        const html = await fetch(source, {
            cache: 'no-store',
            headers: {
                Accept: 'text/html',
                // Request complete HTML using Next.js's HTML-only bot rendering.
                'User-Agent': 'GrediceMarkdown/1.0 (Slackbot-compatible)',
            },
            redirect: 'manual',
            signal: AbortSignal.timeout(12_000),
        });

        if (
            html.status !== 200 ||
            !html.headers.get('content-type')?.startsWith('text/html')
        ) {
            await html.body?.cancel();
            const location = html.headers.get('location');
            if (location && redirectStatuses.has(html.status)) {
                return (
                    markdownRedirect(
                        location,
                        html.status,
                        source,
                        negotiated,
                    ) ?? unavailable(request.method)
                );
            }
            if (html.status < 500)
                return markdownNotFoundResponse(request.method);
            return unavailable(request.method);
        }

        const page = await markdownForHtml(await html.text(), pageUrl);
        if (!page) return markdownNotFoundResponse(request.method);

        return new Response(request.method === 'HEAD' ? null : page.body, {
            headers: {
                ...markdownHeaders,
                'Content-Language': page.language,
                Link: `<${page.canonical}>; rel="canonical"`,
            },
        });
    } catch {
        return unavailable(request.method);
    }
}
