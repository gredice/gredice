import 'server-only';
import { getVercelOidcToken } from '@vercel/oidc';

export async function statusStorageToken(client: string | undefined) {
    const tenant = process.env.STATUS_AZURE_TENANT_ID?.trim();
    if (!tenant || !client) throw new Error('Missing status identity');
    const response = await fetch(
        `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/token`,
        {
            method: 'POST',
            redirect: 'error',
            signal: AbortSignal.timeout(5000),
            cache: 'no-store',
            body: new URLSearchParams({
                client_id: client,
                scope: 'https://storage.azure.com/.default',
                grant_type: 'client_credentials',
                client_assertion_type:
                    'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
                client_assertion: await getVercelOidcToken(),
            }),
        },
    );
    if (!response.ok) throw new Error('Identity exchange failed');
    const payload: unknown = await response.json();
    if (
        !payload ||
        typeof payload !== 'object' ||
        !('access_token' in payload) ||
        typeof payload.access_token !== 'string' ||
        !payload.access_token
    )
        throw new Error('Missing token');
    return payload.access_token;
}
