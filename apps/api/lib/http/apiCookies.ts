type CookieContext = {
    req: { raw: Request };
    header(name: string, value: string, options?: { append?: boolean }): void;
};

type CookieOptions = {
    domain?: string;
    expires?: Date;
    httpOnly?: boolean;
    maxAge?: number;
    path?: string;
    sameSite?: 'Strict' | 'Lax' | 'None';
    secure?: boolean;
};

export function getCookie(context: CookieContext, name: string) {
    const header = context.req.raw.headers.get('Cookie');
    if (!header) return;

    for (const pair of header.split(';')) {
        const separator = pair.indexOf('=');
        if (separator < 0 || pair.slice(0, separator).trim() !== name) continue;

        const value = pair.slice(separator + 1).trim();
        const unquoted =
            value.startsWith('"') && value.endsWith('"')
                ? value.slice(1, -1)
                : value;
        if (!/^[\x20-\x21\x23-\x3A\x3C-\x5B\x5D-\x7E]*$/.test(unquoted))
            continue;

        try {
            return decodeURIComponent(unquoted);
        } catch {
            return unquoted;
        }
    }
}

export function setCookie(
    context: CookieContext,
    name: string,
    value: string,
    {
        domain,
        expires,
        httpOnly,
        maxAge,
        path = '/',
        sameSite,
        secure,
    }: CookieOptions = {},
) {
    if (!/^[\w!#$%&'*.^`|~+-]+$/.test(name))
        throw new Error('Invalid cookie name');
    if ([domain, path].some((value) => value && /[;\r\n]/.test(value)))
        throw new Error('Invalid cookie scope');

    const parts = [`${name}=${encodeURIComponent(value)}`];
    if (maxAge !== undefined && maxAge >= 0)
        parts.push(`Max-Age=${Math.trunc(maxAge)}`);
    if (domain) parts.push(`Domain=${domain}`);
    if (path) parts.push(`Path=${path}`);
    if (expires) parts.push(`Expires=${expires.toUTCString()}`);
    if (httpOnly) parts.push('HttpOnly');
    if (secure) parts.push('Secure');
    if (sameSite) parts.push(`SameSite=${sameSite}`);
    context.header('Set-Cookie', parts.join('; '), { append: true });
}

export function deleteCookie(
    context: CookieContext,
    name: string,
    options?: CookieOptions,
) {
    setCookie(context, name, '', { ...options, maxAge: 0 });
}
