export function getServerGrediceApiOrigin() {
    const configuredApiHost = process.env.GREDICE_API_HOST?.trim();
    if (configuredApiHost) {
        return configuredApiHost.replace(/\/+$/, '');
    }

    const isDevelopment =
        process.env.NODE_ENV === 'development' ||
        process.env.VERCEL_ENV === 'development';
    return isDevelopment ? 'http://localhost:3005' : 'https://api.gredice.com';
}
