import { expect, test } from '@playwright/experimental-ct-react';
import { KnowledgeMarkdown } from './KnowledgeMarkdown';

test('nested checklists are read-only for a viewer and preserve the rest of the source on edit', async ({
    mount,
}) => {
    const body = '## Posao\n\n- [ ] Priprema\n    - [x] Tlo\n\n> Ostalo';
    const component = await mount(<KnowledgeMarkdown body={body} />);
    const inputs = component.getByRole('checkbox');
    await expect(inputs).toHaveCount(2);
    await expect(inputs.first()).toBeDisabled();
    await expect(inputs.last()).toBeChecked();
    let changed = '';
    await component.update(
        <KnowledgeMarkdown
            body={body}
            onCheck={(next) => {
                changed = next;
            }}
        />,
    );
    await inputs.last().click();
    await expect.poll(() => changed).toBe(body.replace('[x]', '[ ]'));
});

test('renders tables and private images without fetching remote images or embedding HTML', async ({
    mount,
}) => {
    const path = '/api/knowledge/files/ee7286c9-3515-431a-a535-59ea5d0dffe0';
    const body = [
        '| Gredica | Radnja |\n| --- | --- |\n| 12 | Pregled |',
        `![Privatno](${path})`,
        '![Vanjsko](https://example.test/remote.jpg)',
        '<iframe src="https://example.test/"></iframe>',
        '[Skripta](javascript:void(0))',
        '[Upute](/knowledge/5)',
    ].join('\n\n');
    const component = await mount(<KnowledgeMarkdown body={body} />);
    await expect(
        component.getByRole('cell', { name: 'Pregled' }),
    ).toBeVisible();
    await expect(component.locator('img')).toHaveCount(1);
    await expect(component.getByAltText('Privatno')).toHaveAttribute(
        'src',
        path,
    );
    await expect(component.locator('iframe')).toHaveCount(0);
    await expect(component.getByRole('link', { name: 'Skripta' })).toHaveCount(
        0,
    );
    await expect(
        component.getByRole('link', { name: 'Upute' }),
    ).toHaveAttribute('href', '/knowledge/5');
});

test('only standalone local database links become blocks in a page preview', async ({
    mount,
}) => {
    const db = '/knowledge/ee7286c9-3515-431a-a535-59ea5d0dffe0#database';
    const link = `[Baza podataka](${db})`;
    const body = [
        link,
        `Obična poveznica ${link}`,
        link,
        `[Baza podataka](https://example.test${db})`,
    ].join('\n\n');
    const view = await mount(<KnowledgeMarkdown body={body} />);
    await expect(
        view.getByText('Baza podataka nije dostupna.', { exact: true }),
    ).toHaveCount(2);
    const links = view.getByRole('link', { name: 'Baza podataka' });
    await expect(links).toHaveCount(2);
    await expect(links.first()).toHaveAttribute('href', db);
    await expect(links.last()).toHaveAttribute(
        'href',
        `https://example.test${db}`,
    );
});

test('columns stack on phones and preserve preview checkboxes and source offsets', async ({
    mount,
    page,
}) => {
    const body = [
        'Prije',
        '> :::columns\n>\n> ## Ideja\n>\n> [Veza](/knowledge/5)\n>\n> :::column\n>\n> - [ ] Stavka\n>\n> :::column\n>\n> **Tekst**',
        'Poslije',
        '> Običan citat',
        '```\n> :::columns\n>\n> :::column\n```',
    ].join('\n\n');
    let next = '';
    const view = await mount(
        <KnowledgeMarkdown
            body={body}
            onCheck={(value) => {
                next = value;
            }}
        />,
    );
    const columns = view.locator('[data-knowledge-column]');
    await expect(columns).toHaveCount(3);
    await expect(columns.first().getByRole('link')).toHaveAttribute(
        'href',
        '/knowledge/5',
    );
    await expect(columns.last().locator('strong')).toHaveText('Tekst');
    await expect(view.locator('blockquote')).toHaveText('Običan citat');
    await expect(view.locator('pre')).toContainText(':::columns');
    await columns.nth(1).getByRole('checkbox').click();
    await expect.poll(() => next).toBe(body.replace('[ ]', '[x]'));
    const layout = () =>
        columns.evaluateAll((nodes) =>
            nodes.map((node) => node.getBoundingClientRect().top),
        );
    expect(new Set(await layout()).size).toBe(1);
    await page.setViewportSize({ width: 320, height: 680 });
    await expect.poll(async () => new Set(await layout()).size).toBe(3);
    expect(
        await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(320);
});
