export const accessTokenExpiry = '15m';
export const accessTokenExpiryMs = 15 * 60 * 1000;
export const refreshTokenCookieName = 'gredice_refresh';
export const sessionCookieName = 'gredice_session';
export const accountCookieName = 'gredice_account';
export const impersonationFlagCookieName = 'gredice_impersonating';
export const impersonationRefreshCookieName = 'gredice_impersonation_refresh';
export const refreshTokenExpiryMs = 30 * 24 * 60 * 60 * 1000; // 30 days

/**
 * Cookie domain for cross-subdomain SSO.
 * Set COOKIE_DOMAIN env var to the root domain (e.g. "gredice.com" or "gredice.test")
 * so all apps on subdomains share the same session cookies.
 * When unset, cookies are scoped to the current host (no SSO).
 */
export const cookieDomain = process.env.COOKIE_DOMAIN || undefined;
