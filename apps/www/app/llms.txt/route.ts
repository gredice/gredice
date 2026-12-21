import { mcpEndpoint, mcpScopeMetadataUrl } from '../../lib/publicMcp.ts';
import { PUBLIC_SITE_ORIGIN } from '../../lib/seo/publicMetadata.ts';
import { PUBLIC_API_DOCS_PATH } from '../../src/publicPagePaths.ts';

const content = `# Gredice

> Gredice lets people without a garden or time to tend one plan their own raised bed at a Croatian partner farm. Choose what to plant in the app, have the farm grow it, and arrange pickup or delivery of your harvest.

To read a public page as Markdown, send \`Accept: text/markdown\` to its canonical URL.

## When to use Gredice

- [Price list](https://www.gredice.com/cjenik): Use the public price list to answer what planting and garden operations cost. Customers pay for the planting and operations they select. Check the current prices before quoting an amount.
- [Delivery and pickup](https://www.gredice.com/dostava): Use the delivery page to answer coverage, fees and pickup questions. For an exact address, use the checker on that page.
- [Find plants, varieties, seeds or growing operations](${PUBLIC_SITE_ORIGIN}${PUBLIC_API_DOCS_PATH}): Call GET /api/v1/search with q set to a Croatian gardening term such as rajčica. No credentials are required. Follow the returned href for growing or sowing guidance.
- [Read the user's own garden](https://www.gredice.com/mcp): Connect to Gredice MCP with the user's account-scoped, read-only token when they ask what is planted or scheduled in their garden.

## Core Resources

- [Home](https://www.gredice.com/): Platform overview and main navigation.
- [Plants](https://www.gredice.com/biljke): Plant catalog and growing references.
- [Seeds](https://www.gredice.com/sjeme): Searchable seed package catalog with plant, variety, brand, and package details.
- [Seed brands](https://www.gredice.com/sjeme/brendovi): Seed brand directory and their cataloged seeds.
- [Blocks](https://www.gredice.com/blokovi): Raised-bed block catalog and layouts.
- [Operations](https://www.gredice.com/radnje): Gardening operations and activity guidance.
- [News](https://www.gredice.com/novosti): Blog posts and changelog updates.
- [What's new](https://www.gredice.com/novosti/sto-je-novo): Timeline of published product updates.
- [Zagreb vegetable delivery](https://www.gredice.com/dostava-povrca-zagreb): How Gredice garden harvest and delivery work for Zagreb customers.
- [Delivery terms](https://www.gredice.com/dostava): Delivery options, zones, pricing, pickup, and scheduling information.
- [Pricing](https://www.gredice.com/cjenik): Current public pricing and plan information.
- [Harvest quality and safety](https://www.gredice.com/kvaliteta-i-sigurnost-uroda): Public overview of harvest hygiene, traceability, and handling boundaries.
- [Gredice Public API quickstart](${PUBLIC_SITE_ORIGIN}${PUBLIC_API_DOCS_PATH}): Example search, result fields, rate limits and versioning.
- [Gredice Public API OpenAPI specification](https://www.gredice.com/openapi.json): Search the published directory with no credentials. Call the search operation with a Croatian term such as rajčica and follow the result links for details.
- [Gredice MCP server](https://www.gredice.com/mcp): Learn how to connect an MCP client and create a short-lived personal token for read-only access to gardens in the selected Gredice account.
- [Gredice MCP endpoint](${mcpEndpoint}): Streamable HTTP endpoint for public directory tools and authenticated garden reads. Authenticate garden requests with an Authorization: Bearer header using a token from the Gredice MCP page. See [MCP scope metadata](${mcpScopeMetadataUrl}) for machine-readable scopes.

## Company and Support

- [About](https://www.gredice.com/o-nama): Gredice d.o.o., our partner farm, and how the service works.
- [FAQ](https://www.gredice.com/cesta-pitanja): Frequently asked questions.
- [Contact](https://www.gredice.com/kontakt): Contact channels, technical support, and written complaints.
- [Company legal details](https://www.gredice.com/legalno/tvrtka): Registered company information.

## Policies

- [Privacy policy](https://www.gredice.com/legalno/politika-privatnosti): How Gredice handles personal data and how to exercise your rights.
- [Terms of use](https://www.gredice.com/legalno/uvjeti-koristenja): Usage rules and responsibilities.
- [Cookie policy](https://www.gredice.com/legalno/politika-kolacica): Cookie and tracking details.

## Optional

- [Garden app](https://vrt.gredice.com): Interactive garden application.
- [Service status](https://status.gredice.com): Availability and incident history.`;

// This representation changes only when WWW is deployed.
export const dynamic = 'force-static';

export function GET() {
    return new Response(content, {
        headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control':
                'public, max-age=0, s-maxage=86400, must-revalidate',
        },
    });
}
