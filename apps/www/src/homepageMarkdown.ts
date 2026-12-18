import Negotiator from 'negotiator';
import { type NextRequest, NextResponse } from 'next/server';
import type { LandingPricingSummary } from '../app/landingPricingSummary';
import { formatPrice } from '../lib/formatPrice';
import { PUBLIC_SITE_ORIGIN } from '../lib/seo/publicMetadata';
import { KnownPages } from './KnownPages';
import {
    homepageMarkdownPath,
    landingHeroCopy,
    landingSteps,
} from './landingContent';
import { raisedBedBilling } from './raisedBedBilling';

const htmlContentType = 'text/html; charset=utf-8';
const markdownContentType = 'text/markdown; charset=utf-8';
export const negotiatedHomepageMarkdownPath = `${homepageMarkdownPath}/negotiated`;

function renderHomepageMarkdown(pricing: LandingPricingSummary | null) {
    const { minPlantPrice, cheapestOperation, delivery } = pricing ?? {};
    const deliveryAmount = delivery
        ? `Izvan Zagreba plaćaš ${formatPrice(delivery.pricePerKilometer)}/km od Gredice HQ-a. Dostavljamo unutar Hrvatske do ${delivery.zoneRadius} km.`
        : 'Izvan Zagreba cijena ovisi o udaljenosti.';

    return `# ${landingHeroCopy.title} ${landingHeroCopy.tagline}

${landingHeroCopy.description}

Gredice su za ljude koji žele uzgajati vlastito povrće i začinsko bilje bez potrebe za vlastitim zemljištem ili fizičkim radom u vrtu.

[Složi svoju gredicu](${KnownPages.GardenApp})

## Kako funkcionira

Dobivaš vlastitu podignutu gredicu od 2 m² na partnerskom OPG-u.

1. **${landingSteps.plan.title}.** ${landingSteps.plan.description} [Vodič za prvu gredicu](${PUBLIC_SITE_ORIGIN}${KnownPages.FirstRaisedBedGuide})
2. **${landingSteps.grow.title}.** ${landingSteps.grow.description} [Sve radnje i cijene](${PUBLIC_SITE_ORIGIN}${KnownPages.Operations})
3. **${landingSteps.harvest.title}.** ${landingSteps.harvest.description} [Provjeri dostavu](${PUBLIC_SITE_ORIGIN}${KnownPages.Delivery})

[Savjeti i planovi sadnje](${PUBLIC_SITE_ORIGIN}${KnownPages.Advice})

## Cijene sadnje i radnji

Plaćaš odabranu sadnju i naručene radnje. Košarica prikazuje ukupnu cijenu prije potvrde.

${raisedBedBilling.starter}

${raisedBedBilling.additional}

- Jedna sadnja${typeof minPlantPrice === 'number' ? ` od ${formatPrice(minPlantPrice)}` : ''}, ovisno o kulturi i sorti.
- Radnje${cheapestOperation ? ` od ${formatPrice(cheapestOperation.price)}` : ''} po naručenoj radnji.
- [Katalog biljaka](${PUBLIC_SITE_ORIGIN}${KnownPages.Plants})
- [Cjenik sadnje i radnji](${PUBLIC_SITE_ORIGIN}${KnownPages.Pricing})
- [Preuzmi aktualni cjenik u CSV-u](${PUBLIC_SITE_ORIGIN}${KnownPages.Pricing}/cjenik.csv)

## Dostava i preuzimanje

Dostava na adrese u Gradu Zagrebu i osobno preuzimanje u Gredice HQ-u su besplatni. ${deliveryAmount} [Provjeri svoju adresu](${PUBLIC_SITE_ORIGIN}${KnownPages.Delivery}).

## Više o Gredicama

- [Česta pitanja](${PUBLIC_SITE_ORIGIN}${KnownPages.FAQ})
- [O nama i našim OPG-ovima](${PUBLIC_SITE_ORIGIN}${KnownPages.AboutUs})
- [Gredice API dokumentacija](${PUBLIC_SITE_ORIGIN}${KnownPages.PublicApiDocs})
`;
}

export function getHomepageMarkdownResponse(
    method: string,
    pricing: LandingPricingSummary | null,
    alternate: boolean,
) {
    return new Response(
        method === 'HEAD' ? null : renderHomepageMarkdown(pricing),
        {
            headers: {
                'Content-Language': 'hr',
                'Content-Type': markdownContentType,
                Link: `<${PUBLIC_SITE_ORIGIN}/>; rel="canonical"`,
                ...(alternate
                    ? { 'X-Robots-Tag': 'noindex' }
                    : { 'Cache-Control': 'no-store', Vary: 'Accept' }),
            },
        },
    );
}

export function negotiateHomepage(request: NextRequest) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return;

    const accept = request.headers.get('accept') ?? undefined;
    const preferred = new Negotiator({ headers: { accept } }).mediaType([
        htmlContentType,
        markdownContentType,
    ]);

    if (preferred === htmlContentType) return;
    if (preferred === markdownContentType) {
        const url = request.nextUrl.clone();
        url.pathname = negotiatedHomepageMarkdownPath;
        return NextResponse.rewrite(url);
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
