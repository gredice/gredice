// The pinned provider can't import these R2 settings. Its corresponding
// data sources also lack the jurisdiction selector needed for EU buckets.
import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { cloudflareGet } from './inventory.mjs';

const settings = {
    cors: { rules: [{ allowed: { methods: ['GET'], origins: ['*'] } }] },
    lifecycle: {
        rules: [{
            id: 'Default Multipart Abort Rule',
            enabled: true,
            conditions: {},
            abortMultipartUploadsTransition: { condition: { type: 'Age', maxAge: 604800 } },
        }],
    },
    lock: { rules: [] },
    sippy: { enabled: false },
    'domains/managed': { enabled: false },
};

export async function checkBucket(account, get) {
    if (!/^[0-9a-f]{32}$/.test(account)) throw new Error('Invalid Cloudflare inventory.');
    const bucket = '/accounts/' + account + '/r2/buckets/gredice-cdn/';
    const failures = await Promise.all(Object.entries(settings).map(async ([key, expected]) => {
        try {
            const { result } = await get(bucket + key, { 'cf-r2-jurisdiction': 'eu' });
            // Ignore server-generated identifiers, never log settings or Sippy credentials.
            const observed = 'enabled' in expected ? { enabled: result.enabled } : { rules: result.rules };
            return isDeepStrictEqual(observed, expected) ? null : 'R2 drift in ' + key;
        } catch {
            return 'R2 read failed for ' + key;
        }
    }));
    return failures.filter(Boolean);
}

if (import.meta.main) {
    try {
        const { inventory } = JSON.parse(await readFile(process.argv[2], 'utf8'));
        const failures = await checkBucket(inventory.account, cloudflareGet);
        if (failures.length) {
            for (const failure of failures) console.error(failure);
            process.exitCode = 1;
        } else {
            console.log('EU R2 settings match the approved configuration.');
        }
    } catch {
        console.error('R2 check failed. Verify the Cloudflare inventory and credentials.');
        process.exitCode = 1;
    }
}
