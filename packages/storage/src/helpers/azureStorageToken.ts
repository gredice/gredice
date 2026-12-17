import 'server-only';
import { getVercelOidcTokenSync } from '@vercel/oidc';
import { z } from 'zod';

let cached:
    | { client: string; tenant: string; token: string; expires: number }
    | undefined;

export async function azureStorageToken(
    clientId: string | undefined,
    tenantId: string | undefined,
    signal: AbortSignal,
) {
    const client = z.uuid().parse(clientId);
    const tenant = z.uuid().parse(tenantId);
    if (
        cached?.client === client &&
        cached.tenant === tenant &&
        cached.expires > Date.now()
    )
        return cached.token;
    const response = await fetch(
        `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
        {
            method: 'POST',
            redirect: 'error',
            signal,
            cache: 'no-store',
            body: new URLSearchParams({
                client_id: client,
                scope: 'https://storage.azure.com/.default',
                grant_type: 'client_credentials',
                client_assertion_type:
                    'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
                client_assertion: getVercelOidcTokenSync(),
            }),
        },
    );
    if (!response.ok) throw new Error('Azure Storage identity exchange failed');
    const { access_token: token, expires_in } = z
        .object({
            access_token: z.string().min(1),
            expires_in: z.number().positive(),
        })
        .parse(await response.json());
    cached = {
        client,
        tenant,
        token,
        expires: Date.now() + (expires_in - 60) * 1000,
    };
    return token;
}
