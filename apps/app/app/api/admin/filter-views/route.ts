import {
    createAdminFilterView,
    deleteAdminFilterView,
    getAdminFilterViews,
} from '@gredice/storage';
import { withAuth } from '../../../../lib/auth/auth';

const headers = { 'Cache-Control': 'private, no-store' };

function viewPath(request: Request) {
    const path = new URL(request.url).searchParams.get('path');
    return path && path.length <= 512 && /^\/admin\/[^?#]+$/.test(path)
        ? path
        : null;
}

function isViewValues(input: unknown): input is Record<string, string> {
    return (
        !!input &&
        typeof input === 'object' &&
        !Array.isArray(input) &&
        Object.entries(input).every(
            ([key, value]) =>
                /^[a-zA-Z][\w-]{0,63}$/.test(key) &&
                typeof value === 'string' &&
                value.length <= 4096,
        )
    );
}

export async function GET(request: Request) {
    return withAuth(['admin'], async ({ userId }) => {
        const path = viewPath(request);
        if (!path) return new Response(null, { status: 400, headers });
        return Response.json(await getAdminFilterViews(userId, path), {
            headers,
        });
    });
}

export async function POST(request: Request) {
    return withAuth(['admin'], async ({ userId }) => {
        const path = viewPath(request);
        if (
            request.headers.get('content-type')?.split(';')[0] !==
                'application/json' ||
            request.headers.get('sec-fetch-site') === 'cross-site'
        )
            return new Response(null, { status: 403, headers });
        const body: unknown = await request.json().catch(() => null);
        const invalid = () => new Response(null, { status: 400, headers });
        if (
            !path ||
            !body ||
            typeof body !== 'object' ||
            !('action' in body) ||
            JSON.stringify(body).length > 8192
        )
            return invalid();
        if (
            body.action === 'delete' &&
            'id' in body &&
            typeof body.id === 'string' &&
            /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(body.id)
        ) {
            const deleted = await deleteAdminFilterView(userId, path, body.id);
            return new Response(null, { status: deleted ? 204 : 404, headers });
        }
        if (
            body.action !== 'create' ||
            !('name' in body) ||
            typeof body.name !== 'string' ||
            !body.name.trim() ||
            body.name.length > 64 ||
            !('values' in body) ||
            !isViewValues(body.values)
        )
            return invalid();
        const created = await createAdminFilterView(
            userId,
            path,
            body.name.trim(),
            body.values,
        );
        return created
            ? Response.json(created, { status: 201, headers })
            : new Response(null, { status: 409, headers });
    });
}
