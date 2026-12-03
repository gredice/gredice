import { type Env, Hono, type Schema } from 'hono';
import { cors } from 'hono/cors';
import { handle } from 'hono/vercel';
import { openAPIRouteHandler } from 'hono-openapi';
import { sessionCookieName } from '../../../lib/auth/sessionConfig';
import { openApiDocs } from '../../../lib/docs/openApiDocs';
import {
    corsAllowHeaders,
    corsAllowMethods,
    resolveCorsOrigin,
} from '../../../lib/http/corsOrigins';
import accountsRoutes from './accountsRoutes';
import adventReminderRoutes from './adventReminderRoutes';
import aiOperationNotesRoutes from './aiOperationNotesRoutes';
import aiSuncokretRoutes from './aiSuncokretRoutes';
import authRoutes from './authRoutes';
import checkoutRoutes from './checkoutRoutes';
import dataRoutes from './data';
import { verifyWeatherTransport } from './data/weatherRoutes';
import deliveryRoutes from './deliveryRoutes';
import directoriesRoutes from './directoriesRoutes';
import favoritesRoutes from './favoritesRoutes';
import feedbackRoutes from './feedbackRoutes';
import gardensRoutes from './gardensRoutes';
import inventoryRoutes from './inventoryRoutes';
import newsletterRoutes from './newsletterRoutes';
import newsRoutes from './newsRoutes';
import notificationsRoutes from './notificationsRoutes';
import occasionsRoutes from './occasionsRoutes';
import outletRoutes from './outletRoutes';
import pricingRoutes from './pricingRoutes';
import shoppingCartRoutes from './shoppingCartRoutes';
import surveysRoutes from './surveysRoutes';
import usersRoutes from './usersRoutes';
import wallpaperRoutes from './wallpaperRoutes';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

function docs<E extends Env, S extends Schema, P extends string>(
    routes: Hono<E, S, P>,
    title: string,
    path: string,
) {
    return openAPIRouteHandler(routes, {
        documentation: {
            info: {
                title,
                version: '1.0.0',
                description:
                    'Security schemes are defined for authenticated endpoints (cookieAuth and bearerAuth).',
            },
            components: {
                securitySchemes: {
                    bearerAuth: {
                        type: 'http',
                        scheme: 'bearer',
                        bearerFormat: 'JWT',
                        description:
                            'Use access token when calling API directly.',
                    },
                    cookieAuth: {
                        type: 'apiKey',
                        in: 'cookie',
                        name: sessionCookieName,
                        description: 'Session cookie used by web clients.',
                    },
                },
            },
            servers: [
                {
                    url: `https://api.gredice.com/api/${path}`,
                    description: 'Production server',
                },
                {
                    url: `https://api.gredice.test/api/${path}`,
                    description: 'Local development server',
                },
            ],
        },
    });
}

const app = new Hono()
    .basePath('/api')
    .use(
        '*',
        cors({
            origin: resolveCorsOrigin,
            allowHeaders: corsAllowHeaders,
            allowMethods: corsAllowMethods,
            credentials: true,
        }),
    )
    .route('/auth', authRoutes)
    .route('/ai/suncokret', aiSuncokretRoutes)
    .route('/ai/operation-notes', aiOperationNotesRoutes)
    .route('/directories', directoriesRoutes)
    .route('/accounts', accountsRoutes)
    .route('/users', usersRoutes)
    .route('/favorites', favoritesRoutes)
    .route('/gardens', gardensRoutes)
    .route('/feedback', feedbackRoutes)
    .route('/occasions', occasionsRoutes)
    .route('/advent-reminders', adventReminderRoutes)
    .route('/inventory', inventoryRoutes)
    .route('/shopping-cart', shoppingCartRoutes)
    .route('/checkout', checkoutRoutes)
    .route('/delivery', deliveryRoutes)
    .route('/data', dataRoutes)
    .route('/notifications', notificationsRoutes)
    .route('/surveys', surveysRoutes)
    .route('/newsletter', newsletterRoutes)
    .route('/news', newsRoutes)
    .route('/outlet', outletRoutes)
    .route('/pricing', pricingRoutes)
    .route('/wallpapers', wallpaperRoutes)
    .all('/internal/weather/verify', verifyWeatherTransport);

app.get('/docs/auth', docs(authRoutes, 'Auth API', 'auth'))
    .get(
        '/docs/ai-operation-notes',
        docs(
            aiOperationNotesRoutes,
            'Operation notes AI API',
            'ai/operation-notes',
        ),
    )
    .get(
        '/docs/ai-suncokret',
        docs(aiSuncokretRoutes, 'Suncokret AI API', 'ai/suncokret'),
    )
    .get('/docs/accounts', docs(accountsRoutes, 'Accounts API', 'accounts'))
    .get('/docs/users', docs(usersRoutes, 'Users API', 'users'))
    .get('/docs/favorites', docs(favoritesRoutes, 'Favorites API', 'favorites'))
    .get('/docs/gardens', docs(gardensRoutes, 'Gardens API', 'gardens'))
    .get('/docs/directories', async (context) =>
        context.json(await openApiDocs()),
    )
    .get('/docs/data', docs(dataRoutes, 'Data API', 'data'))
    .get('/docs/feedback', docs(feedbackRoutes, 'Feedback API', 'feedback'))
    .get('/docs/occasions', docs(occasionsRoutes, 'Occasions API', 'occasions'))
    .get(
        '/docs/advent-reminders',
        docs(adventReminderRoutes, 'Advent Reminders API', 'advent-reminders'),
    )
    .get(
        '/docs/shopping-cart',
        docs(shoppingCartRoutes, 'Shopping Cart API', 'shopping-cart'),
    )
    .get('/docs/inventory', docs(inventoryRoutes, 'Inventory API', 'inventory'))
    .get('/docs/checkout', docs(checkoutRoutes, 'Checkout API', 'checkout'))
    .get('/docs/delivery', docs(deliveryRoutes, 'Delivery API', 'delivery'))
    .get(
        '/docs/notifications',
        docs(notificationsRoutes, 'Notifications API', 'notifications'),
    )
    .get('/docs/surveys', docs(surveysRoutes, 'Surveys API', 'surveys'))
    .get(
        '/docs/newsletter',
        docs(newsletterRoutes, 'Newsletter API', 'newsletter'),
    )
    .get('/docs/news', docs(newsRoutes, 'News API', 'news'))
    .get('/docs/outlet', docs(outletRoutes, 'Outlet API', 'outlet'))
    .get('/docs/pricing', docs(pricingRoutes, 'Pricing API', 'pricing'))
    .get(
        '/docs/wallpapers',
        docs(wallpaperRoutes, 'Wallpapers API', 'wallpapers'),
    );

export const GET = handle(app);
export const POST = handle(app);
export const PUT = handle(app);
export const DELETE = handle(app);
export const PATCH = handle(app);
export const OPTIONS = handle(app);

export { app };
export type AppType = typeof app;
