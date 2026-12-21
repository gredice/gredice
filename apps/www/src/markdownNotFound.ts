import { PUBLIC_SITE_ORIGIN } from '../lib/seo/publicMetadata';
import { markdownContentType } from './pageNegotiation';

const notFoundMarkdown = `# 404: Stranica nije pronađena

Tražena stranica ne postoji. Dostupne stranice možeš pronaći u ovim izvorima:

- [Karta web-mjesta](${PUBLIC_SITE_ORIGIN}/sitemap.xml)
- [Vodič kroz sadržaj za AI asistente](${PUBLIC_SITE_ORIGIN}/llms.txt)
`;

export function markdownNotFoundResponse(method: string) {
    return new Response(method === 'HEAD' ? null : notFoundMarkdown, {
        status: 404,
        headers: {
            'Cache-Control': 'private, no-store',
            'Content-Language': 'hr',
            'Content-Type': markdownContentType,
            'X-Robots-Tag': 'noindex',
        },
    });
}
