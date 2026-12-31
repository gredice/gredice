import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    cmsPageCacheKeysForSlug,
    cmsPages,
    createCmsPage,
    getCmsPage,
    getCmsPageBySlug,
    getCmsPageRevisions,
    getCmsPageSlugValidationError,
    getCmsPages,
    getPublishedAdviceGuides,
    getPublishedCmsNewsPages,
    normalizeCmsPageSlug,
    restoreCmsPageRevision,
    softDeleteCmsPage,
    storage,
    updateCmsPage,
    updateCmsPageState,
} from '@gredice/storage';
import { eq, sql } from 'drizzle-orm';
import { createTestDb } from './testDb';

test('CMS pages normalize slugs and support CRUD lifecycle', async () => {
    createTestDb();
    const suffix = randomUUID();
    const rawSlug = ` /Vodiči/${suffix}/Česta pitanja/ `;
    const originalContent = JSON.stringify([
        { component: 'Feature1', header: 'Original section' },
    ]);
    const updatedContent = JSON.stringify([
        { component: 'Heading1', header: 'Updated section' },
    ]);

    const pageId = await createCmsPage({
        slug: rawSlug,
        title: 'Original title',
        content: originalContent,
        metaTitle: 'Original meta title',
        metaDescription: 'Original meta description',
    });

    const expectedSlug = `vodici/${suffix}/cesta-pitanja`;
    const created = await getCmsPage(pageId);
    assert.equal(created?.slug, expectedSlug);
    assert.equal(created?.title, 'Original title');
    assert.equal(created?.state, 'draft');
    assert.equal(created?.publishedAt, null);

    await updateCmsPage({
        id: pageId,
        slug: `Vodiči/${suffix}/Objavljena stranica`,
        title: 'Updated title',
        content: updatedContent,
        state: 'published',
        metaImageUrl: 'https://www.gredice.com/assets/page.png',
    });

    const updatedSlug = `vodici/${suffix}/objavljena-stranica`;
    const updated = await getCmsPageBySlug(updatedSlug);
    assert.equal(updated?.id, pageId);
    assert.equal(updated?.title, 'Updated title');
    assert.equal(updated?.content, updatedContent);
    assert.equal(updated?.state, 'published');
    assert.ok(updated?.publishedAt instanceof Date);

    await updateCmsPageState(pageId, 'draft');
    const unpublished = await getCmsPage(pageId);
    assert.equal(unpublished?.state, 'draft');

    await softDeleteCmsPage(pageId);
    assert.equal(await getCmsPage(pageId), undefined);

    const activePages = await getCmsPages();
    assert.equal(
        activePages.some((page) => page.id === pageId),
        false,
    );
});

test('CMS page slugs must be unique across active pages', async () => {
    createTestDb();
    const suffix = randomUUID();
    const slug = `cms-page-${suffix}`;

    const pageId = await createCmsPage({
        slug,
        title: 'First page',
    });
    const secondPageId = await createCmsPage({
        slug: `other-cms-page-${suffix}`,
        title: 'Second page',
    });

    await assert.rejects(
        () =>
            createCmsPage({
                slug: `/${slug}/`,
                title: 'Duplicate page',
            }),
        /already exists/,
    );
    await assert.rejects(
        () =>
            updateCmsPage({
                id: secondPageId,
                slug,
            }),
        /already exists/,
    );

    await softDeleteCmsPage(pageId);

    const replacementPageId = await createCmsPage({
        slug,
        title: 'Replacement page',
    });
    assert.notEqual(replacementPageId, pageId);
});

test('CMS pages must be unpublished before deletion', async () => {
    createTestDb();
    const content = JSON.stringify([
        { component: 'Feature1', header: 'Published section' },
    ]);
    const pageId = await createCmsPage({
        slug: `delete-published-${randomUUID()}`,
        title: 'Delete published page',
        content,
        state: 'published',
        metaTitle: 'Delete published page',
        metaDescription: 'Published pages cannot be deleted directly.',
    });

    await assert.rejects(
        () => softDeleteCmsPage(pageId),
        /unpublished before deletion/,
    );
    assert.equal((await getCmsPage(pageId))?.state, 'published');

    await updateCmsPageState(pageId, 'draft');
    await softDeleteCmsPage(pageId);
    assert.equal(await getCmsPage(pageId), undefined);
});

test('CMS page slugs reject reserved static route conflicts', async () => {
    createTestDb();
    for (const slug of [
        'about',
        'contact',
        'privacy',
        'postignuca',
        'postignuca/sadnja',
        'savjeti',
        'savjeti/primjer',
    ]) {
        assert.match(
            getCmsPageSlugValidationError(slug) ?? '',
            /reserved route/,
        );
    }
    assert.match(
        getCmsPageSlugValidationError('kalendar-sjetve') ?? '',
        /reserved route/,
    );
    assert.match(
        getCmsPageSlugValidationError('kalendar-sjetve/rujan') ?? '',
        /reserved route/,
    );

    for (const slug of ['iskustvo-i-razine', 'iskustvo-i-razine/primjer']) {
        assert.match(
            getCmsPageSlugValidationError(slug) ?? '',
            /reserved route/,
        );
    }

    assert.equal(normalizeCmsPageSlug('/Česta pitanja/'), 'cesta-pitanja');
    assert.equal(
        normalizeCmsPageSlug('test123---dsadase21321!@#$%^&*(fdsfdsdq'),
        'test123-dsadase21321-fdsfdsdq',
    );
    await assert.rejects(
        () =>
            createCmsPage({
                slug: '/biljke/sezonski-vodic',
                title: 'Conflicting page',
            }),
        /reserved route/,
    );
    await assert.rejects(
        () =>
            createCmsPage({
                slug: '/novosti',
                title: 'Conflicting news index',
            }),
        /reserved route/,
    );
    await assert.rejects(
        () =>
            createCmsPage({
                slug: '/outlet',
                title: 'Conflicting outlet index',
            }),
        /reserved route/,
    );
});

test('CMS news page slugs follow blog and changelog namespaces', async () => {
    createTestDb();
    const suffix = randomUUID();

    assert.equal(
        getCmsPageSlugValidationError('/novosti/vrtni-dnevnik', {
            contentKind: 'blog',
        }),
        null,
    );
    assert.equal(
        getCmsPageSlugValidationError('/novosti/sto-je-novo/nova-gredica', {
            contentKind: 'changelog',
        }),
        null,
    );
    assert.match(
        getCmsPageSlugValidationError('/novosti/sto-je-novo', {
            contentKind: 'blog',
        }) ?? '',
        /changelog route/,
    );
    assert.match(
        getCmsPageSlugValidationError('/novosti/vrt', {
            contentKind: 'changelog',
        }) ?? '',
        /Changelog page slug/,
    );

    const blogId = await createCmsPage({
        slug: `/novosti/${suffix}`,
        title: 'Blog objava',
        contentKind: 'blog',
        category: '  Vrt   dnevnik ',
        tags: ['Vrt', 'Biljke', 'vrt', ' '],
    });

    const blog = await getCmsPage(blogId);
    assert.equal(blog?.contentKind, 'blog');
    assert.equal(blog?.category, 'Vrt dnevnik');
    assert.deepEqual(blog?.tags, ['Vrt', 'Biljke']);
});

test('CMS blog pages require category before publishing', async () => {
    createTestDb();
    const content = JSON.stringify([
        { component: 'MarkdownBlock', markdown: '## Objave' },
    ]);
    const pageId = await createCmsPage({
        slug: `/novosti/${randomUUID()}`,
        title: 'Blog without category',
        contentKind: 'blog',
        content,
        metaTitle: 'Blog without category',
        metaDescription: 'Missing category should block publishing.',
    });

    await assert.rejects(
        () => updateCmsPageState(pageId, 'published'),
        /Blog category is required/,
    );

    await updateCmsPage({
        id: pageId,
        category: 'Vrt',
        state: 'published',
    });

    const page = await getCmsPage(pageId);
    assert.equal(page?.state, 'published');
});

test('CMS pages support in-review state before publishing', async () => {
    createTestDb();
    const content = JSON.stringify([
        { component: 'MarkdownBlock', markdown: '## Ready for review' },
    ]);

    await assert.rejects(
        () =>
            createCmsPage({
                slug: `review-not-ready-${randomUUID()}`,
                title: 'Review without metadata',
                content,
                state: 'in-review',
            }),
        /Page is not ready for publishing/,
    );

    const pageId = await createCmsPage({
        slug: `review-ready-${randomUUID()}`,
        title: 'Review ready page',
        content,
        state: 'in-review',
        metaTitle: 'Review ready page',
        metaDescription: 'Ready for publishing, but not published yet.',
    });

    const reviewPage = await getCmsPage(pageId);
    assert.equal(reviewPage?.state, 'in-review');
    assert.equal(reviewPage?.publishedAt, null);

    const reviewPages = await getCmsPages({ state: 'in-review' });
    assert.equal(
        reviewPages.some((page) => page.id === pageId),
        true,
    );

    await updateCmsPageState(pageId, 'published');
    const publishedPage = await getCmsPage(pageId);
    assert.equal(publishedPage?.state, 'published');
    assert.ok(publishedPage?.publishedAt instanceof Date);
});

test('CMS page publish readiness uses metadata from the same update', async () => {
    createTestDb();
    const content = JSON.stringify([
        { component: 'Feature1', header: 'Ready section' },
    ]);
    const pageId = await createCmsPage({
        slug: `publish-with-meta-${randomUUID()}`,
        title: 'Publish with meta',
        content,
    });

    await updateCmsPage({
        id: pageId,
        state: 'published',
        metaTitle: 'Publishable meta title',
        metaDescription: 'Publishable meta description',
    });

    const page = await getCmsPage(pageId);
    assert.equal(page?.state, 'published');
    assert.equal(page?.metaTitle, 'Publishable meta title');
    assert.equal(page?.metaDescription, 'Publishable meta description');
    assert.ok(page?.publishedAt instanceof Date);
});

test('CMS pages use requested published dates for publish ordering', async () => {
    createTestDb();
    const content = JSON.stringify([
        { component: 'MarkdownBlock', markdown: '## Changelog' },
    ]);
    const olderPublishedAt = new Date('2026-05-03T08:00:00.000Z');
    const newerPublishedAt = new Date('2026-05-05T08:00:00.000Z');
    const draftPublishedAt = new Date('2026-05-04T08:00:00.000Z');

    const olderPageId = await createCmsPage({
        slug: `/novosti/sto-je-novo/older-${randomUUID()}`,
        title: 'Older changelog',
        contentKind: 'changelog',
        content,
        state: 'published',
        publishedAt: olderPublishedAt,
        metaTitle: 'Older changelog',
        metaDescription: 'Older changelog entry.',
    });
    const newerPageId = await createCmsPage({
        slug: `/novosti/sto-je-novo/newer-${randomUUID()}`,
        title: 'Newer changelog',
        contentKind: 'changelog',
        content,
        state: 'published',
        publishedAt: newerPublishedAt.toISOString(),
        metaTitle: 'Newer changelog',
        metaDescription: 'Newer changelog entry.',
    });
    const draftPageId = await createCmsPage({
        slug: `/novosti/sto-je-novo/draft-${randomUUID()}`,
        title: 'Draft changelog',
        contentKind: 'changelog',
        content,
        publishedAt: draftPublishedAt,
        metaTitle: 'Draft changelog',
        metaDescription: 'Draft changelog entry.',
    });

    const draft = await getCmsPage(draftPageId);
    assert.equal(draft?.state, 'draft');
    assert.equal(
        draft?.publishedAt?.toISOString(),
        draftPublishedAt.toISOString(),
    );

    await updateCmsPageState(draftPageId, 'published');
    const publishedDraft = await getCmsPage(draftPageId);
    assert.equal(
        publishedDraft?.publishedAt?.toISOString(),
        draftPublishedAt.toISOString(),
    );

    const entries = await getPublishedCmsNewsPages({
        contentKind: 'changelog',
    });
    assert.deepEqual(
        entries.map((page) => page.id),
        [newerPageId, draftPageId, olderPageId],
    );
});

test('CMS pages reject invalid published dates', async () => {
    createTestDb();

    await assert.rejects(
        () =>
            createCmsPage({
                slug: `invalid-published-date-${randomUUID()}`,
                title: 'Invalid published date',
                publishedAt: 'not-a-date',
            }),
        /Published date must be a valid date/,
    );
});

test('CMS pages refuse a published date without a time zone', async () => {
    createTestDb();
    const pageId = await createCmsPage({
        slug: `published-date-zone-${randomUUID()}`,
        title: 'Published date zone',
        publishedAt: '2026-03-01T08:00:00+01:00',
    });
    assert.equal(
        (await getCmsPage(pageId))?.publishedAt?.toISOString(),
        '2026-03-01T07:00:00.000Z',
    );

    for (const publishedAt of ['2026-03-01T08:00', '2026-03-01']) {
        await assert.rejects(
            () => updateCmsPage({ id: pageId, publishedAt }),
            /Published date must be a valid date with a time zone/,
        );
    }
    assert.equal(
        (await getCmsPage(pageId))?.publishedAt?.toISOString(),
        '2026-03-01T07:00:00.000Z',
    );
});

test('CMS page content stores valid SectionData JSON payload', async () => {
    createTestDb();
    const sectionData = [
        {
            component: 'Feature1',
            header: 'Naslov',
            description: 'Opis',
        },
        {
            component: 'Faq1',
            items: [{ question: 'Pitanje', answer: 'Odgovor' }],
        },
    ];

    const pageId = await createCmsPage({
        slug: `section-data-${randomUUID()}`,
        title: 'Section data page',
        content: JSON.stringify(sectionData),
    });

    const page = await getCmsPage(pageId);
    assert.equal(page?.content, JSON.stringify(sectionData));
});

test('CMS page content stores page render layout document', async () => {
    createTestDb();
    const content = {
        renderMode: 'container',
        renderMaxWidth: 'xl',
        sections: [
            {
                component: 'Feature1',
                header: 'Contained section',
                renderMode: 'container',
                renderMaxWidth: 'md',
            },
            {
                component: 'MediaBlock',
                renderMode: 'fullWidth',
                renderMaxWidth: 'xs',
                header: 'Full width section',
            },
            {
                component: 'TextBlock',
                renderMode: 'component',
                renderMaxWidth: 'xl',
                header: 'Legacy section',
                description: 'Legacy render mode is normalized away.',
            },
        ],
    };

    const pageId = await createCmsPage({
        slug: `section-layout-${randomUUID()}`,
        title: 'Section layout page',
        content: JSON.stringify(content),
    });

    const page = await getCmsPage(pageId);
    assert.deepEqual(page?.content ? JSON.parse(page.content) : null, {
        sections: [
            {
                component: 'Feature1',
                header: 'Contained section',
                renderMode: 'container',
                renderMaxWidth: 'md',
            },
            {
                component: 'MediaBlock',
                renderMode: 'fullWidth',
                header: 'Full width section',
            },
            {
                component: 'TextBlock',
                header: 'Legacy section',
                description: 'Legacy render mode is normalized away.',
            },
        ],
        renderMaxWidth: 'xl',
    });
});

test('CMS page content rejects invalid SectionData JSON payload', async () => {
    createTestDb();
    const slug = `invalid-section-data-${randomUUID()}`;

    await assert.rejects(
        () =>
            createCmsPage({
                slug,
                title: 'Invalid section data page',
                content: '{"component":"Feature1"}',
            }),
        /JSON array of SectionData blocks/,
    );

    await assert.rejects(
        () =>
            createCmsPage({
                slug: `${slug}-component`,
                title: 'Invalid component page',
                content: JSON.stringify([{ component: 'Unknown1' }]),
            }),
        /unsupported component/,
    );
});

test('CMS page update allows legacy plaintext content when unchanged', async () => {
    createTestDb();
    const slug = `legacy-plaintext-${randomUUID()}`;
    const legacyContent = 'Legacy plain text content';

    const [created] = await storage()
        .insert(cmsPages)
        .values({
            slug,
            title: 'Legacy page',
            content: legacyContent,
            state: 'draft',
        })
        .returning({ id: cmsPages.id });

    assert.ok(created);
    await updateCmsPage({
        id: created.id,
        title: 'Legacy page updated',
        content: legacyContent,
    });

    const updated = await getCmsPage(created.id);
    assert.equal(updated?.title, 'Legacy page updated');
    assert.equal(updated?.content, legacyContent);
});

test('CMS page revisions are recorded and can be restored', async () => {
    createTestDb();
    const slug = `history-${randomUUID()}`;
    const firstContent = JSON.stringify([
        { component: 'Feature1', header: 'V1' },
    ]);
    const secondContent = JSON.stringify([
        { component: 'Heading1', header: 'V2' },
    ]);

    const pageId = await createCmsPage({
        slug,
        title: 'V1 title',
        content: firstContent,
        canonicalPath: '/history-v1',
        metaImagePoiX: 25,
        metaImagePoiY: 75,
        noIndex: true,
    });
    await updateCmsPage({
        id: pageId,
        title: 'V2 title',
        content: secondContent,
        canonicalPath: '/history-v2',
        metaImagePoiX: 80,
        metaImagePoiY: 20,
        noIndex: false,
    });

    const revisions = await getCmsPageRevisions(pageId);
    assert.equal(revisions.length >= 2, true);
    const latest = revisions[0];
    assert.equal(latest?.action, 'cms_page.updated');

    if (!latest) {
        throw new Error('Latest revision missing.');
    }
    await restoreCmsPageRevision(pageId, latest.id);
    const restored = await getCmsPage(pageId);
    assert.equal(restored?.title, 'V1 title');
    assert.equal(restored?.content, firstContent);
    assert.equal(restored?.canonicalPath, '/history-v1');
    assert.equal(restored?.metaImagePoiX, 25);
    assert.equal(restored?.metaImagePoiY, 75);
    assert.equal(restored?.noIndex, true);
});

test('CMS page update from a stale version changes nothing', async () => {
    createTestDb();
    const pageId = await createCmsPage({
        slug: `stale-version-${randomUUID()}`,
        title: 'Loaded title',
        content: JSON.stringify([{ component: 'Feature1', header: 'Text' }]),
        metaTitle: 'Loaded title',
        metaDescription: 'A page two people have open.',
    });
    const loaded = await getCmsPage(pageId);
    assert.ok(loaded);

    const newer = await updateCmsPage({
        id: pageId,
        title: 'Title of a colleague',
        expectedUpdatedAt: loaded.updatedAt,
    });
    assert.equal(newer?.title, 'Title of a colleague');
    assert.ok(newer.updatedAt > loaded.updatedAt);
    const revisions = await getCmsPageRevisions(pageId);

    assert.equal(
        await updateCmsPage({
            id: pageId,
            title: 'Title of the older tab',
            state: 'in-review',
            expectedUpdatedAt: loaded.updatedAt,
        }),
        null,
    );

    assert.deepEqual(await getCmsPage(pageId), newer);
    assert.deepEqual(await getCmsPageRevisions(pageId), revisions);
});

test('CMS page saves follow each other with the version of the last one', async () => {
    createTestDb();
    const pageId = await createCmsPage({
        slug: `version-chain-${randomUUID()}`,
        title: 'First',
    });
    let version = (await getCmsPage(pageId))?.updatedAt;

    for (const title of ['Second', 'Third']) {
        const saved = await updateCmsPage({
            id: pageId,
            title,
            expectedUpdatedAt: version,
        });
        assert.equal(saved?.title, title);
        version = saved.updatedAt;
    }

    assert.equal((await getCmsPageRevisions(pageId)).length, 3);
});

test('CMS page status change makes older versions stale', async () => {
    createTestDb();
    const pageId = await createCmsPage({
        slug: `status-version-${randomUUID()}`,
        title: 'Published page',
        content: JSON.stringify([{ component: 'Feature1', header: 'Text' }]),
        state: 'published',
        metaTitle: 'Published page',
        metaDescription: 'A published page taken back to draft.',
    });
    const loaded = await getCmsPage(pageId);
    assert.ok(loaded);

    await updateCmsPageState(pageId, 'draft');

    assert.equal(
        await updateCmsPage({
            id: pageId,
            title: 'Late automatic save',
            expectedUpdatedAt: loaded.updatedAt,
        }),
        null,
    );
    const page = await getCmsPage(pageId);
    assert.equal(page?.state, 'draft');
    assert.equal(page?.title, 'Published page');
});

test('CMS page update without a change keeps the version and the history', async () => {
    createTestDb();
    const values = {
        slug: `novosti/no-change-${randomUUID()}`,
        title: 'Loaded title',
        content: JSON.stringify([{ component: 'Feature1', header: 'Text' }]),
        contentKind: 'blog' as const,
        category: 'Savjeti',
        tags: ['vrt', 'ljeto'],
        metaTitle: 'Loaded title',
        metaDescription: 'A page two people have open.',
        metaImageUrl: 'https://www.gredice.com/cover.png',
        metaImagePoiX: 20,
        metaImagePoiY: 80,
        seoImageUrl: 'https://www.gredice.com/seo.png',
        canonicalPath: '/novosti/loaded-title',
        noIndex: true,
        publishedAt: '2026-03-01T07:00:00.000Z',
    };
    const pageId = await createCmsPage(values);
    const loaded = await getCmsPage(pageId);
    assert.ok(loaded);
    const revisions = await getCmsPageRevisions(pageId);

    for (const expectedUpdatedAt of [loaded.updatedAt, undefined]) {
        assert.deepEqual(
            await updateCmsPage({ ...values, id: pageId, expectedUpdatedAt }),
            loaded,
        );
    }
    assert.deepEqual(await getCmsPage(pageId), loaded);
    assert.deepEqual(await getCmsPageRevisions(pageId), revisions);

    const colleague = await updateCmsPage({
        id: pageId,
        title: 'Title of a colleague',
        expectedUpdatedAt: loaded.updatedAt,
    });
    assert.equal(colleague?.title, 'Title of a colleague');
});

test('CMS page save sent again with its old version finds itself stored', async () => {
    createTestDb();
    const pageId = await createCmsPage({
        slug: `lost-answer-${randomUUID()}`,
        title: 'Loaded title',
        content: JSON.stringify([{ component: 'Feature1', header: 'Text' }]),
        metaTitle: 'Loaded title',
        metaDescription: 'A page whose editor lost an answer.',
    });
    const loaded = await getCmsPage(pageId);
    assert.ok(loaded);
    const automatic = {
        id: pageId,
        title: 'Typed title',
        publishedAt: null,
        expectedUpdatedAt: loaded.updatedAt,
        expectedState: 'draft' as const,
    };
    const stored = await updateCmsPage(automatic);
    assert.ok(stored);
    assert.ok(stored.updatedAt > loaded.updatedAt);

    assert.deepEqual(await updateCmsPage(automatic), stored);
    for (const other of [
        { expectedState: undefined },
        { expectedState: 'published' as const },
        { title: 'Never stored' },
    ]) {
        assert.equal(await updateCmsPage({ ...automatic, ...other }), null);
    }

    const publish = {
        ...automatic,
        state: 'published' as const,
        expectedUpdatedAt: stored.updatedAt,
    };
    const published = await updateCmsPage(publish);
    assert.equal(published?.state, 'published');
    assert.ok(published.publishedAt);
    assert.deepEqual(await updateCmsPage(publish), published);
    // The text is the same, but this editor does not know the page is public.
    assert.equal(await updateCmsPage(automatic), null);

    assert.deepEqual(await getCmsPage(pageId), published);
    assert.equal((await getCmsPageRevisions(pageId)).length, 3);
});

test('CMS page stays as it was when its revision cannot be stored', async () => {
    createTestDb();
    const pageId = await createCmsPage({
        slug: `failed-revision-${randomUUID()}`,
        title: 'Loaded title',
    });
    const loaded = await getCmsPage(pageId);
    const revisions = await getCmsPageRevisions(pageId);

    await assert.rejects(
        // PostgreSQL refuses this character, and only the revision has it.
        updateCmsPage({ id: pageId, title: 'New title' }, { name: '\u0000' }),
    );

    assert.deepEqual(await getCmsPage(pageId), loaded);
    assert.deepEqual(await getCmsPageRevisions(pageId), revisions);
});

test('published CMS page keeps its date when the date is emptied', async () => {
    createTestDb();
    const publishedAt = new Date('2026-03-01T07:00:00.000Z');
    const pageId = await createCmsPage({
        slug: `emptied-date-${randomUUID()}`,
        title: 'Published page',
        content: JSON.stringify([{ component: 'Feature1', header: 'Text' }]),
        state: 'published',
        publishedAt,
        metaTitle: 'Published page',
        metaDescription: 'A published page with a date.',
    });

    for (const input of [
        { title: 'Saved automatically' },
        { title: 'Saved by the button', state: 'published' as const },
    ]) {
        const saved = await updateCmsPage({
            ...input,
            id: pageId,
            publishedAt: null,
        });
        assert.equal(saved?.title, input.title);
        assert.equal(saved?.state, 'published');
        assert.deepEqual(saved?.publishedAt, publishedAt);
    }

    await storage()
        .update(cmsPages)
        .set({ publishedAt: null })
        .where(eq(cmsPages.id, pageId));
    const dated = await updateCmsPage({ id: pageId, publishedAt: null });
    assert.ok(dated?.publishedAt);
    assert.ok(Date.now() - dated.publishedAt.getTime() < 60_000);
});

test('publishing a CMS page takes the emptied date for the present', async () => {
    createTestDb();
    const publishedAt = new Date('2026-03-01T07:00:00.000Z');
    const publish = async (input: { publishedAt?: null }) => {
        const pageId = await createCmsPage({
            slug: `published-date-${randomUUID()}`,
            title: 'Dated draft',
            content: JSON.stringify([
                { component: 'Feature1', header: 'Text' },
            ]),
            publishedAt,
            metaTitle: 'Dated draft',
            metaDescription: 'A draft with a date.',
        });
        return updateCmsPage({ ...input, id: pageId, state: 'published' });
    };

    const emptied = await publish({ publishedAt: null });
    assert.ok(emptied?.publishedAt);
    assert.ok(Date.now() - emptied.publishedAt.getTime() < 60_000);
    // The button in the list of pages says nothing about the date.
    assert.deepEqual((await publish({}))?.publishedAt, publishedAt);
});

test('CMS page that is not public can lose its date', async () => {
    createTestDb();
    for (const state of ['draft', 'in-review'] as const) {
        const pageId = await createCmsPage({
            slug: `lost-date-${randomUUID()}`,
            title: 'Dated page',
            content: JSON.stringify([
                { component: 'Feature1', header: 'Text' },
            ]),
            state,
            publishedAt: new Date('2026-03-01T07:00:00.000Z'),
            metaTitle: 'Dated page',
            metaDescription: 'A page that is not public yet.',
        });
        const saved = await updateCmsPage({ id: pageId, publishedAt: null });
        assert.equal(saved?.state, state);
        assert.equal(saved?.publishedAt, null);
    }
});

test('CMS page version ignores the microseconds of the database', async () => {
    createTestDb();
    const pageId = await createCmsPage({
        slug: `microseconds-${randomUUID()}`,
        title: 'Loaded title',
    });
    await storage()
        .update(cmsPages)
        .set({ updatedAt: sql`timestamp '2026-03-01 08:00:00.123456'` })
        .where(eq(cmsPages.id, pageId));
    const loaded = await getCmsPage(pageId);
    assert.equal(loaded?.updatedAt.toISOString(), '2026-03-01T08:00:00.123Z');

    for (const milliseconds of ['122', '124']) {
        assert.equal(
            await updateCmsPage({
                id: pageId,
                title: 'Another millisecond',
                expectedUpdatedAt: new Date(
                    `2026-03-01T08:00:00.${milliseconds}Z`,
                ),
            }),
            null,
        );
    }
    const saved = await updateCmsPage({
        id: pageId,
        title: 'Saved title',
        expectedUpdatedAt: loaded.updatedAt,
    });
    assert.equal(saved?.title, 'Saved title');
});

test('CMS page cache keys include normalized page and list variants', () => {
    const keys = cmsPageCacheKeysForSlug(' /Vodiči/Cesta pitanja/ ');

    assert.deepEqual(keys, [
        'cms:page:slug:vodici/cesta-pitanja:v1',
        'cms:pages:list:all:v1',
        'cms:pages:list:draft:v1',
        'cms:pages:list:in-review:v1',
        'cms:pages:list:published:v1',
    ]);
});

test('CMS page metadata is preserved when updating only content', async () => {
    createTestDb();
    const pageId = await createCmsPage({
        slug: `meta-preserve-${randomUUID()}`,
        title: 'Metadata preserve page',
        content: JSON.stringify([{ component: 'Feature1', header: 'Initial' }]),
        metaTitle: 'Meta title',
        metaDescription: 'Meta description',
        metaImageUrl: 'https://www.gredice.com/meta.png',
        metaImagePoiX: 70,
        metaImagePoiY: 30,
        seoImageUrl: 'https://www.gredice.com/seo.png',
    });

    await updateCmsPage({
        id: pageId,
        content: JSON.stringify([{ component: 'Heading1', header: 'Updated' }]),
    });

    const page = await getCmsPage(pageId);
    assert.equal(page?.metaTitle, 'Meta title');
    assert.equal(page?.metaDescription, 'Meta description');
    assert.equal(page?.metaImageUrl, 'https://www.gredice.com/meta.png');
    assert.equal(page?.metaImagePoiX, 70);
    assert.equal(page?.metaImagePoiY, 30);
    assert.equal(page?.seoImageUrl, 'https://www.gredice.com/seo.png');
});

test('CMS page cover image POI coordinates must be percentages', async () => {
    createTestDb();

    await assert.rejects(
        createCmsPage({
            slug: `invalid-cover-poi-${randomUUID()}`,
            title: 'Invalid cover POI',
            metaImagePoiX: 101,
            metaImagePoiY: 50,
        }),
        /Cover image POI X must be an integer from 0 to 100/,
    );
});

test('published CMS news pages list only published blog and changelog entries', async () => {
    createTestDb();
    const testTag = `news-test-${randomUUID()}`;
    const content = JSON.stringify([
        { component: 'MarkdownBlock', markdown: '## Novost' },
    ]);
    const blogId = await createCmsPage({
        slug: `/novosti/blog-${randomUUID()}`,
        title: 'Published blog',
        contentKind: 'blog',
        category: 'Vrt',
        tags: ['Vrt', 'Biljke', testTag],
        content,
        state: 'published',
        metaTitle: 'Published blog',
        metaDescription: 'A published blog post for filtering.',
    });
    const changelogId = await createCmsPage({
        slug: `/novosti/sto-je-novo/changelog-${randomUUID()}`,
        title: 'Published changelog',
        contentKind: 'changelog',
        tags: ['Vrt', testTag],
        content,
        state: 'published',
        metaTitle: 'Published changelog',
        metaDescription: 'A published changelog entry for filtering.',
    });
    const unrelatedBlogId = await createCmsPage({
        slug: `/novosti/unrelated-${randomUUID()}`,
        title: 'Unrelated published blog',
        contentKind: 'blog',
        category: 'Vrt',
        tags: ['Unrelated'],
        content,
        state: 'published',
        metaTitle: 'Unrelated published blog',
        metaDescription: 'A newer blog post without the requested tag.',
    });
    await createCmsPage({
        slug: `/novosti/draft-${randomUUID()}`,
        title: 'Draft blog',
        contentKind: 'blog',
        category: 'Vrt',
        tags: ['Vrt'],
        content,
        metaTitle: 'Draft blog',
        metaDescription: 'Draft content must not be listed.',
    });
    await createCmsPage({
        slug: `/novosti/review-${randomUUID()}`,
        title: 'In-review blog',
        contentKind: 'blog',
        category: 'Vrt',
        tags: ['Vrt', testTag],
        content,
        state: 'in-review',
        metaTitle: 'In-review blog',
        metaDescription: 'Review content must not be listed.',
    });
    await createCmsPage({
        slug: `generic-${randomUUID()}`,
        title: 'Generic published page',
        content,
        state: 'published',
        metaTitle: 'Generic page',
        metaDescription: 'Generic pages are not news entries.',
    });

    const afterDate = new Date('2026-01-02T00:00:00.000Z');
    await storage()
        .update(cmsPages)
        .set({ publishedAt: new Date('2026-01-01T00:00:00.000Z') })
        .where(eq(cmsPages.id, blogId));
    await storage()
        .update(cmsPages)
        .set({ publishedAt: new Date('2026-01-03T00:00:00.000Z') })
        .where(eq(cmsPages.id, changelogId));
    await storage()
        .update(cmsPages)
        .set({ publishedAt: new Date('2026-01-04T00:00:00.000Z') })
        .where(eq(cmsPages.id, unrelatedBlogId));

    const allNews = await getPublishedCmsNewsPages({ tag: testTag });
    assert.deepEqual(
        allNews.map((page) => page.id),
        [changelogId, blogId],
    );

    const blogEntries = await getPublishedCmsNewsPages({
        contentKind: 'blog',
        category: 'vrt',
        tag: 'biljke',
    });
    assert.deepEqual(
        blogEntries.map((page) => page.id),
        [blogId],
    );

    const recentEntries = await getPublishedCmsNewsPages({
        publishedAfter: afterDate,
        tag: testTag,
    });
    assert.deepEqual(
        recentEntries.map((page) => page.id),
        [changelogId],
    );

    const limitedTaggedEntries = await getPublishedCmsNewsPages({
        tag: testTag,
        limit: 1,
    });
    assert.deepEqual(
        limitedTaggedEntries.map((page) => page.id),
        [changelogId],
    );
});

test('advice links include only live canonical guides and never article bodies', async () => {
    createTestDb();
    const prefix = `novosti/guide-${randomUUID()}`;
    const rows = [
        'live',
        'draft',
        'review',
        'later',
        'undated',
        'private',
        'alias',
        'deleted',
        'unrelated',
        'nested/path',
    ].map((name) => ({
        slug: `${prefix}-${name}`,
        title: name,
        contentKind: 'blog',
        category: name === 'unrelated' ? 'Proizvod' : 'Savjeti za vrt',
        tags: ['Rujan'],
        state:
            name === 'draft'
                ? 'draft'
                : name === 'review'
                  ? 'in-review'
                  : 'published',
        publishedAt:
            name === 'undated'
                ? null
                : new Date(Date.now() + (name === 'later' ? 86400000 : -60000)),
        noIndex: name === 'private',
        canonicalPath: name === 'alias' ? '/drugi' : null,
        isDeleted: name === 'deleted',
    }));
    await storage().insert(cmsPages).values(rows);
    const guides = await getPublishedAdviceGuides();
    assert.deepEqual(
        guides.filter((guide) => guide.slug.startsWith(prefix)),
        [{ slug: `${prefix}-live`, title: 'live', month: 9, topic: 'season' }],
    );
});

test('durable News cache sources have no list cap and immediately exclude unpublished/deleted content', async () => {
    createTestDb();
    const { getPublishedCmsNewsSourcePages, getPublishedCmsNewsPageBySlug } =
        await import('@gredice/storage');
    const slug = `novosti/cache-source-${randomUUID()}`;
    const pageId = await createCmsPage({
        slug,
        title: 'News cache source',
        contentKind: 'blog',
        category: 'Vodiči',
        state: 'published',
        content: JSON.stringify([
            { component: 'Heading1', header: 'Published' },
        ]),
        metaTitle: 'News cache source',
        metaDescription: 'Public description',
    });
    assert.equal((await getPublishedCmsNewsPageBySlug(slug))?.id, pageId);
    assert.ok(
        (await getPublishedCmsNewsSourcePages()).some(
            (page) => page.id === pageId,
        ),
    );
    await updateCmsPageState(pageId, 'draft');
    assert.equal(await getPublishedCmsNewsPageBySlug(slug), undefined);
    assert.ok(
        !(await getPublishedCmsNewsSourcePages()).some(
            (page) => page.id === pageId,
        ),
    );
    await softDeleteCmsPage(pageId);
    assert.equal(await getPublishedCmsNewsPageBySlug(slug), undefined);
    const rows = Array.from(
        { length: 101 },
        (_, i) =>
            ({
                slug: `novosti/bulk-source-${randomUUID()}-${i}`,
                title: `Bulk ${i}`,
                contentKind: 'blog',
                state: 'published',
                publishedAt: new Date(),
            }) satisfies typeof cmsPages.$inferInsert,
    );
    const inserted = await storage()
        .insert(cmsPages)
        .values(rows)
        .returning({ id: cmsPages.id });
    const sources = await getPublishedCmsNewsSourcePages();
    assert.equal(
        sources.filter((page) => inserted.some(({ id }) => id === page.id))
            .length,
        101,
    );
});
