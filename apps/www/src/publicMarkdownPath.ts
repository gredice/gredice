import { isExcludedSitemapPath } from '../lib/sitemap/sitemapPolicy';

export const publicMarkdownRoute = '/api/public-markdown';
export const negotiatedMarkdownRoute = '/api/negotiated-markdown';

export function isPublicMarkdownSourcePath(pathname: string) {
    if (
        !pathname.startsWith('/') ||
        pathname.endsWith('/') ||
        /\/\/|[\\?#]|%(?:2f|5c)/i.test(pathname)
    ) {
        return false;
    }

    let path: string;
    try {
        path = decodeURIComponent(pathname).toLowerCase();
    } catch {
        return false;
    }

    if (
        // Static files and metadata must retain their native representations.
        /\.(?:md|txt|xml|json|webmanifest|csv|pdf|ico|png|jpe?g|gif|webp|svg|avif|js|css|woff2?)$/.test(
            path,
        ) ||
        /[?#\\]/.test(path) ||
        /(?:^|\/)\.{1,2}(?:\/|$)/.test(path) ||
        /^\/(?:assets|ingest|_next|_vercel|novosti\/(?:api|debug|archive-filter|_next|_vercel|assets|ingest))(?:\/|$)/.test(
            path,
        )
    ) {
        return false;
    }

    // The English business pages have their own content and a Croatian canonical.
    return (
        ['/about', '/contact', '/privacy'].includes(path) ||
        !isExcludedSitemapPath(path)
    );
}
