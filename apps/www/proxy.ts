import { badRequest, hasPathBackslash } from '@gredice/js/http';
import { shouldLogPostHogProxyRequest } from '@gredice/js/observability';
import { decodeRouteParam } from '@gredice/js/uri';
import { SeverityNumber } from '@opentelemetry/api';
import { postHogMiddleware } from '@posthog/next';
import {
    type NextFetchEvent,
    type NextProxy,
    type NextRequest,
    NextResponse,
} from 'next/server';
import { logPageFormat } from './lib/pageFormatLog';
import {
    flushPostHogLogs,
    getPostHogLogger,
    isPostHogLoggingEnabled,
    POSTHOG_SERVICE_NAME,
} from './lib/posthog-server';
import {
    canonicalLegacyNewsQueryPath,
    canonicalPlantArchiveQueryPath,
} from './src/canonicalQueryRedirects';
import { homepageMarkdownPath } from './src/landingContent';
import { canonicalLegacyNewsPathname } from './src/newsPaths';
import { toPageAlias } from './src/pageAliases';
import {
    negotiatedHomepageMarkdownPath,
    preferredPageFormat,
    rewriteMarkdown,
    unacceptablePageFormat,
} from './src/pageNegotiation';
import { canonicalLegacyPlantSortPathname } from './src/plantSortPaths';
import {
    negotiatedMarkdownRoute,
    publicMarkdownRoute,
} from './src/publicMarkdownPath';

const postHogApiKey =
    process.env.NODE_ENV === 'development'
        ? undefined
        : (process.env.NEXT_PUBLIC_POSTHOG_KEY ??
          process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN);
const postHogProxyHost =
    process.env.POSTHOG_PROXY_HOST ??
    process.env.NEXT_PUBLIC_POSTHOG_HOST?.replace(
        '://app.posthog.com',
        '://us.i.posthog.com',
    )
        .replace('://us.posthog.com', '://us.i.posthog.com')
        .replace('://eu.posthog.com', '://eu.i.posthog.com');

const requestLogger = getPostHogLogger(`${POSTHOG_SERVICE_NAME}.request`);

function normalizeSlugSegment(segment: string): string | null {
    const normalized = toPageAlias(decodeRouteParam(segment));
    return normalized.length > 0 ? normalized : null;
}

function getCanonicalPathname(pathname: string): string | null {
    const canonicalNewsPathname = canonicalLegacyNewsPathname(pathname);
    if (canonicalNewsPathname) {
        return canonicalNewsPathname;
    }

    const segments = pathname.split('/').filter(Boolean);

    if (segments.length === 2 && segments[0] === 'biljke') {
        const plantAlias = normalizeSlugSegment(segments[1]);
        return plantAlias ? `/biljke/${plantAlias}` : null;
    }

    if (
        segments.length === 4 &&
        segments[0] === 'biljke' &&
        segments[2] === 'sorte'
    ) {
        const plantAlias = normalizeSlugSegment(segments[1]);
        const sortAlias = normalizeSlugSegment(segments[3]);
        if (!plantAlias || !sortAlias) {
            return null;
        }
        const normalizedPathname = [
            '',
            'biljke',
            plantAlias,
            'sorte',
            sortAlias,
        ].join('/');
        return (
            canonicalLegacyPlantSortPathname(normalizedPathname) ??
            normalizedPathname
        );
    }

    if (segments.length === 2 && segments[0] === 'radnje') {
        const operationAlias = normalizeSlugSegment(segments[1]);
        return operationAlias ? `/radnje/${operationAlias}` : null;
    }

    if (
        segments.length === 2 &&
        segments[0] === 'blokovi' &&
        segments[1] !== 'biljke' &&
        segments[1] !== 'ljubimci'
    ) {
        const blockAlias = normalizeSlugSegment(segments[1]);
        return blockAlias ? `/blokovi/${blockAlias}` : null;
    }

    if (
        segments.length === 3 &&
        segments[0] === 'blokovi' &&
        segments[1] === 'biljke' &&
        segments[2] !== 'generator'
    ) {
        const plantAlias = normalizeSlugSegment(segments[2]);
        return plantAlias ? `/blokovi/biljke/${plantAlias}` : null;
    }

    return null;
}

function getProxyAttributes(response: Response) {
    const rewriteTarget = response.headers.get('x-middleware-rewrite');
    const redirectTarget = response.headers.get('location');

    if (redirectTarget) {
        return {
            'http.response.header.location': redirectTarget,
            'next.proxy_result': 'redirect',
        };
    }

    if (rewriteTarget) {
        return {
            'next.proxy_result': 'rewrite',
            'next.rewrite_target': rewriteTarget,
        };
    }

    return {
        'next.proxy_result': 'next',
    };
}

const baseProxyHandler: NextProxy = postHogApiKey
    ? postHogMiddleware({
          apiKey: postHogApiKey,
          proxy: postHogProxyHost ? { host: postHogProxyHost } : true,
      })
    : function proxy(_request: NextRequest) {
          return NextResponse.next();
      };

const proxyHandler: NextProxy = async (
    request: NextRequest,
    event: NextFetchEvent,
) => {
    const { pathname, searchParams } = request.nextUrl;
    if (hasPathBackslash(pathname)) return badRequest();

    if (
        pathname === homepageMarkdownPath ||
        pathname === negotiatedHomepageMarkdownPath ||
        pathname.startsWith(`${publicMarkdownRoute}/`) ||
        pathname.startsWith(`${negotiatedMarkdownRoute}/`) ||
        pathname === '/openapi.json' ||
        pathname === '/api' ||
        pathname === '/api/v1' ||
        pathname.startsWith('/api/v1/')
    ) {
        return NextResponse.next();
    }

    if (pathname.length > 4 && pathname.endsWith('.md')) {
        return rewriteMarkdown(request, 'explicit');
    }

    const canonicalQueryPath =
        canonicalLegacyNewsQueryPath(pathname, searchParams) ??
        canonicalPlantArchiveQueryPath(pathname, searchParams);
    const canonicalPathname = getCanonicalPathname(pathname);
    let response: Response;
    if (canonicalQueryPath) {
        response = NextResponse.redirect(
            new URL(canonicalQueryPath, request.nextUrl),
            308,
        );
    } else if (canonicalPathname && canonicalPathname !== pathname) {
        const url = request.nextUrl.clone();
        // Next derives implicit cache tags from the pathname.
        // Redirect slug-backed routes before rendering so headers stay ASCII-safe.
        url.pathname = canonicalPathname;
        response = NextResponse.redirect(url, 308);
    } else {
        const format = preferredPageFormat(request);
        if (format === 'markdown')
            return rewriteMarkdown(request, 'negotiated');
        if (format === 'unacceptable') {
            const rejected = unacceptablePageFormat(request.method);
            logPageFormat(request, pathname, 'negotiated', rejected);
            return rejected;
        }
        response =
            (await baseProxyHandler(request, event)) ?? NextResponse.next();
        if (format === 'html' && response.headers.has('x-middleware-next')) {
            response.headers.append('Vary', 'Accept');
            logPageFormat(request, pathname, 'negotiated');
        }
    }
    const proxyAttributes = getProxyAttributes(response);

    if (
        isPostHogLoggingEnabled() &&
        shouldLogPostHogProxyRequest({
            pathname: request.nextUrl.pathname,
            proxyResult: proxyAttributes['next.proxy_result'],
        })
    ) {
        requestLogger.emit({
            attributes: {
                'http.method': request.method,
                'posthog.log_type': 'request',
                'server.address': request.nextUrl.hostname,
                'url.path': request.nextUrl.pathname,
                ...proxyAttributes,
                ...(request.headers.get('referer')
                    ? {
                          'http.request.header.referer':
                              request.headers.get('referer'),
                      }
                    : {}),
                ...(request.headers.get('user-agent')
                    ? {
                          'user_agent.original':
                              request.headers.get('user-agent'),
                      }
                    : {}),
            },
            body: `${request.method} ${request.nextUrl.pathname}`,
            severityNumber: SeverityNumber.INFO,
            severityText: 'INFO',
        });

        event.waitUntil(flushPostHogLogs());
    }

    return response;
};

export default proxyHandler;

export const config = {
    matcher: [
        '/(.*%5[cC].*)',
        // Next strips Flight headers inside Proxy. Let the matcher distinguish
        // client navigations before that normalization takes place.
        { source: '/', missing: [{ type: 'header', key: 'rsc', value: '1' }] },
        {
            source: '/((?!$|_next/static|_next/image|_vercel|favicon.ico|assets|api/gredice).*)',
            missing: [{ type: 'header', key: 'rsc', value: '1' }],
        },
    ],
};
