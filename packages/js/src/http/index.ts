// Match the pathname as received, without decoding literal escapes like %255C.
export function hasPathBackslash(pathname: string) {
    return /%5[cC]|\\/.test(pathname);
}

export function badRequest() {
    return new Response('Bad Request', {
        status: 400,
        headers: { 'Cache-Control': 'no-store' },
    });
}
