import { ADVICE_PATH, COMPANION_PLANTING_PATH } from './src/publicPagePaths';

// Chromium 151 reports ERR_ABORTED after the router reads a streamed Flight
// response to EOF. Chrome and Edge 159 complete the same reads normally.
const chromiumMajor = Number(/Chrome\/(\d+)\./u.exec(navigator.userAgent)?.[1]);

if (chromiumMajor < 159) {
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
        const pending = originalFetch(input, init);
        if (
            !(input instanceof URL) ||
            input.origin !== location.origin ||
            (input.pathname !== ADVICE_PATH &&
                input.pathname !== COMPANION_PLANTING_PATH) ||
            !input.searchParams.has('_rsc') ||
            (init?.method ?? 'GET') !== 'GET' ||
            new Headers(init?.headers).get('rsc') !== '1'
        ) {
            return pending;
        }

        return pending.then((response) => {
            if (
                response.ok &&
                !response.redirected &&
                response.headers
                    .get('content-type')
                    ?.startsWith('text/x-component')
            ) {
                // Response.clone() splits the native body before Next takes its
                // reader. Release the unused branch immediately so it cannot
                // buffer the payload. The router still owns the original stream.
                const unused = response.clone().body;
                void unused?.cancel().catch(() => {
                    // The original reader receives any underlying stream error.
                });
            }
            return response;
        });
    };
}
