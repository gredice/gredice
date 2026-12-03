import {
    type ApiRoute,
    apiNotFound,
    apiOptions,
    matchApiRoute,
} from './apiRoute';

export function documentedTestRoutes(routes: Record<string, ApiRoute>) {
    return Object.entries(routes).map(([name, route]) => ({
        method: name.replace(/[A-Z].*$/, ''),
        path: route.path,
        route,
    }));
}

export function apiTestApp(routes: Record<string, ApiRoute>, prefix = '') {
    const definitions = documentedTestRoutes(routes).sort((a, b) => {
        const specificity = (path: string) =>
            path
                .split('/')
                .reduce(
                    (score, segment) =>
                        score * 3 + (segment.startsWith(':') ? 1 : 2),
                    0,
                );
        return specificity(b.path) - specificity(a.path);
    });
    return {
        async request(target: string | Request, init?: RequestInit) {
            const request =
                typeof target === 'string'
                    ? new Request(new URL(target, 'http://localhost'), init)
                    : target;
            if (request.method === 'OPTIONS') return apiOptions(request);
            const pathname = new URL(request.url).pathname;
            const method = request.method.toLowerCase();
            for (const definition of definitions) {
                if (definition.method !== method) continue;
                const route =
                    prefix && definition.path === '/'
                        ? prefix
                        : prefix + definition.path;
                const params = matchApiRoute(route, pathname);
                if (params)
                    return definition.route.handler(request, {
                        params: Promise.resolve(params),
                    });
            }
            return apiNotFound(request);
        },
    };
}
