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

test('groups sections into three columns, reopens and unwraps them without losing links', async ({
    mount,
    page,
}) => {
    const edits: string[] = [];
    const onChange = (next: string) => {
        edits.push(next);
    };
    const source = [
        '# Plan',
        '## Ideja',
        '[Inspiracija](/knowledge/5)',
        '### Podnaslov',
        '**Skica**',
        '## Razvoj',
        '- [ ] Upute',
        '## Poslovanje',
        'Partneri',
        '# Kraj',
    ].join('\n\n');
    const component = await mount(
        <KnowledgeRichEditor {...shared} value={source} onChange={onChange} />,
    );
    const editor = component.getByLabel('Sadržaj stranice');
    await editor.getByRole('heading', { name: 'Ideja' }).hover();
    await component.getByRole('button', { name: 'Radnje bloka' }).click();
    await page.getByRole('button', { name: 'Grupiraj u 3 stupca' }).click();
    const columns = editor.locator('[data-knowledge-column]');
    await expect(columns).toHaveCount(3);
    await expect(columns.first().locator('strong')).toHaveText('Skica');
    await expect(columns.nth(1)).toContainText('Upute');
    await expect(columns.last()).toContainText('Partneri');
    await expect(columns.last()).not.toContainText('Kraj');
    await expect.poll(() => edits.at(-1)).toContain('> :::columns');
    const saved = edits.at(-1) ?? '';
    expect(saved).toContain('[Inspiracija](/knowledge/5)');
    expect(saved).toContain('[ ] Upute');
    await component.update(
        <KnowledgeRichEditor
            {...shared}
            value="Druga stranica"
            onChange={onChange}
        />,
    );
    await expect(columns).toHaveCount(0);
    await component.update(
        <KnowledgeRichEditor {...shared} value={saved} onChange={onChange} />,
    );
    await expect(columns).toHaveCount(3);
    await expect(columns.first().getByRole('link')).toHaveAttribute(
        'href',
        '/knowledge/5',
    );
    await columns.last().getByText('Partneri').click();
    await page.keyboard.press('End');
    await page.keyboard.type(' i klijenti');
    await expect.poll(() => edits.at(-1)).toContain('> Partneri i klijenti');
    await page.keyboard.press('Control+/');
    await page.getByRole('button', { name: 'Ukloni raspored stupaca' }).click();
    await expect(columns).toHaveCount(0);
    await expect.poll(() => edits.at(-1)).not.toContain(':::column');
    expect(edits.at(-1)).toContain('[Inspiracija](/knowledge/5)');
    expect(edits.at(-1)).toMatch(/Razvoj[\s\S]*Partneri i klijenti\s+# Kraj/);
});

test('adjacent quotes and column layouts reopen as separate, editable blocks', async ({
    mount,
    page,
}) => {
    const second = '> :::columns\n>\n> **Drugi**\n>\n> :::column\n>\n> Treći';
    const source = [
        '> Uvod',
        '## Ideja',
        '## Razvoj',
        '[Veza](/knowledge/5)',
        second,
        '> Kraj',
    ].join('\n\n');
    const expected = [
        '> Uvod',
        '> :::columns\n>\n> ## Ideja\n>\n> :::column\n>\n> ## Razvoj\n>\n> [Veza](/knowledge/5)',
        second,
        '> Kraj',
    ].join('\n\n');
    let saved = '';
    let fallback = false;
    const props = {
        ...shared,
        onChange: (next: string) => {
            saved = next;
        },
        onParseError: () => {
            fallback = true;
        },
    };
    const component = await mount(
        <KnowledgeRichEditor {...props} value={source} />,
    );
    await component.getByRole('heading', { name: 'Ideja' }).hover();
    await component.getByRole('button', { name: 'Radnje bloka' }).click();
    await page.getByRole('button', { name: 'Grupiraj u 2 stupca' }).click();
    // A blank line separates these blocks. Any inserted HTML comment would
    // cause the next mount to switch the document to source mode.
    await expect.poll(() => saved).toBe(expected);
    await component.unmount();
    const reopened = await mount(
        <KnowledgeRichEditor {...props} value={saved} />,
    );
    const editor = reopened.getByLabel('Sadržaj stranice');
    const rows = editor.locator('[data-knowledge-columns]');
    await expect(rows).toHaveCount(2);
    await expect(editor.locator('blockquote')).toHaveText(['Uvod', 'Kraj']);
    await expect(rows.first().getByRole('link')).toHaveAttribute(
        'href',
        '/knowledge/5',
    );
    await expect(rows.last().locator('strong')).toHaveText('Drugi');
    await rows.last().getByText('Treći').click();
    await page.keyboard.press('End');
    await page.keyboard.type(' stupac');
    await expect
        .poll(() => saved)
        .toBe(expected.replace('Treći', 'Treći stupac'));
    expect(fallback).toBe(false);
});

test('a source comment between a quote and a column layout stays intact', async ({
    mount,
    page,
}) => {
    let fallback = false;
    const edits: string[] = [];
    await mount(
        <KnowledgeRichEditor
            {...shared}
            value={
                '> Uvod\n\n<!-- Napomena -->\n\n> :::columns\n>\n> Ideja\n>\n> :::column\n>\n> Razvoj'
            }
            onChange={(next) => {
                edits.push(next);
            }}
            onParseError={() => {
                fallback = true;
            }}
        />,
    );
    await expect.poll(() => fallback).toBe(true);
    await expect(page.getByLabel('Sadržaj stranice')).toHaveCount(0);
    expect(edits).toEqual([]);
});

test('slash columns support keyboard editing, empty cells and narrow layouts', async ({
    mount,
    page,
}) => {
    const edits: string[] = [];
    const onChange = (next: string) => {
        edits.push(next);
    };
    const component = await mount(
        <KnowledgeRichEditor {...shared} value="" onChange={onChange} />,
    );
    const editor = component.getByLabel('Sadržaj stranice');
    await editor.click();
    await page.keyboard.press('/');
    const search = page.getByLabel('Pretraži blokove');
    await search.fill('2 stupca');
    await search.press('Enter');
    const columns = editor.locator('[data-knowledge-column]');
    await expect(columns).toHaveCount(2);
    await page.keyboard.type('Prvi');
    await expect(columns.first()).toHaveText('Prvi');
    await expect.poll(() => edits.at(-1)).toContain('> Prvi');
    const saved = edits.at(-1) ?? '';
    await component.update(
        <KnowledgeRichEditor
            {...shared}
            value={`Naslov\n\n${saved}`}
            onChange={onChange}
        />,
    );
    await expect(editor.getByText('Naslov')).toBeVisible();
    await expect(columns).toHaveCount(2);
    await columns.last().locator('p').click();
    await page.keyboard.press('/');
    await search.fill('h2');
    await search.press('Enter');
    await page.keyboard.type('Drugi');
    await expect(columns.last().locator('h2')).toHaveText('Drugi');
    await expect
        .poll(() => edits.at(-1))
        .toMatch(/> Prvi\s+>\s+> :::column\s+>\s+> ## Drugi/);
    const positions = () =>
        columns.evaluateAll((elements) =>
            elements.map((el) => el.getBoundingClientRect().x),
        );
    const desktop = await positions();
    expect(desktop[1]).toBeGreaterThan(desktop[0]);
    await columns.first().getByText('Prvi').hover();
    const handle = component.getByRole('button', { name: 'Radnje bloka' });
    const target = await columns.last().locator('h2').boundingBox();
    if (!target) throw new Error('Missing target');
    await handle.hover();
    await page.mouse.down();
    await page.mouse.move(target.x + 10, target.y + target.height - 1, {
        steps: 10,
    });
    await page.mouse.up();
    await expect(columns.last().locator('p')).toHaveText('Prvi');
    await expect(columns.first().locator('p')).toHaveText('');
    await expect
        .poll(() => edits.at(-1))
        .toMatch(/> :::column\s+>\s+> ## Drugi\s+>\s+> Prvi/);
    await page.setViewportSize({ width: 320, height: 680 });
    await expect.poll(async () => new Set(await positions()).size).toBe(1);
    expect(
        await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(320);
    // Both actions stay accessible in the gutter as soon as the grid stacks.
    const tools = component.locator('[data-block-tools]');
    const bounds = await tools.evaluate((el) => {
        const { left, right } = el.getBoundingClientRect();
        return { left, right };
    });
    expect(bounds.left).toBeGreaterThanOrEqual(0);
    expect(bounds.right).toBeLessThanOrEqual((await positions())[1]);
});
