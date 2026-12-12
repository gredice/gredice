import type { SelectCmsPage } from '@gredice/storage';
import { expect, test } from '@playwright/experimental-ct-react';
import { CmsPagesTable } from '../app/admin/cms/pages/CmsPagesTable';
import { AdminBreadcrumbLevelSelector } from '../components/admin/navigation/AdminBreadcrumbLevelSelector';

const coverUrl =
    'https://test.public.blob.vercel-storage.com/cms/pages/1/cover/test.jpg';
const timestamp = new Date('2026-07-17T08:00:00.000Z');

function cmsPage(
    values: Pick<SelectCmsPage, 'id' | 'metaImageUrl' | 'title'> &
        Partial<Pick<SelectCmsPage, 'metaImagePoiX' | 'metaImagePoiY'>>,
): SelectCmsPage {
    return {
        id: values.id,
        slug: `page-${values.id}`,
        title: values.title,
        content: null,
        contentKind: 'changelog',
        category: null,
        tags: [],
        state: 'draft',
        publishedAt: timestamp,
        metaTitle: null,
        metaDescription: null,
        metaImageUrl: values.metaImageUrl,
        metaImagePoiX: values.metaImagePoiX ?? null,
        metaImagePoiY: values.metaImagePoiY ?? null,
        seoImageUrl: null,
        canonicalPath: null,
        noIndex: false,
        createdAt: timestamp,
        updatedAt: timestamp,
        isDeleted: false,
    };
}

test('shows an available cover thumbnail before the page title', async ({
    mount,
}) => {
    const component = await mount(
        <CmsPagesTable
            pages={[
                cmsPage({
                    id: 1,
                    metaImagePoiX: 80,
                    metaImagePoiY: 20,
                    metaImageUrl: coverUrl,
                    title: 'Objava s naslovnicom',
                }),
                cmsPage({
                    id: 2,
                    metaImageUrl: null,
                    title: 'Objava bez naslovnice',
                }),
            ]}
        />,
    );

    const pageWithCover = component.getByRole('link', {
        name: /Objava s naslovnicom/,
    });
    const pageWithoutCover = component.getByRole('link', {
        name: /Objava bez naslovnice/,
    });
    const thumbnail = pageWithCover.locator('img');

    await expect(thumbnail).toHaveAttribute(
        'src',
        /\/_next\/image\?url=.*&w=128&q=75$/,
    );
    await expect(thumbnail).toHaveAttribute(
        'srcset',
        /w=64&q=75 1x, .*w=128&q=75 2x$/,
    );
    await expect(thumbnail).toHaveCSS('object-position', '80% 20%');
    await expect(pageWithoutCover.locator('img')).toHaveCount(0);

    const thumbnailPrecedesTitle = await thumbnail.evaluate((image) => {
        const title = [
            ...(image.closest('a')?.querySelectorAll('span') ?? []),
        ].find((element) => element.textContent === 'Objava s naslovnicom');

        return Boolean(
            title &&
                image.compareDocumentPosition(title) &
                    Node.DOCUMENT_POSITION_FOLLOWING,
        );
    });

    expect(thumbnailPrecedesTitle).toBe(true);
});

test('uses last edit for pending pages and publication for published pages, retaining list filters', async ({
    mount,
}) => {
    const component = await mount(
        <CmsPagesTable
            query={{ q: 'Vrt & sjeme', kind: 'changelog', state: '' }}
            pages={[
                {
                    ...cmsPage({
                        id: 3,
                        title: 'Objavljena stranica',
                        metaImageUrl: null,
                    }),
                    state: 'published',
                    updatedAt: new Date('2026-07-26T00:00:00Z'),
                },
                {
                    ...cmsPage({
                        id: 1,
                        title: 'Uređena skica',
                        metaImageUrl: null,
                    }),
                    publishedAt: null,
                    updatedAt: new Date('2026-07-20T00:00:00Z'),
                },
                {
                    ...cmsPage({
                        id: 2,
                        title: 'Na pregledu',
                        metaImageUrl: null,
                    }),
                    state: 'in-review',
                    publishedAt: null,
                    updatedAt: new Date('2026-07-23T00:00:00Z'),
                },
            ]}
        />,
    );
    const links = component.getByRole('link');
    await expect(links.nth(0)).toContainText('Na pregledu');
    await expect(links.nth(0)).toContainText('Za pregled');
    await expect(links.nth(1)).toContainText('Uređena skica');
    await expect(links.nth(1)).toContainText('/page-1');
    await expect(links.nth(1)).toContainText('Uređeno');
    await expect(links.nth(1)).toHaveAttribute(
        'href',
        '/admin/cms/pages/1/edit?q=Vrt+%26+sjeme&kind=changelog',
    );
    await expect(links.nth(2)).toContainText('Objavljena stranica');
    await expect(links.nth(2)).toContainText('Objavljeno');
});

test('CMS breadcrumb and menu preserve the same filtered return path', async ({
    mount,
    page,
}) => {
    const href = '/admin/cms/pages?q=Vrt+%26+sjeme&state=draft&kind=blog';
    const component = await mount(
        <AdminBreadcrumbLevelSelector currentHref={href} />,
    );
    await expect(
        component.getByRole('link', { name: 'Stranice', exact: true }),
    ).toHaveAttribute('href', href);
    await component
        .getByRole('button', { name: 'Prikaži podizbornik za Stranice' })
        .click();
    await expect(
        page.getByRole('menuitem', { name: 'Stranice', exact: true }),
    ).toHaveAttribute('href', href);
});

test('a filtered CMS list offers a reset when no page matches', async ({
    mount,
}) => {
    const component = await mount(
        <CmsPagesTable
            pages={[]}
            query={{ q: 'Vrt', state: 'draft', kind: 'blog' }}
        />,
    );
    await expect(
        component.getByRole('link', { name: 'Prikaži sve stranice' }),
    ).toHaveAttribute('href', '/admin/cms/pages');
});
