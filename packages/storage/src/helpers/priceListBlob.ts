import 'server-only';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { azureStorageToken } from './azureStorageToken';

const container =
    'https://grediceprices.blob.core.windows.net/published-price-lists';
const maxBytes = 8 * 1024 * 1024;
export const publicationId = z.int32().positive();
const metadata = z.object({
    id: publicationId,
    version: z.int32().positive(),
    createdAt: z.date(),
});
type Snapshot = z.infer<typeof metadata> & { csv: string };

export function priceBlobEnabled() {
    return (
        process.env.VERCEL_ENV === 'production' &&
        !!process.env.PRICE_LIST_AZURE_CLIENT_ID &&
        !!process.env.PRICE_LIST_AZURE_TENANT_ID
    );
}

function digest({ id, version, createdAt, csv }: Snapshot) {
    return createHash('sha256')
        .update(`${id}:${version}:${createdAt.toISOString()}:`)
        .update(csv)
        .digest('hex');
}

async function request(id: number, snapshot?: Snapshot) {
    if (!priceBlobEnabled()) throw new Error('Price list storage disabled');
    publicationId.parse(id);
    const signal = AbortSignal.timeout(snapshot ? 5000 : 2500);
    const headers = new Headers({
        authorization: `Bearer ${await azureStorageToken(
            process.env.PRICE_LIST_AZURE_CLIENT_ID,
            process.env.PRICE_LIST_AZURE_TENANT_ID,
            signal,
        )}`,
        'x-ms-version': '2023-11-03',
        'x-ms-date': new Date().toUTCString(),
    });
    if (snapshot) {
        headers.set('if-none-match', '*');
        headers.set('content-type', 'text/csv; charset=utf-8');
        headers.set('x-ms-blob-type', 'BlockBlob');
        headers.set('x-ms-meta-publication', String(id));
        headers.set('x-ms-meta-version', String(snapshot.version));
        headers.set('x-ms-meta-created', snapshot.createdAt.toISOString());
        headers.set('x-ms-meta-sha256', digest(snapshot));
    }
    return fetch(`${container}/${id}.csv`, {
        method: snapshot ? 'PUT' : 'GET',
        headers,
        body: snapshot?.csv,
        cache: 'no-store',
        redirect: 'error',
        signal,
    });
}

export async function readPriceBlob(id: number) {
    const response = await request(id);
    if (response.status === 404) {
        await response.body?.cancel();
        return null;
    }
    const headers = response.headers;
    const length = Number(headers.get('content-length'));
    if (
        response.status !== 200 ||
        headers.get('x-ms-meta-publication') !== String(id) ||
        !Number.isSafeInteger(length) ||
        length < 1 ||
        length > maxBytes ||
        headers.has('content-encoding')
    ) {
        await response.body?.cancel();
        throw new Error('Invalid price list blob');
    }
    const created = headers.get('x-ms-meta-created') ?? '';
    const fields = metadata.parse({
        id,
        version: Number(headers.get('x-ms-meta-version')),
        createdAt: new Date(created),
    });
    // Response.text() would strip the leading UTF-8 BOM.
    const bytes = Buffer.from(await response.arrayBuffer());
    const snapshot = { ...fields, csv: bytes.toString('utf8') };
    if (
        bytes.length !== length ||
        !Buffer.from(snapshot.csv).equals(bytes) ||
        fields.createdAt.toISOString() !== created ||
        digest(snapshot) !== headers.get('x-ms-meta-sha256')
    )
        throw new Error('Price list verification failed');
    return snapshot;
}

export async function storePriceBlob(snapshot: Snapshot) {
    metadata.parse(snapshot);
    if (!snapshot.csv || Buffer.byteLength(snapshot.csv) > maxBytes)
        throw new Error('Invalid price list size');
    const response = await request(snapshot.id, snapshot);
    await response.body?.cancel();
    // A create-only grant can deny a repeat PUT. Only a matching readback
    // counts as success, including after a concurrent create.
    const saved = await readPriceBlob(snapshot.id);
    if (!saved || digest(saved) !== digest(snapshot))
        throw new Error('Price list blob conflict');
    return response.status === 201;
}
