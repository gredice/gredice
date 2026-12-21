import Negotiator from 'negotiator';
import { type NextRequest, NextResponse } from 'next/server';
import { homepageMarkdownPath } from './landingContent';
import {
    isPublicMarkdownSourcePath,
    negotiatedMarkdownRoute,
    publicMarkdownRoute,
} from './publicMarkdownPath';

const htmlContentType = 'text/html; charset=utf-8';
export const markdownContentType = 'text/markdown; charset=utf-8';
export const negotiatedHomepageMarkdownPath = `${homepageMarkdownPath}/negotiated`;

export function preferredPageFormat(request: NextRequest) {
    if (
        (request.method !== 'GET' && request.method !== 'HEAD') ||
        request.headers.has('rsc') ||
        request.headers.has('authorization') ||
        request.cookies.has('__prerender_bypass') ||
        request.cookies.has('__next_preview_data')
    )
        return;

    const { pathname } = request.nextUrl;
    if (pathname !== '/' && !isPublicMarkdownSourcePath(pathname)) return;

    const accept = request.headers.get('accept') ?? undefined;
    if (!accept || accept === '*/*') return 'html';
    const preferred = new Negotiator({ headers: { accept } }).mediaType([
        htmlContentType,
        markdownContentType,
    ]);
    if (preferred === htmlContentType) return 'html';
    if (preferred === markdownContentType) return 'markdown';
    return 'unacceptable';
}

export function rewriteMarkdown(
    request: NextRequest,
    delivery: 'explicit' | 'negotiated',
) {
    const url = request.nextUrl.clone();
    // Distinct internal routes preserve the delivery mode through the CDN
    // without relying on headers or query parameters supplied by the caller.
    if (delivery === 'explicit') {
        url.pathname = publicMarkdownRoute + url.pathname.slice(0, -3);
    } else {
        url.pathname =
            url.pathname === '/'
                ? negotiatedHomepageMarkdownPath
                : negotiatedMarkdownRoute + url.pathname;
    }
    url.search = '';
    return NextResponse.rewrite(url);
}

export function unacceptablePageFormat(method: string) {
    return new Response(
        method === 'HEAD'
            ? null
            : 'Dostupni formati: text/html, text/markdown\n',
        {
            status: 406,
            headers: {
                'Cache-Control': 'no-store',
                'Content-Language': 'hr',
                'Content-Type': 'text/plain; charset=utf-8',
                Vary: 'Accept',
            },
        },
    );
}
