import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { canonicalLegacyNewsPathname } from '../src/newsPaths.ts';

const staticDataLoaders = [
    '../lib/blocks/getBlocksData.ts',
    '../lib/getHqLocationsData.ts',
    '../lib/occasions/getOccasionsData.ts',
    '../lib/plants/getFaqData.ts',
    '../lib/plants/getOperationsData.ts',
    '../lib/plants/getPlantHealthIssuesData.ts',
    '../lib/plants/getPlantSortsData.ts',
    '../lib/plants/getPlantsData.ts',
    '../lib/seeds/getSeedBrandsData.ts',
    '../lib/seeds/getSeedsData.ts',
    '../lib/sunflowerPackages.ts',
] as const;

const dailyCatalogueRevalidationPages = [
    '../app/radnje/page.tsx',
    '../app/blokovi/page.tsx',
    '../app/blokovi/biljke/page.tsx',
    '../app/blokovi/biljke/[alias]/page.tsx',
    '../app/blokovi/ljubimci/page.tsx',
    '../app/dostava/page.tsx',
    '../app/sjetva/page.tsx',
    '../app/suncokreti/page.tsx',
    '../app/podignuta-gredica/page.tsx',
    '../app/povrati-i-povrat-novca/page.tsx',
    '../app/vodic-za-prvu-gredicu/page.tsx',
] as const;

const httpDataSourcePattern =
    /\bdirectoriesClient\b|\bclientPublic\b|\bgetServerGrediceApiOrigin\b|\bfetch\s*\(/u;

test('static page data loaders do not call the public API', () => {
    for (const relativePath of staticDataLoaders) {
        const source = readFileSync(
            new URL(relativePath, import.meta.url),
            'utf8',
        );
        assert.doesNotMatch(source, httpDataSourcePattern, relativePath);
    }
});

test('catalogue pages declare a daily revalidation interval', () => {
    for (const relativePath of dailyCatalogueRevalidationPages) {
        const source = readFileSync(
            new URL(relativePath, import.meta.url),
            'utf8',
        );
        assert.match(source, /export const revalidate = 86400;/u, relativePath);
    }

    const nextConfig = readFileSync(
        new URL('../next.config.ts', import.meta.url),
        'utf8',
    );
    assert.match(nextConfig, /expireTime: 97200,/u);
});

test('directory details generate on demand without embedding contributor profiles', () => {
    for (const route of [
        'biljke/[alias]',
        'biljke/[alias]/sorte/[sortAlias]',
        'blokovi/[alias]',
        'radnje/[alias]',
        'bolesti/[alias]',
        'stetnici/[alias]',
    ]) {
        const source = readFileSync(
            new URL(`../app/${route}/page.tsx`, import.meta.url),
            'utf8',
        );
        assert.match(source, /<DirectoryContributors\s/u, route);
        assert.doesNotMatch(
            source,
            /getEntityContributors|force-dynamic/u,
            route,
        );
        assert.match(source, /export const revalidate = 86400;/u, route);
        assert.match(
            source,
            /generateStaticParams\(\) \{\s*return \[\];\s*\}/u,
            route,
        );
    }
});

test('public CMS drafts, rolling prices and contest dates render at request time', () => {
    for (const route of ['[...slug]', 'cjenik', 'legalno/natjecaji']) {
        const source = readFileSync(
            new URL(`../app/${route}/page.tsx`, import.meta.url),
            'utf8',
        );
        assert.match(source, /export const dynamic = 'force-dynamic';/u, route);
    }
});

test('sitemap generation reads source data without HTTP fallbacks', () => {
    const sitemapRoute = readFileSync(
        new URL('../app/sitemap.ts', import.meta.url),
        'utf8',
    );
    const sourceLoader = readFileSync(
        new URL('../lib/sitemap/getSitemapSourcePaths.ts', import.meta.url),
        'utf8',
    );

    assert.match(sitemapRoute, /getSitemapEntries/u);
    assert.doesNotMatch(sitemapRoute, httpDataSourcePattern);
    assert.match(sourceLoader, /getCmsPages/u);
    assert.match(sourceLoader, /getPublicGardenSitemapSources/u);
    assert.match(sourceLoader, /getSeedsData/u);
    assert.match(sourceLoader, /getSeedBrandsData/u);
    assert.doesNotMatch(sourceLoader, httpDataSourcePattern);
});

test('the sitemap is a Next.js route, not a generated file', () => {
    const packageJson = JSON.parse(
        readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    );
    const dependencies = {
        ...packageJson.dependencies,
        ...packageJson.devDependencies,
    };

    assert.equal('next-sitemap' in dependencies, false);
    assert.equal('postbuild' in packageJson.scripts, false);
    assert.equal(
        existsSync(new URL('../next-sitemap.config.ts', import.meta.url)),
        false,
    );
    assert.ok(existsSync(new URL('../app/sitemap.ts', import.meta.url)));
    assert.ok(existsSync(new URL('../app/robots.ts', import.meta.url)));

    // The previously submitted sitemap URL must not start returning 404.
    const nextConfig = readFileSync(
        new URL('../next.config.ts', import.meta.url),
        'utf8',
    );
    assert.match(nextConfig, /source: '\/sitemap-0\.xml'/u);
    assert.match(nextConfig, /destination: '\/sitemap\.xml'/u);
});

test('source-model scripts load the env files the app build reads', () => {
    const packageJson = JSON.parse(
        readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    );

    // These scripts reach the database outside Next.js. CI gets its credentials
    // from `vercel env pull`, which writes `.env.local`: `next build` loads that
    // file itself, a bare node process does not.
    for (const scriptName of ['test:prepare:routes', 'sitemap:inventory']) {
        const script = packageJson.scripts[scriptName];
        assert.ok(script, scriptName);
        assert.match(script, /--env-file-if-exists=\.env\.local/u, scriptName);
        assert.match(script, /--conditions=react-server/u, scriptName);
    }
});

test('private utility routes declare no-index metadata', () => {
    const routePaths = [
        '../app/development/page.tsx',
        '../app/prijava/facebook-prijava/povratak/page.tsx',
        '../app/prijava/google-prijava/povratak/page.tsx',
    ];

    for (const routePath of routePaths) {
        const source = readFileSync(
            new URL(routePath, import.meta.url),
            'utf8',
        );
        assert.match(source, /index: false/u, routePath);
        assert.match(source, /follow: false/u, routePath);
    }
});

test('well-known llms discovery path redirects to the canonical file', () => {
    const nextConfig = readFileSync(
        new URL('../next.config.ts', import.meta.url),
        'utf8',
    );

    assert.match(nextConfig, /source: '\/\.well-known\/llms\.txt'/u);
    assert.match(nextConfig, /destination: '\/llms\.txt'/u);
    assert.match(nextConfig, /permanent: true/u);
});

test('legacy changelog paths redirect below the canonical news base path', () => {
    assert.equal(
        canonicalLegacyNewsPathname('/sto-je-novo'),
        '/novosti/sto-je-novo',
    );
    assert.equal(
        canonicalLegacyNewsPathname('/sto-je-novo/objava'),
        '/novosti/sto-je-novo/objava',
    );
    assert.equal(canonicalLegacyNewsPathname('/sto-je-novosti'), null);
    assert.equal(
        canonicalLegacyNewsPathname('/novosti/sto-je-novo/objava'),
        null,
    );
});

test('public Outlet cards enter the selected offer in the 3D garden', () => {
    const outletDataSource = readFileSync(
        new URL('../app/outlet/outletData.ts', import.meta.url),
        'utf8',
    );
    const outletCardSource = readFileSync(
        new URL('../app/outlet/OutletOfferCard.tsx', import.meta.url),
        'utf8',
    );

    assert.match(
        outletDataSource,
        /https:\/\/vrt\.gredice\.com\/outlet\?ponuda=/u,
    );
    assert.match(outletCardSource, /Razgledaj u 3D vrtu/u);
});
