import assert from 'node:assert/strict';
import test from 'node:test';
import { deleteCookie, getCookie, setCookie } from './apiCookies';

function cookieContext(cookie?: string) {
    const responseHeaders = new Headers();
    return {
        req: {
            raw: new Request('https://api.gredice.test/api/auth', {
                headers: cookie ? { cookie } : undefined,
            }),
        },
        header(name: string, value: string, options?: { append?: boolean }) {
            if (options?.append) {
                responseHeaders.append(name, value);
            } else {
                responseHeaders.set(name, value);
            }
        },
        responseHeaders,
    };
}

test('reads URL-encoded OAuth cookies and the first matching session cookie', () => {
    const context = cookieContext(
        'not_gredice_session=ignored; gredice_session=first; gredice_session=second; oauth_redirect="https%3A%2F%2Fvrt.gredice.test%2F%3Ffoo%3Dbar"; oauth_timezone=Europe%2FZagreb',
    );

    assert.equal(getCookie(context, 'gredice_session'), 'first');
    assert.equal(
        getCookie(context, 'oauth_redirect'),
        'https://vrt.gredice.test/?foo=bar',
    );
    assert.equal(getCookie(context, 'oauth_timezone'), 'Europe/Zagreb');
    assert.equal(getCookie(context, 'missing'), undefined);
});

test('appends distinct session, refresh, and account cookie headers', () => {
    const context = cookieContext();
    const expiry = new Date('2026-12-03T12:00:00Z');
    setCookie(context, 'gredice_session', 'access', {
        domain: 'gredice.test',
        expires: expiry,
        httpOnly: true,
        secure: true,
        sameSite: 'Lax',
    });
    setCookie(context, 'gredice_refresh', 'refresh', { path: '/' });
    deleteCookie(context, 'gredice_account', { domain: 'gredice.test' });

    assert.deepEqual(context.responseHeaders.getSetCookie(), [
        'gredice_session=access; Domain=gredice.test; Path=/; Expires=Thu, 03 Dec 2026 12:00:00 GMT; HttpOnly; Secure; SameSite=Lax',
        'gredice_refresh=refresh; Path=/',
        'gredice_account=; Max-Age=0; Domain=gredice.test; Path=/',
    ]);
});
