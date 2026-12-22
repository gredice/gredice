import { globSync } from 'node:fs';
import { dirname, sep } from 'node:path';
import { expect, test } from '@playwright/test';

const admin = new URL('../app/admin/', import.meta.url);
const layouts = globSync('**/layout.tsx', { cwd: admin }).map(dirname);
const pages = globSync('**/page.tsx', { cwd: admin }).sort();

function pagePath(file: string) {
    const segments = file.split(sep).slice(0, -1);
    return ['/admin', ...segments]
        .join('/')
        .replace('[entityType]', 'plant')
        .replace('[provider]', 'instagram')
        .replace(
            '/knowledge/[id]',
            '/knowledge/00000000-0000-4000-8000-000000000001',
        )
        .replace(/\[\w+\]/g, '1');
}

const privateMarkers = [
    'data-gredice-admin-shell',
    'pendingCmsPagesReviewCount',
    'categorizedTypes',
    'HistoryRevisionListClient',
    'EntityDetailsSaveProvider',
    'AttributeDefinitionsListClient',
    'FormDataTypeSelect',
    'FormInput',
    'Nema aktivnosti.',
    'Otvori zapis #',
    'Odaberite zapis ili kreirajte novi.',
    'KnowledgeShell',
    'SurveyWorkspaceShell',
    'sensorSignalcoId',
    'SensorServiceForm',
    'CreateSensorModal',
    'SensorMiniChart',
    'Nema senzora',
];

for (const file of pages) {
    const path = pagePath(file);
    const parentLayouts = layouts.filter(
        (dir) => dir === '.' || file.startsWith(dir + sep),
    );

    for (const format of ['HTML', 'RSC']) {
        test(`signed-out ${format} rejects the page and its layouts at ${path}`, async ({
            request,
        }) => {
            const response = await request.get(path, {
                headers:
                    format === 'RSC' ? { RSC: '1' } : { Accept: 'text/html' },
                // Next.js can redirect RSC requests to add its cache key.
                maxRedirects: format === 'RSC' ? 1 : 0,
            });
            if (format === 'HTML') {
                expect(response.status()).toBe(401);
                expect(response.headers()['content-type']).toContain(
                    'text/html',
                );
            } else {
                expect(response.headers()['content-type']).toContain(
                    'text/x-component',
                );
            }

            // A single 401 can come from the layout alone. Inspect the complete
            // stream, including Flight data embedded after the HTML login form.
            const payload = await response.text();
            const denied = payload.match(/NEXT_HTTP_ERROR_FALLBACK;401/g) ?? [];
            expect(denied).toHaveLength(parentLayouts.length + 1);
            for (const marker of privateMarkers) {
                // Keep raw response data out of assertion failures.
                expect(payload.includes(marker), marker).toBe(false);
            }
        });
    }
}
