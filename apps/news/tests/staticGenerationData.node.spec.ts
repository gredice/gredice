import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const httpDataSourcePattern =
    /\bclientPublic\b|\bgetServerGrediceApiOrigin\b|\bfetch\s*\(/u;

test('news pages read CMS data from storage without API fallbacks', () => {
    const source = readFileSync(
        new URL('../lib/news.ts', import.meta.url),
        'utf8',
    );

    assert.match(source, /getPublishedCmsNewsSourcePages/u);
    assert.match(source, /unstable_cache/u);
    assert.match(source, /revalidate: 3600/u);
    assert.match(source, /news-published-article-v2[\s\S]*revalidate: 86_400/u);
    assert.match(source, /newsArticleKind\(cmsSlug\) !== contentKind/u);
    assert.doesNotMatch(source, httpDataSourcePattern);
    assert.doesNotMatch(source, /return \[\];/u);
});

test('the default news archive composes blog posts and weekly changes', () => {
    const source = readFileSync(
        new URL('../components/NewsArchive.tsx', import.meta.url),
        'utf8',
    );

    assert.match(source, /getBlogPosts\(\)/u);
    assert.match(source, /getChangelogEntries\(\)/u);
    assert.match(
        source,
        /buildChangelogWeeks\(changelogEntries, \{ includeCurrentWeek: false/u,
    );
    assert.match(source, /buildNewsTimeline\(visiblePosts, changelogWeeks\)/u);
    assert.match(source, /const eagerChangelogWeekKey = changelogWeeks\[0\]/u);
    assert.match(source, /eager=\{/u);
});

test('blog and changelog detail routes generate published slugs statically', () => {
    const routes = [
        '../app/[slug]/page.tsx',
        '../app/sto-je-novo/[slug]/page.tsx',
    ];

    for (const relativePath of routes) {
        const source = readFileSync(
            new URL(relativePath, import.meta.url),
            'utf8',
        );
        assert.match(source, /generateStaticParams/u, relativePath);
        assert.match(source, /export const revalidate = 86_400/u, relativePath);
        assert.doesNotMatch(source, /force-dynamic/u, relativePath);
    }
});

test('the changelog archive and weekly summaries use daily ISR', () => {
    const archiveSource = readFileSync(
        new URL('../app/sto-je-novo/page.tsx', import.meta.url),
        'utf8',
    );
    assert.match(archiveSource, /export const revalidate = 86_400;/u);
    assert.doesNotMatch(archiveSource, /force-dynamic|searchParams/u);

    const weeklyPageSource = readFileSync(
        new URL('../app/sto-je-novo/tjedan/[week]/page.tsx', import.meta.url),
        'utf8',
    );
    assert.match(weeklyPageSource, /generateStaticParams/u);
    assert.match(weeklyPageSource, /export const revalidate = 86_400;/u);
    assert.doesNotMatch(weeklyPageSource, /force-dynamic/u);

    const weeklyImageSource = readFileSync(
        new URL(
            '../app/sto-je-novo/tjedan/[week]/opengraph-image.tsx',
            import.meta.url,
        ),
        'utf8',
    );
    assert.match(weeklyImageSource, /export const revalidate = 86_400;/u);
    assert.doesNotMatch(weeklyImageSource, /force-dynamic/u);
});

test('the changelog archive eagerly loads only its first weekly cover', () => {
    const cardSource = readFileSync(
        new URL('../components/NewsCardCover.tsx', import.meta.url),
        'utf8',
    );
    assert.match(cardSource, /eager: boolean/u);
    assert.match(cardSource, /loading=\{eager \? 'eager' : 'lazy'\}/u);

    const timelineSource = readFileSync(
        new URL('../components/WeeklyChangelogTimeline.tsx', import.meta.url),
        'utf8',
    );
    assert.match(timelineSource, /eager=\{month === latest && index === 0\}/u);
});

test('article Open Graph images are eligible for static generation', () => {
    const routes = [
        '../app/[slug]/opengraph-image.tsx',
        '../app/sto-je-novo/[slug]/opengraph-image.tsx',
    ];

    for (const relativePath of routes) {
        const source = readFileSync(
            new URL(relativePath, import.meta.url),
            'utf8',
        );
        assert.match(source, /export const revalidate = 86_400/u, relativePath);
        assert.match(source, /generateStaticParams/u, relativePath);
        assert.doesNotMatch(source, /force-dynamic/u, relativePath);
    }
});

test('the News build receives its direct storage connection', () => {
    const turboConfig = readFileSync(
        new URL('../turbo.json', import.meta.url),
        'utf8',
    );

    assert.match(turboConfig, /"POSTGRES_URL"/u);
    assert.match(turboConfig, /"NEWS_AZURE_TENANT_ID"/u);
    assert.match(turboConfig, /"NEWS_AZURE_CLIENT_ID"/u);
    assert.match(turboConfig, /"passThroughEnv": \["VERCEL_OIDC_TOKEN"\]/u);
    for (const store of ['GREDICE', 'PLANTS']) {
        for (const field of ['URL', 'TOKEN']) {
            assert.ok(
                turboConfig.includes(`"${store}_SILO_KV_REST_API_${field}"`),
            );
        }
    }
});
