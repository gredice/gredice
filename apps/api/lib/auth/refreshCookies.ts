import { deleteCookie, setCookie } from '../http/apiCookies';
import type { ApiContext } from '../http/apiRoute';
import {
    cookieDomain,
    refreshTokenCookieName,
    refreshTokenExpiryMs,
} from './sessionConfig';

export function setRefreshCookie(context: ApiContext, token: string) {
    setCookie(context, refreshTokenCookieName, token, {
        secure: true,
        httpOnly: true,
        sameSite: 'Lax',
        domain: cookieDomain,
        expires: new Date(Date.now() + refreshTokenExpiryMs),
    });
}

export function clearRefreshCookie(context: ApiContext) {
    deleteCookie(context, refreshTokenCookieName, {
        domain: cookieDomain,
    });
}
