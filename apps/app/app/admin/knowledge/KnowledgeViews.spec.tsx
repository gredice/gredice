import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { expect, test } from '@playwright/experimental-ct-react';
import { KnowledgeProperties } from './KnowledgeProperties';
import { KnowledgeSearch } from './KnowledgeSearch';

test('private searches return scoped links and never add the query to the URL', async ({
    mount,
    page,
}) => {
    const queries: string[] = [];
    const component = await mount(
        <KnowledgeSearch
            base="/knowledge"
            searchAction={async (query) => {
                queries.push(query);
                return [
                    {
                        id: 'abc',
                        title: 'Vodič',
                        section: 'Upute',
                        kind: 'page',
                        tags: ['Ured'],
                    },
                ];
            }}
        />,
    );
    const initialUrl = page.url();
    await component.getByRole('searchbox').fill('povjerljiv upit');
    await component.getByRole('button', { name: 'Pretraži' }).click();
    await expect(component.getByRole('link')).toHaveAttribute(
        'href',
        '/knowledge/abc',
    );
    expect(queries).toEqual(['povjerljiv upit']);
    expect(page.url()).toBe(initialUrl);
    await component.getByRole('button', { name: 'Zatvori' }).click();
    await expect(component.getByRole('link')).toHaveCount(0);
});

test('current task fields and plan details remain separate from imported values', async ({
    mount,
}) => {
    const item: KnowledgeItem = {
        id: 'abc',
        sectionId: 'demo',
        kind: 'project',
        title: 'Naziv',
        parentId: null,
        position: 0,
        version: 2,
        updatedBy: 'admin',
        updatedAt: new Date(),
        trashedAt: null,
        tags: [],
        body: '',
        fields: {
            status: 'done',
            owner: 'Ana',
            priority: 'high',
            properties: { Status: 'Not started', Assignee: 'Marko' },
        },
    };
    const component = await mount(<KnowledgeProperties item={item} />);
    await expect(component.getByText('Završeno')).toBeVisible();
    await expect(component.getByText('Ana', { exact: true })).toBeVisible();
    await expect(component.getByText('Visok')).toBeVisible();
    await expect(component.getByText('Not started')).toBeHidden();
    await component.getByText('Izvorni podaci iz Notiona pri uvozu').click();
    await expect(component.getByText('Not started')).toBeVisible();
    await component.update(
        <KnowledgeProperties
            item={{
                ...item,
                kind: 'social',
                fields: {
                    status: 'review',
                    caption: 'Nova objava',
                    media: ['file'],
                    channels: ['TikTok'],
                },
            }}
        />,
    );
    await expect(component.getByText('Za pregled')).toBeVisible();
    await expect(component.getByText('Nova objava')).toBeVisible();
    await expect(component.getByText('TikTok')).toBeVisible();
    await expect(component.getByRole('link')).toHaveAttribute(
        'href',
        '/api/knowledge/files/file',
    );
});
