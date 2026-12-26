import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { createAccessProof } from 'flags';
import { isAdventEpicPreviewEnabled } from '../app/adventEpicPreview';
import { gardenTestFlagsSecret } from '../playwright/gardenFlagTestSupport';

const gardenFlagKeys = [
    'deliveryChargeAtCheckout',
    'addressDistanceVerification',
    'enableDebugCloseup',
    'enableDebugHud',
    'enableAdventEpicTesting',
    'enableAdventCalendarRedesign',
    'enableAdventCalendarDateSimulation',
    'enableSuncokretDebug',
    'enableGardenAvatar',
    'enableGardenWebGpu',
    'enableGardenStaticCacheEverywhere',
    'enableGardenMeadow',
    'enableGardenSwampDetails',
    'enableGardenSandDetails',
    'enableGardenSoilDetails',
    'enableGardenStoneDetails',
    'enableGardenTreeDetails',
    'enableGardenPlantDetails',
    'enableGardenChunkyPlants',
];

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

test('flag discovery merges all code-defined and managed Vercel metadata', () => {
    const discoverySource = readFileSync(
        new URL('../app/.well-known/vercel/flags/route.ts', import.meta.url),
        'utf8',
    );

    expect(discoverySource).toContain(
        'import { getProviderData as getVercelProviderData } from',
    );
    expect(discoverySource).toContain(
        "import { mergeProviderData } from 'flags';",
    );
    expect(discoverySource).toContain(
        'import { createFlagsDiscoveryEndpoint, getProviderData } from',
    );
    expect(discoverySource).toMatch(
        /mergeProviderData\(\[\s*getProviderData\(flags\),\s*getVercelProviderData\(flags\),?\s*\]\)/u,
    );

    const flagsSource = readFileSync(
        new URL('../app/flags.ts', import.meta.url),
        'utf8',
    );
    const discoveredFlagKeys = Array.from(
        flagsSource.matchAll(/key: '([^']+)'/gu),
        (match) => match[1],
    );

    expect(discoveredFlagKeys).toEqual(gardenFlagKeys);
    for (const managedFlagName of [
        'enableAdventCalendarRedesignFlag',
        'enableAdventCalendarDateSimulationFlag',
        'enableGardenAvatarFlag',
        'enableGardenWebGpuFlag',
        'enableGardenStaticCacheEverywhereFlag',
        'enableGardenMeadowFlag',
        'enableGardenSwampDetailsFlag',
        'enableGardenSandDetailsFlag',
        'enableGardenSoilDetailsFlag',
        'enableGardenStoneDetailsFlag',
        'enableGardenTreeDetailsFlag',
        'enableGardenPlantDetailsFlag',
        'enableGardenChunkyPlantsFlag',
    ]) {
        const managedFlagDeclaration = flagsSource.match(
            new RegExp(
                `export const ${managedFlagName} = flag<boolean>\\(\\{[\\s\\S]*?\\n\\}\\);`,
                'u',
            ),
        )?.[0];
        expect(managedFlagDeclaration).toBeDefined();
        expect(managedFlagDeclaration).toContain('process.env.FLAGS');
        expect(managedFlagDeclaration).toContain('adapter: vercelAdapter');
        const defaultValue = [
            'enableGardenTreeDetailsFlag',
            'enableGardenChunkyPlantsFlag',
        ].includes(managedFlagName);
        expect(managedFlagDeclaration).toContain(
            `decide: () => ${defaultValue}`,
        );
        expect(managedFlagDeclaration).toContain(
            `defaultValue: ${defaultValue}`,
        );
    }
});

test('Advent testing environment opt-in is limited to preview builds', () => {
    expect(isAdventEpicPreviewEnabled('preview', 'true')).toBe(true);
    expect(isAdventEpicPreviewEnabled('preview', undefined)).toBe(false);
    expect(isAdventEpicPreviewEnabled('production', 'true')).toBe(false);
    expect(isAdventEpicPreviewEnabled('development', 'true')).toBe(false);
});

test('the Garden override page requires an administrator session', async ({
    request,
}) => {
    const response = await request.get('/debug/flags');
    expect(response.ok()).toBe(true);
    const html = await response.text();
    expect(html).toContain('Prijavi se s administratorskim računom');
    expect(html).not.toContain('name="enableDebugHud"');
    expect(html).not.toContain('name="enableGardenWebGpu"');
    expect(html).not.toContain('name="enableGardenStaticCacheEverywhere"');
    expect(html).not.toContain('name="enableGardenMeadow"');
    expect(html).not.toContain('name="enableGardenSwampDetails"');
    expect(html).not.toContain('name="enableGardenSandDetails"');
    expect(html).not.toContain('name="enableGardenSoilDetails"');
    expect(html).not.toContain('name="enableGardenStoneDetails"');
    expect(html).not.toContain('name="enableGardenTreeDetails"');
    expect(html).not.toContain('name="enableGardenPlantDetails"');
    expect(html).not.toContain('name="enableGardenChunkyPlants"');
});

test('authenticated discovery endpoint exposes every Garden flag', async ({
    request,
}) => {
    const accessProof = await createAccessProof(
        process.env.FLAGS_SECRET ?? gardenTestFlagsSecret,
        '1h',
    );
    const response = await request.get('/.well-known/vercel/flags', {
        headers: { Authorization: `Bearer ${accessProof}` },
    });

    expect(response.status()).toBe(200);
    expect(response.headers()['x-flags-sdk-version']).toBeTruthy();

    const responseBody: unknown = await response.json();
    expect(isRecord(responseBody)).toBe(true);
    if (!isRecord(responseBody)) {
        throw new Error('Expected discovery response to be an object.');
    }

    const { definitions } = responseBody;
    expect(isRecord(definitions)).toBe(true);
    if (!isRecord(definitions)) {
        throw new Error('Expected discovery definitions to be an object.');
    }

    expect(Object.keys(definitions).toSorted()).toEqual(
        gardenFlagKeys.toSorted(),
    );
});
