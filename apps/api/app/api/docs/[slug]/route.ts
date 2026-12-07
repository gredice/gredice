import { openApiDocs } from '../../../../lib/docs/openApiDocs';
import { generateApiDocument } from '../../../../lib/http/apiOpenApi';
import { defineApiRoute } from '../../../../lib/http/apiRoute';
import { documentedRoutes } from '../../_handlers/routeManifest';

export const maxDuration = 300;

const sections = {
    auth: ['Auth API', 'auth'],
    mcp: ['MCP Token API', 'mcp'],
    'ai-operation-notes': ['Operation notes AI API', 'ai/operation-notes'],
    'ai-suncokret': ['Suncokret AI API', 'ai/suncokret'],
    accounts: ['Accounts API', 'accounts'],
    users: ['Users API', 'users'],
    favorites: ['Favorites API', 'favorites'],
    gardens: ['Gardens API', 'gardens'],
    data: ['Data API', 'data'],
    feedback: ['Feedback API', 'feedback'],
    occasions: ['Occasions API', 'occasions'],
    'advent-reminders': ['Advent Reminders API', 'advent-reminders'],
    'shopping-cart': ['Shopping Cart API', 'shopping-cart'],
    inventory: ['Inventory API', 'inventory'],
    checkout: ['Checkout API', 'checkout'],
    delivery: ['Delivery API', 'delivery'],
    notifications: ['Notifications API', 'notifications'],
    surveys: ['Surveys API', 'surveys'],
    newsletter: ['Newsletter API', 'newsletter'],
    news: ['News API', 'news'],
    outlet: ['Outlet API', 'outlet'],
    pricing: ['Pricing API', 'pricing'],
    wallpapers: ['Wallpapers API', 'wallpapers'],
} satisfies Record<
    string,
    [string, Exclude<keyof typeof documentedRoutes, 'directories'>]
>;

const generated = new Map<string, ReturnType<typeof generateApiDocument>>();

function isSection(slug: string): slug is keyof typeof sections {
    return Object.hasOwn(sections, slug);
}

export const GET = defineApiRoute()('/:slug', async (context) => {
    const slug = context.req.param('slug');
    if (slug === 'directories') return context.json(await openApiDocs());
    if (!isSection(slug)) return context.notFound();
    const [title, path] = sections[slug];
    let document = generated.get(slug);
    if (!document) {
        document = generateApiDocument(
            title,
            path,
            documentedRoutes[path],
        ).catch((error: unknown) => {
            generated.delete(slug);
            throw error;
        });
        generated.set(slug, document);
    }
    return context.json(await document);
}).handler;
export { apiOptions as OPTIONS } from '../../../../lib/http/apiRoute';
