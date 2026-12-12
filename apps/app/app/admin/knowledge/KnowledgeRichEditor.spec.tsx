import { expect, test } from '@playwright/experimental-ct-react';
import { KnowledgeRichEditor } from './KnowledgeRichEditor';

const shared = {
    rows: [],
    focusOnMount: false,
    upload: async () =>
        '/api/knowledge/files/ee7286c9-3515-431a-a535-59ea5d0dffe0',
    onParseError: () => {},
};
test('does not save normalized source on mount and keeps formatting when editing blocks', async ({
    mount,
    page,
}) => {
    const edits: string[] = [];
    const component = await mount(
        <KnowledgeRichEditor
            {...shared}
            value={'**Prvo**\n\nDrugo'}
            onChange={(value) => {
                edits.push(value);
            }}
        />,
    );
    const editor = component.getByLabel('Sadržaj stranice');
    await expect(editor).toContainText('Prvo');
    await expect(
        component.getByRole('button', { name: 'Radnje bloka' }),
    ).toBeAttached();
    expect(edits).toEqual([]);
    await editor.getByText('Prvo').click();
    await page.keyboard.press('Control+d');
    await expect(editor.locator('strong')).toHaveCount(2);
    await page.keyboard.press('Control+Shift+ArrowDown');
    await expect.poll(() => edits.at(-1)).toMatch(/Drugo\s+\*\*Prvo\*\*/);
    await page.keyboard.press('Control+Shift+Backspace');
    await expect(editor.locator('strong')).toHaveCount(1);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(editor.locator('strong')).toHaveCount(2);
});
test('inserts a heading and a checklist using the slash menu', async ({
    mount,
    page,
}) => {
    const edits: string[] = [];
    const component = await mount(
        <KnowledgeRichEditor
            {...shared}
            value=""
            onChange={(value) => {
                edits.push(value);
            }}
        />,
    );
    const editor = component.getByLabel('Sadržaj stranice');
    await editor.click();
    await page.keyboard.press('/');
    const search = page.getByLabel('Pretraži blokove');
    await expect(search).toBeFocused();
    await search.fill('h2');
    await search.press('Enter');
    await page.keyboard.type('Sadnja');
    await expect(editor.locator('h2')).toHaveText('Sadnja');
    await page.keyboard.press('Enter');
    await page.keyboard.press('/');
    await search.fill('todo');
    await search.press('Enter');
    await page.keyboard.type('Priprema');
    await expect.poll(() => edits.at(-1)).toContain('[ ] Priprema');
});
test('dragging a block reorders the source and click actions convert the selected block', async ({
    mount,
    page,
}) => {
    const edits: string[] = [];
    const component = await mount(
        <KnowledgeRichEditor
            {...shared}
            value={'One\n\nTwo\n\nThree'}
            onChange={(value) => {
                edits.push(value);
            }}
        />,
    );
    const editor = component.getByLabel('Sadržaj stranice');
    await editor.getByText('One').hover();
    const drag = component.getByRole('button', { name: 'Radnje bloka' });
    const target = await editor.getByText('Three').boundingBox();
    if (!target) throw new Error('Missing target');
    await drag.hover();
    await page.mouse.down();
    await page.mouse.move(target.x + 4, target.y + target.height - 1, {
        steps: 10,
    });
    await page.mouse.up();
    await expect.poll(() => edits.at(-1)).toMatch(/Two\s+Three\s+One/);
    await editor.getByText('Three').hover();
    await drag.click();
    await page.getByRole('button', { name: 'Naslov 3' }).click();
    await expect(editor.locator('h3')).toHaveText('Three');
    await component.getByRole('button', { name: 'Dodaj blok ispod' }).click();
    await page.getByRole('button', { name: 'Tablica', exact: true }).click();
    await expect(editor.locator('table')).toHaveCount(1);
    await page.setViewportSize({ width: 320, height: 680 });
    expect(
        await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(320);
});
test('page links and a privately uploaded attachment insert at the chosen block', async ({
    mount,
    page,
}) => {
    const edits: string[] = [];
    const component = await mount(
        <KnowledgeRichEditor
            {...shared}
            rows={[
                {
                    id: 'one',
                    title: 'Upute',
                    parentId: null,
                    sectionId: 'x',
                    version: 1,
                    tags: [],
                    position: 0,
                    updatedAt: new Date(),
                    trashedAt: null,
                    kind: 'page',
                },
            ]}
            value={'One\n\nTwo'}
            onChange={(value) => {
                edits.push(value);
            }}
        />,
    );
    const editor = component.getByLabel('Sadržaj stranice');
    await editor.getByText('One').hover();
    await component.getByRole('button', { name: 'Dodaj blok ispod' }).click();
    await page.getByRole('button', { name: 'Veza na stranicu' }).click();
    await page.getByRole('button', { name: 'Upute' }).click();
    await expect
        .poll(() => edits.at(-1))
        .toMatch(/One\s+\[Upute\]\(\/knowledge\/one\)\s+Two/);
    await editor.getByText('One').click();
    await editor.getByText('Two').hover();
    await component.getByRole('button', { name: 'Dodaj blok ispod' }).click();
    const picker = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Slika ili datoteka' }).click();
    await (await picker).setFiles({
        name: 'one.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('1'),
    });
    await expect
        .poll(() => edits.at(-1))
        .toContain('[one.txt](/api/knowledge/files/');
});
test('source-only HTML stays intact and regular Markdown does not normalize on mount or refresh', async ({
    mount,
    page,
}) => {
    const edits: string[] = [];
    let fallback = false;
    const initial = '* Prva\n* Druga\n\n';
    const component = await mount(
        <KnowledgeRichEditor
            {...shared}
            value={initial}
            onChange={(v) => {
                edits.push(v);
            }}
        />,
    );
    const editor = component.getByLabel('Sadržaj stranice');
    await expect(editor).toContainText('Prva');
    await component.update(
        <KnowledgeRichEditor
            {...shared}
            value={'# Drugi naslov\n\n> Novi tekst'}
            onChange={(v) => {
                edits.push(v);
            }}
        />,
    );
    await expect(editor).toContainText('Novi tekst');
    await component.update(
        <KnowledgeRichEditor
            {...shared}
            value={'<details>Podaci</details>'}
            onChange={(v) => {
                edits.push(v);
            }}
            onParseError={() => {
                fallback = true;
            }}
        />,
    );
    await expect.poll(() => fallback).toBe(true);
    await expect(page.locator('details')).toHaveCount(0);
    expect(edits).toEqual([]);
});
test('compact block menu supports keyboard selection on a phone', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 680 });
    const component = await mount(
        <KnowledgeRichEditor
            {...shared}
            value="Prvi redak"
            onChange={() => {}}
        />,
    );
    await component.getByLabel('Sadržaj stranice').click();
    await page.keyboard.press('Control+/');
    const input = page.getByLabel('Pretraži blokove');
    await expect(input).toBeFocused();
    await input.fill('heading');
    await input.press('ArrowDown');
    await input.press('Enter');
    await expect(component.locator('h2')).toHaveText('Prvi redak');
    expect(
        await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(320);
});
test('code blocks remain editable and private images do not load remote URLs', async ({
    mount,
    page,
}) => {
    const edits: string[] = [];
    const requested: string[] = [];
    await page.route('https://example.test/**', async (route) => {
        requested.push(route.request().url());
        await route.abort();
    });
    const component = await mount(
        <KnowledgeRichEditor
            {...shared}
            value={
                '```js\nlet x = 1;\n```\n\n![Slika](https://example.test/photo.png)'
            }
            onChange={(v) => {
                edits.push(v);
            }}
        />,
    );
    const code = component.getByRole('textbox', { name: 'Kôd' });
    await code.fill('let x = 2;');
    await expect.poll(() => edits.at(-1)).toContain('let x = 2;');
    expect(edits.at(-1)).toContain('https://example.test/photo.png');
    expect(requested).toEqual([]);
});

const samplePage = {
    id: 'ee7286c9-3515-431a-a535-59ea5d0dffe0',
    title: 'Sjetva',
    parentId: null,
    sectionId: 'x',
    version: 1,
    tags: [],
    position: 0,
    updatedAt: new Date(),
    trashedAt: null,
    kind: 'page',
} as const;

test('a participant without a stable mention key stays plain text', async ({
    mount,
    page,
}) => {
    const edits: string[] = [];
    const component = await mount(
        <KnowledgeRichEditor
            {...shared}
            value="Upute"
            people={[{ id: 'p', name: 'Ana' }]}
            onChange={(v) => {
                edits.push(v);
            }}
        />,
    );
    await component.getByLabel('Sadržaj stranice').getByText('Upute').click();
    await page.keyboard.press('End');
    await page.keyboard.type(' @An');
    await page.getByRole('button', { name: '@Ana' }).click();
    await expect.poll(() => edits.at(-1)).toMatch(/^Upute @Ana(?:&#x20;| )?$/);
});

test('selection formatting and inline mentions preserve surrounding prose', async ({
    mount,
    page,
}) => {
    const edits: string[] = [];
    const component = await mount(
        <KnowledgeRichEditor
            {...shared}
            value="Zadatak"
            rows={[{ ...samplePage, tags: [] }]}
            people={[{ id: 'p', name: 'Ana', mentionKey: 'a'.repeat(64) }]}
            onChange={(v) => {
                edits.push(v);
            }}
        />,
    );
    const editor = component.getByLabel('Sadržaj stranice');
    await editor.getByText('Zadatak').click();
    await expect(component.getByRole('toolbar')).toBeHidden();
    await page.keyboard.press('End');
    await page.keyboard.type(' @Sj');
    await expect(page.getByRole('button', { name: 'Sjetva' })).toBeVisible();
    await page.keyboard.press('Enter');
    await page.keyboard.type('za @An');
    await page.getByRole('button', { name: '@Ana' }).click();
    await page.keyboard.type(' danas');
    await expect
        .poll(() => edits.at(-1))
        .toContain(
            `Zadatak [Sjetva](/knowledge/${samplePage.id}) za [@Ana](#member-${'a'.repeat(64)})`,
        );
    await editor.getByText('Zadatak', { exact: false }).dblclick();
    await expect(component.getByRole('toolbar')).toBeVisible();
    await component.getByLabel('Podebljano', { exact: true }).click();
    await expect(editor.locator('strong')).toBeVisible();
});
test('inserts, reopens and duplicates a standalone database block', async ({
    mount,
    page,
}) => {
    const edits: string[] = [];
    const component = await mount(
        <KnowledgeRichEditor
            {...shared}
            value=""
            rows={[
                { ...samplePage, tags: [], kind: 'archive', isDatabase: true },
            ]}
            onChange={(v) => {
                edits.push(v);
            }}
        />,
    );
    const editor = component.getByLabel('Sadržaj stranice');
    await editor.click();
    await page.keyboard.press('/');
    await page.getByLabel('Pretraži blokove').fill('ugradi');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Sjetva' }).click();
    const link = `[Baza podataka](/knowledge/${samplePage.id}#database)`;
    await expect.poll(() => edits.at(-1)).toContain(link);
    await component.update(
        <KnowledgeRichEditor
            {...shared}
            value={`Prije\n\n${link}\n\nPoslije`}
            onChange={(v) => {
                edits.push(v);
            }}
        />,
    );
    await editor.getByText('Baza podataka nije dostupna.').hover();
    await component.getByRole('button', { name: 'Radnje bloka' }).click();
    await page.getByRole('button', { name: 'Dupliciraj blok' }).click();
    await expect.poll(() => edits.at(-1)).toContain(`${link}\n\n${link}`);
});
test('creates a child page and inserts its link in place', async ({
    page,
    mount,
}) => {
    const edits: string[] = [];
    const component = await mount(
        <KnowledgeRichEditor
            {...shared}
            value=""
            createPage={async (title) => ({ title, id: 'new' })}
            onChange={(v) => {
                edits.push(v);
            }}
        />,
    );
    await component.getByLabel('Sadržaj stranice').click();
    await page.keyboard.press('/');
    await page.getByRole('button', { name: 'Nova podstranica' }).click();
    await page.getByLabel('Naslov podstranice').fill('Upute');
    await page.keyboard.press('Enter');
    await expect.poll(() => edits.at(-1)).toContain('[Upute](/knowledge/new)');
});
