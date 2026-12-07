const content = `# Gredice

> Gredice is a Croatian platform for garden planning, plant knowledge, growing operations, and practical guides for home growers.

Gredice publishes canonical public information at https://www.gredice.com. Use the public API when you need structured results for Croatian plants, seeds, varieties, or growing operations. Use the linked public pages for detailed growing guidance, prices, and delivery terms.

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
- [Gredice Public API OpenAPI specification](https://www.gredice.com/openapi.json): Search the published directory with no credentials. Call the search operation with a Croatian term such as rajčica and follow the result links for details.
- [Gredice MCP server](https://www.gredice.com/mcp): Learn how to connect an MCP client and create a short-lived personal token for read-only access to gardens in the selected Gredice account.
- [Gredice MCP endpoint](https://api.gredice.com/api/mcp): Streamable HTTP endpoint for public directory tools and authenticated garden reads. Authenticate garden requests with an Authorization: Bearer header using a token from the Gredice MCP page.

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

export function GET() {
    return new Response(content, {
        headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control':
                'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
        },
    });
}
