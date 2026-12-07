import { isExcludedSitemapPath } from '../lib/sitemap/sitemapPolicy';

export const publicMarkdownRoute = '/api/public-markdown';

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
        path.endsWith('.md') ||
        /(?:^|\/)\.{1,2}(?:\/|$)/.test(path) ||
        /^\/(?:assets|ingest|_next|_vercel|novosti\/(?:api|debug|archive-filter))(?:\/|$)/.test(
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
