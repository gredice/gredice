import 'server-only';
import { createHash } from 'node:crypto';
import {
    GetObjectCommand,
    PutObjectCommand,
    S3Client,
} from '@aws-sdk/client-s3';
import { get, put } from '@vercel/blob';
import type { KnowledgeAttachment } from '../knowledge';
import { KnowledgeError, requireKnowledge } from './knowledgeValidation';

function privateBlobToken() {
    const token = process.env.KNOWLEDGE_BLOB_READ_WRITE_TOKEN?.trim();
    if (!token) return;
    // The import CLI runs outside Vercel with explicitly supplied credentials.
    requireKnowledge(
        (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === 'production') &&
            token !== process.env.BLOB_READ_WRITE_TOKEN?.trim(),
        'Privatna pohrana datoteka nije ispravno postavljena.',
    );
    return token;
}

function s3Store() {
    const {
        KNOWLEDGE_S3_BUCKET: bucket,
        KNOWLEDGE_S3_ENDPOINT: endpoint,
        KNOWLEDGE_S3_ACCESS_KEY_ID: accessKeyId,
        KNOWLEDGE_S3_SECRET_ACCESS_KEY: secretAccessKey,
    } = process.env;
    if (
        !bucket ||
        !endpoint ||
        !accessKeyId ||
        !secretAccessKey ||
        bucket === process.env.CDN_R2_BUCKET_NAME
    )
        throw new KnowledgeError('Privatna pohrana datoteka nije postavljena.');
    return {
        bucket,
        client: new S3Client({
            region: process.env.KNOWLEDGE_S3_REGION || 'auto',
            endpoint,
            forcePathStyle: true,
            credentials: { accessKeyId, secretAccessKey },
        }),
    };
}
export function knowledgeHash(bytes: Buffer) {
    return createHash('sha256').update(bytes).digest('hex');
}
function objectKey(file: KnowledgeAttachment) {
    return `knowledge/${file.sectionId}/${file.hash}`;
}

async function withS3<T>(
    key: string,
    run: (
        client: S3Client,
        params: { Bucket: string; Key: string },
    ) => Promise<T>,
) {
    const { bucket, client } = s3Store();
    try {
        return await run(client, { Bucket: bucket, Key: key });
    } finally {
        client.destroy();
    }
}
export async function writeKnowledgeObject(
    file: KnowledgeAttachment,
    bytes: Buffer,
) {
    requireKnowledge(
        file.size === bytes.length && file.hash === knowledgeHash(bytes),
        'Neispravna datoteka.',
    );
    const key = objectKey(file);
    const token = privateBlobToken();
    if (token) {
        // Only identical bytes in the same section can reuse this key on retry.
        await put(key, bytes, {
            token,
            access: 'private',
            contentType: 'application/octet-stream',
            addRandomSuffix: false,
            allowOverwrite: true,
        });
        return;
    }
    await withS3(key, (client, params) =>
        client.send(
            new PutObjectCommand({
                ...params,
                Body: bytes,
                ContentType: 'application/octet-stream',
            }),
        ),
    );
}
async function readObject(key: string) {
    const token = privateBlobToken();
    if (token) {
        const result = await get(key, {
            token,
            access: 'private',
            useCache: false,
        });
        requireKnowledge(result?.statusCode === 200, 'Datoteka nije dostupna.');
        return Buffer.from(await new Response(result.stream).arrayBuffer());
    }
    return withS3(key, async (client, params) => {
        const result = await client.send(new GetObjectCommand(params));
        requireKnowledge(result.Body, 'Datoteka nije dostupna.');
        return Buffer.from(await result.Body.transformToByteArray());
    });
}

export async function readKnowledgeObject(file: KnowledgeAttachment) {
    const bytes = await readObject(objectKey(file));
    requireKnowledge(
        bytes.length === file.size && knowledgeHash(bytes) === file.hash,
        'Provjera sadržaja nije uspjela.',
    );
    return bytes;
}
