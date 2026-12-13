import { expect, test } from '@playwright/experimental-ct-react';
import { KnowledgeInbox } from './KnowledgeInbox';
import { KnowledgeLayout, type LayoutProps } from './KnowledgeLayout';
import type { Summary } from './knowledgeModel';

const section = {
    id: 'a',
    name: 'Upute',
    canEdit: true,
    canManage: false,
    restricted: true,
};
const guide: Summary = {
    id: 'guide',
    sectionId: section.id,
    title: 'Vodič kroz parcelu',
    kind: 'page',
    version: 7,
    updatedAt: new Date(),
    parentId: null,
    trashedAt: null,
    tags: [],
    position: 0,
};
const child: Summary = {
    ...guide,
    id: 'child',
    title: 'Vodič kroz sjetvu',
    parentId: guide.id,
};
const data: Summary = {
    ...guide,
    id: 'db',
    kind: 'archive',
    isDatabase: true,
    title: 'Baza sjemena',
};
const props: LayoutProps = {
    base: '/knowledge',
    rows: [guide, child, data],
    selected: child.id,
    preferenceScope: 'private-a',
    section,
    sections: [section],
    related: '',
    view: 'document',
    searchAction: async () => [],
    children: 'Sadržaj dokumenta',
};

test('favorites and layout preferences persist only as scoped IDs and hide unavailable pages', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1320, height: 850 });
    const layout = await mount(<KnowledgeLayout {...props} />);
    const sidebar = page.getByRole('complementary', {
        name: 'Navigacija baze znanja',
    });
    await expect(sidebar).toBeVisible();
    const handle = page.getByRole('button', { name: 'Širina bočne trake' });
    await handle.press('ArrowRight');
    await expect(sidebar).toHaveCSS('width', '280px');
    await page.getByTitle('Dodaj u omiljene', { exact: true }).click();
    await expect(sidebar.getByText('Omiljene · 1')).toBeVisible();
    const json = await page.evaluate(() =>
        localStorage.getItem('gredice:knowledge:private-a'),
    );
    expect(json).toContain('"child"');
    expect(json).not.toContain('Vodič');
    await page.getByTitle('Sakrij bočnu traku').click();
    await expect(sidebar).toHaveCount(0);
    await layout.update(
        <KnowledgeLayout {...props} preferenceScope="private-b" />,
    );
    await expect(sidebar).toHaveCSS('width', '264px');
    await expect(sidebar.getByText('Omiljene · 1')).toHaveCount(0);
    await layout.update(<KnowledgeLayout {...props} selected={guide.id} />);
    await page.getByTitle('Prikaži bočnu traku').click();
    await expect(sidebar).toHaveCSS('width', '280px');
    await expect(sidebar.getByText('Omiljene · 1')).toBeVisible();
    await expect(sidebar.getByText('Nedavno otvoreno · 1')).toBeVisible();
    await layout.update(
        <KnowledgeLayout {...props} selected={guide.id} rows={[guide]} />,
    );
    await expect(sidebar.getByText('Omiljene · 1')).toHaveCount(0);
    await expect(sidebar.getByText(child.title)).toHaveCount(0);
});

test('quick search supports accent-insensitive matching, keyboard traversal and a private search across spaces', async ({
    mount,
    page,
}) => {
    const requests: string[] = [];
    await mount(
        <KnowledgeLayout
            {...props}
            searchAction={async (query) => {
                requests.push(query);
                return [
                    {
                        id: 'foreign',
                        section: 'Drugo',
                        kind: 'page',
                        tags: [],
                        title: 'Rezultat',
                    },
                ];
            }}
        />,
    );
    const location = page.url();
    await page
        .getByRole('button', { name: 'Pretraži sve prostore' })
        .press('Control+k');
    const search = page.getByRole('dialog', { name: 'Pretraži sve prostore' });
    const input = search.getByRole('searchbox');
    await expect(input).toBeVisible();
    await input.fill('vodic');
    await input.press('ArrowDown');
    await expect(search.getByRole('link', { name: guide.title })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(search.getByRole('link', { name: child.title })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(input).toBeFocused();
    expect(requests).toEqual([]);
    await input.press('Enter');
    await expect(
        search.getByRole('link', { name: /Rezultat/ }),
    ).toHaveAttribute('href', '/knowledge/foreign');
    expect(requests).toEqual(['vodic']);
    expect(page.url()).toBe(location);
    await page.keyboard.press('Escape');
    await expect(search).toHaveCount(0);
});

test('phone drawer provides navigation and direct creation in the current space or under a page', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const creates: string[] = [];
    const result = { ok: true as const, item: { id: 'saved' } };
    await mount(
        <KnowledgeLayout
            {...props}
            moveAction={async () => ({ ok: true })}
            commands={{
                rename: async () => result,
                duplicate: async () => result,
                trash: async () => result,
            }}
            onCreateRoot={() => creates.push('root')}
            onCreateChild={(row) => creates.push(row.id)}
        />,
    );
    const trigger = page.getByTitle('Otvori navigaciju');
    const drawer = page.getByRole('dialog', { name: 'Navigacija baze znanja' });
    await expect(trigger).toBeVisible();
    await trigger.click();
    await drawer.getByTitle('Dodaj u glavni sadržaj').click();
    await expect(drawer).toHaveCount(0);
    await trigger.click();
    await drawer.getByTitle('Dodaj podstranicu · Vodič kroz parcelu').click();
    await expect(drawer).toHaveCount(0);
    await expect.poll(() => creates).toEqual(['root', guide.id]);
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
});

test('search offers recent pages first, disambiguates identical titles and ranks exact hits', async ({
    mount,
    page,
}) => {
    const twin = { ...child, id: 'twin', parentId: data.id };
    const layout = await mount(
        <KnowledgeLayout {...props} rows={[guide, child, twin, data]} />,
    );
    await page.getByTitle('Dodaj u omiljene', { exact: true }).click();
    await layout.update(
        <KnowledgeLayout
            {...props}
            selected={guide.id}
            rows={[guide, child, twin, data]}
        />,
    );
    await page.getByRole('button', { name: 'Pretraži sve prostore' }).click();
    const modal = page.getByRole('dialog');
    await expect(modal.getByRole('link')).toContainText(child.title);
    await modal.getByRole('searchbox').fill('vodic kroz sjetvu');
    await expect(modal.getByRole('link')).toHaveCount(2);
    await expect(modal.getByRole('link').first()).toContainText(guide.title);
    await expect(modal.getByRole('link').last()).toContainText(data.title);
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    await page.getByTitle('Sakrij bočnu traku').press('Control+Backslash');
    await expect(page.getByRole('complementary')).toHaveCount(0);
});

test('Za mene filters assignments and page mentions without read tracking', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1320, height: 850 });
    const layout = await mount(
        <KnowledgeLayout {...props} view="inbox" selected={undefined}>
            <KnowledgeInbox
                base="/knowledge"
                notices={[
                    {
                        itemId: 'id1',
                        title: 'Vrt',
                        section: 'Privatno',
                        assigned: true,
                        mentioned: false,
                        at: new Date(),
                    },
                    {
                        itemId: 'id2',
                        title: 'Voda',
                        section: 'Privatno',
                        assigned: false,
                        mentioned: true,
                        at: new Date(),
                    },
                    {
                        itemId: 'id3',
                        title: 'Rokovi',
                        section: 'Privatno',
                        assigned: true,
                        mentioned: true,
                        at: new Date(),
                    },
                ]}
            />
        </KnowledgeLayout>,
    );
    await expect(
        layout
            .getByRole('complementary')
            .getByRole('link', { name: 'Za mene' }),
    ).toHaveAttribute('aria-current', 'page');
    const inbox = layout.getByRole('region', { name: 'Za mene' });
    await expect(inbox.getByRole('link')).toHaveCount(3);
    await expect(inbox.getByRole('link', { name: /Vrt/ })).toHaveAttribute(
        'href',
        '/knowledge/id1',
    );
    await expect(inbox.getByRole('link', { name: /Voda/ })).toHaveAttribute(
        'href',
        '/knowledge/id2?mention=me',
    );
    await inbox.getByRole('button', { name: 'Spominjanja' }).click();
    await expect(inbox.getByRole('link')).toHaveText([/Voda/, /Rokovi/]);
    await inbox.getByRole('button', { name: 'Zaduženja' }).click();
    await expect(inbox.getByRole('link')).toHaveText([/Vrt/, /Rokovi/]);
    await expect(inbox.getByRole('button', { name: /pročitan/i })).toHaveCount(
        0,
    );
    expect(
        await page.evaluate(() =>
            Object.keys(localStorage).some((key) =>
                key.startsWith('gredice:inbox:'),
            ),
        ),
    ).toBe(false);
});
