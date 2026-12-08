import { PUBLIC_SITE_ORIGIN } from '../lib/seo/publicMetadata';

export function getPublicHtmlOrigin(requestOrigin: string) {
    const deploymentHost = process.env.VERCEL_URL;
    const port = process.env.PORT;
    if (!deploymentHost && port) {
        return `http://127.0.0.1:${port}`;
    }
    if (
        deploymentHost &&
        process.env.VERCEL_ENV !== 'production' &&
        requestOrigin !== PUBLIC_SITE_ORIGIN
    ) {
        return `https://${deploymentHost}`;
    }
    return PUBLIC_SITE_ORIGIN;
}
