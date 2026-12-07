import Negotiator from 'negotiator';
import { PUBLIC_SITE_ORIGIN } from '../lib/seo/publicMetadata';
import { KnownPages } from './KnownPages';
import { landingHeroCopy, landingSteps } from './landingContent';

const htmlContentType = 'text/html; charset=utf-8';
const markdownContentType = 'text/markdown; charset=utf-8';

const homepageMarkdown = `# ${landingHeroCopy.title} ${landingHeroCopy.tagline}

${landingHeroCopy.description}

[Složi svoju gredicu](${KnownPages.GardenApp})

## Kako funkcionira

Dobivaš vlastitu podignutu gredicu od 2 m² na partnerskom OPG-u.

1. **${landingSteps.plan.title}.** ${landingSteps.plan.description} [Vodič za prvu gredicu](${PUBLIC_SITE_ORIGIN}${KnownPages.FirstRaisedBedGuide})
2. **${landingSteps.grow.title}.** ${landingSteps.grow.description} [Sve radnje i cijene](${PUBLIC_SITE_ORIGIN}${KnownPages.Operations})
3. **${landingSteps.harvest.title}.** ${landingSteps.harvest.description} [Provjeri dostavu](${PUBLIC_SITE_ORIGIN}${KnownPages.Delivery})

## Biljke i cijene

- [Katalog biljaka](${PUBLIC_SITE_ORIGIN}${KnownPages.Plants})
- [Cjenik sadnje i radnji](${PUBLIC_SITE_ORIGIN}${KnownPages.Pricing})
- [Česta pitanja](${PUBLIC_SITE_ORIGIN}${KnownPages.FAQ})
- [O nama i našim OPG-ovima](${PUBLIC_SITE_ORIGIN}${KnownPages.AboutUs})
`;

export function getHomepageMarkdownResponse(method: string, alternate = false) {
    return new Response(method === 'HEAD' ? null : homepageMarkdown, {
        headers: {
            'Content-Language': 'hr',
            'Content-Type': markdownContentType,
            ...(alternate
                ? {
                      Link: `<${PUBLIC_SITE_ORIGIN}/>; rel="canonical"`,
                      'X-Robots-Tag': 'noindex',
                  }
                : { 'Cache-Control': 'no-store', Vary: 'Accept' }),
        },
    });
}

export function negotiateHomepage(request: Request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return;

    const accept = request.headers.get('accept') ?? undefined;
    const preferred = new Negotiator({ headers: { accept } }).mediaType([
        htmlContentType,
        markdownContentType,
    ]);

    if (preferred === htmlContentType) return;
    if (preferred === markdownContentType) {
        return getHomepageMarkdownResponse(request.method);
    }

    return new Response(
        request.method === 'HEAD'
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
