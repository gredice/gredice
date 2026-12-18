import { defineApiRoute } from '../../../lib/http/apiRoute';

// Give the launcher a real route for malformed paths and set the status here.
const badRequest = defineApiRoute()('/', (context) =>
    context.text('Bad Request', 400),
).handler;

export {
    badRequest as DELETE,
    badRequest as GET,
    badRequest as OPTIONS,
    badRequest as PATCH,
    badRequest as POST,
    badRequest as PUT,
};
