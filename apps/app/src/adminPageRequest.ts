const routeHeader = 'x-gredice-admin-page';
const formatHeader = 'x-gredice-admin-format';

// Only page templates compiled from the route tree may reach the logger.
const templates = process.env.ADMIN_PAGE_TEMPLATES?.split(',') ?? [];
const pages = templates.map((route) => ({
    route,
    parts: route.split('/'),
}));

function matchPage(pathname: string) {
    if (pathname !== '/admin' && !pathname.startsWith('/admin/')) return;
    const path = pathname.replace(/\/$/, '').split('/');
    return pages.find(
        ({ parts }) =>
            parts.length === path.length &&
            parts.every(
                (part, i) =>
                    part === path[i] || (part.startsWith('[') && path[i]),
            ),
    )?.route;
}

export function adminPageHeaders(
    pathname: string,
    method: string,
    original: Headers,
) {
    const route =
        method === 'GET' || method === 'HEAD' ? matchPage(pathname) : undefined;
    if (!route && !original.has(routeHeader) && !original.has(formatHeader)) {
        return;
    }

    // Overwrite client values, including on requests outside the admin tree.
    const headers = new Headers(original);
    headers.delete(routeHeader);
    headers.delete(formatHeader);
    if (route) {
        headers.set(routeHeader, route);
        headers.set(formatHeader, original.get('rsc') === '1' ? 'rsc' : 'html');
    }
    return headers;
}

export function readAdminPage(headers: Pick<Headers, 'get'>) {
    const route = headers.get(routeHeader);
    const format = headers.get(formatHeader);
    if (
        !route ||
        !templates.includes(route) ||
        (format !== 'html' && format !== 'rsc')
    )
        return;
    return { route, format };
}
