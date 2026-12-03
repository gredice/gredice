import { defineApiRoute } from '../../../../../lib/http/apiRoute';
import { verifyWeatherTransport } from '../../../_handlers/data/weatherRoutes';

export const maxDuration = 300;

const verify = defineApiRoute()(
    '/api/internal/weather/verify',
    verifyWeatherTransport,
);

export const GET = verify.handler;
export const POST = verify.handler;
export const PUT = verify.handler;
export const PATCH = verify.handler;
export const DELETE = verify.handler;
export { apiOptions as OPTIONS } from '../../../../../lib/http/apiRoute';
