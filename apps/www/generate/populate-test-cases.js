import { writeFile } from 'node:fs/promises';

const url = new URL('https://api.gredice.com/api/directories/entities/block');
url.searchParams.set('limit', '100');
const entities = [];
for (;;) {
    const response = await fetch(url);
    if (!response.ok)
        throw new Error(`Block directory returned HTTP ${response.status}.`);
    const page = await response.json();
    entities.push(...page.items);
    if (!page.nextCursor) break;
    url.searchParams.set('cursor', page.nextCursor);
}

await writeFile(
    './generate/test-cases.json',
    JSON.stringify(entities, null, 2),
);
