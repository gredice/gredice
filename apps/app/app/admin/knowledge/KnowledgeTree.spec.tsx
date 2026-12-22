import { expect, test } from '@playwright/experimental-ct-react';
import { KnowledgeTree } from './KnowledgeTree';
import type { Summary } from './knowledgeModel';

const guide: Summary = {
    id: 'guide',
    sectionId: 'a',
    kind: 'page',
    title: 'Priručnik',
    version: 7,
    position: 0,
    tags: [],
    parentId: null,
    updatedAt: new Date(),
    trashedAt: null,
};
const rows: Summary[] = [
    guide,
    { ...guide, id: 'nested', title: 'Vodič', parentId: guide.id },
    { ...guide, id: 'garden', title: 'Gredice' },
    { ...guide, id: 'data', kind: 'archive', isDatabase: true, title: 'Baza' },
    {
        ...guide,
        id: 'row',
        kind: 'archive',
        isDatabase: false,
        title: 'Zapis',
        parentId: 'data',
    },
    { ...guide, id: 'other', sectionId: 'b', title: 'Drugi prostor' },
];

test('move a page onto another page or to the root, never into its own descendants', async ({
    mount,
    page,
}) => {
    const moves: Array<[string, number, string | null]> = [];
    await mount(
        <KnowledgeTree
            rows={rows}
            selected="nested"
            base="/knowledge"
            moveAction={async (id, version, parentId) => {
                moves.push([id, version, parentId]);
                return { ok: true };
            }}
        />,
    );
    await page.getByRole('button', { name: /Sadržaj/ }).click();
    const child = page.getByRole('link', { name: 'Vodič' });
    const move = page.getByRole('button', { name: 'Premjesti · Priručnik' });
    await move.dragTo(child);
    await move.dragTo(page.getByRole('link', { name: 'Drugi prostor' }));
    await move.dragTo(page.getByRole('link', { name: 'Baza' }));
    expect(moves).toHaveLength(0);
    await move.dragTo(page.getByRole('link', { name: 'Gredice' }));
    await expect.poll(() => moves.length).toBe(1);
    await child.dragTo(page.getByRole('region', { name: 'Glavna razina' }));
    await expect
        .poll(() => moves)
        .toEqual([
            ['guide', 7, 'garden'],
            ['nested', 7, null],
        ]);
});

test('keyboard move picker protects a dirty document and keeps rejected moves visible', async ({
    mount,
    page,
}) => {
    const moves: Array<[string, number, string | null]> = [];
    await mount(
        <div>
            <div data-knowledge-draft="data" />
            <KnowledgeTree
                rows={rows}
                selected="row"
                base="/admin/knowledge"
                moveAction={async (id, version, parent) => {
                    moves.push([id, version, parent]);
                    return { ok: false, error: 'Promjena verzije.' };
                }}
            />
        </div>,
    );
    await page.getByRole('button', { name: /Sadržaj/ }).click();
    await expect(
        page.getByRole('link', { name: 'Baza' }),
    ).toHaveAccessibleDescription('Baza podataka');
    await expect(
        page.getByRole('link', { name: 'Zapis' }),
    ).toHaveAccessibleDescription('Zapis');
    await expect(
        page.getByRole('button', { name: 'Premjesti · Zapis' }),
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Premjesti · Baza' }).press('Enter');
    const modal = page.getByRole('dialog');
    await expect(
        modal.getByRole('button', {
            name: /Zapis|Drugi prostor|Glavna razina/,
        }),
    ).toHaveCount(0);
    await modal.getByRole('searchbox').fill('vodi');
    await modal.getByRole('button', { name: /Vodič/ }).press('Enter');
    await expect(modal.getByRole('alert')).toContainText('Najprije spremite');
    expect(moves).toEqual([]);
    await page
        .locator('[data-knowledge-draft]')
        .evaluate((node) => node.removeAttribute('data-knowledge-draft'));
    await modal.getByRole('button', { name: /Vodič/ }).press('Enter');
    await expect(modal.getByRole('alert')).toHaveText('Promjena verzije.');
    expect(moves).toEqual([['data', 7, 'nested']]);
});

test('a reader sees the current page in a long outline without any move controls', async ({
    mount,
    page,
}) => {
    const pages = Array.from({ length: 60 }, (_, i) => ({
        ...guide,
        id: `s${i}`,
        title: `Opis ${i}`,
    }));
    await mount(
        <KnowledgeTree rows={pages} selected="s59" base="/knowledge" />,
    );
    await page.getByRole('button', { name: /Sadržaj/ }).click();
    await expect(page.getByRole('link', { name: 'Opis 59' })).toBeInViewport();
    await expect(page.getByRole('button', { name: /Premjesti/ })).toHaveCount(
        0,
    );
});

test('drop at the top edge reorders siblings and the move picker can place a page after a database', async ({
    mount,
    page,
}) => {
    const changes: Array<[string, number, string | null, string, boolean]> = [];
    await mount(
        <KnowledgeTree
            embedded
            rows={rows}
            selected="nested"
            base="/knowledge"
            moveAction={async () => ({ ok: true })}
            reorderAction={async (...args) => {
                changes.push(args);
                return { ok: true };
            }}
        />,
    );
    const source = page.getByRole('link', { name: 'Vodič' });
    const target = page.getByRole('link', { name: 'Gredice' });
    await source.dragTo(target, { targetPosition: { x: 10, y: 2 } });
    await expect.poll(() => changes.length).toBe(1);
    await page.getByTitle('Premjesti · Gredice').press('Enter');
    const modal = page.getByRole('dialog', { name: 'Premjesti stranicu' });
    await modal.getByRole('button', { name: 'Iza', exact: true }).click();
    await expect(
        modal.getByRole('button', { name: /Zapis|Drugi prostor/ }),
    ).toHaveCount(0);
    await modal.getByRole('button', { name: /Baza/ }).press('Enter');
    await expect
        .poll(() => changes)
        .toEqual([
            ['nested', 7, null, 'garden', false],
            ['garden', 7, null, 'data', true],
        ]);
});

test('sidebar actions rename and duplicate with the captured version, while a failed trash action stays open', async ({
    mount,
    page,
}) => {
    const calls: string[] = [];
    await mount(
        <KnowledgeTree
            embedded
            rows={rows}
            selected="guide"
            base="/knowledge"
            moveAction={async () => ({ ok: true })}
            commands={{
                rename: async (id, version, title) => {
                    calls.push(`rename ${id} ${version} ${title}`);
                    return { ok: true, item: { id } };
                },
                duplicate: async (id, version) => {
                    calls.push(`copy ${id} ${version}`);
                    return { ok: true, item: { id: 'garden' } };
                },
                trash: async (id, version) => {
                    calls.push(`trash ${id} ${version}`);
                    return { ok: false, error: 'Premjestite podstranice.' };
                },
            }}
        />,
    );
    const more = page.getByRole('button', { name: 'Radnje · Priručnik' });
    const dialog = page.getByRole('dialog');
    await more.click();
    await page.getByRole('menuitem', { name: 'Preimenuj' }).click();
    await dialog.getByLabel('Naziv stranice').fill('Novi naziv');
    await dialog.getByRole('button', { name: 'Preimenuj' }).click();
    await expect(dialog).toHaveCount(0);
    await more.click();
    await page.getByRole('menuitem', { name: 'Dupliciraj' }).click();
    await dialog.getByRole('button', { name: 'Dupliciraj' }).click();
    await expect(
        page.getByRole('link', { name: 'Otvori kopiju' }),
    ).toHaveAttribute('href', '/knowledge/garden');
    await more.click();
    await page.getByRole('menuitem', { name: 'Premjesti u smeće' }).click();
    await dialog.getByRole('button', { name: 'Premjesti u smeće' }).click();
    await expect(dialog.getByRole('alert')).toHaveText(
        'Premjestite podstranice.',
    );
    expect(calls).toEqual([
        'rename guide 7 Novi naziv',
        'copy guide 7',
        'trash guide 7',
    ]);
});

test('opening a database leaves the other pages in view until the user expands its records', async ({
    mount,
    page,
}) => {
    await mount(
        <KnowledgeTree
            rows={rows}
            selected="data"
            base="/knowledge"
            embedded
        />,
    );
    const record = page.getByRole('link', { name: 'Zapis' });
    await expect(record).toHaveCount(0);
    await page.getByRole('button', { name: 'Podstranice · Baza' }).click();
    await expect(record).toBeVisible();
});

test('keyboard rename keeps the draft and allows exactly one retry after a failed save', async ({
    mount,
    page,
}) => {
    const first = Promise.withResolvers<void>();
    const retry = Promise.withResolvers<void>();
    const calls: string[] = [];
    await mount(
        <KnowledgeTree
            embedded
            rows={rows}
            selected="guide"
            base="/knowledge"
            moveAction={async () => ({ ok: true })}
            commands={{
                rename: async (id, version, title) => {
                    calls.push(`${id} ${version} ${title}`);
                    if (calls.length === 1) {
                        await first.promise;
                        return {
                            ok: false,
                            error: 'Promjena nije spremljena.',
                        };
                    }
                    await retry.promise;
                    return { ok: true, item: { id } };
                },
                duplicate: async (id) => ({ ok: true, item: { id } }),
                trash: async (id) => ({ ok: true, item: { id } }),
            }}
        />,
    );
    await page.getByRole('button', { name: 'Radnje · Priručnik' }).click();
    await page.getByRole('menuitem', { name: 'Preimenuj' }).click();
    const dialog = page.getByRole('dialog', { name: 'Preimenuj' });
    const input = dialog.getByLabel('Naziv stranice');
    const save = dialog.getByRole('button', { name: 'Preimenuj' });
    await expect(save).toBeDisabled();
    await input.fill('  Novi naziv ');
    await input.press('Enter');
    await expect(dialog.getByRole('status')).toHaveText('Spremanje promjene…');
    await expect(input).toBeDisabled();
    await expect(save).toBeDisabled();
    await expect(
        dialog.getByRole('button', { name: 'Odustani' }),
    ).toBeDisabled();
    await dialog
        .locator('form')
        .evaluate((form: HTMLFormElement) => form.requestSubmit());
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    first.resolve();

    await expect(dialog.getByRole('alert')).toHaveText(
        'Promjena nije spremljena.',
    );
    await expect(input).toHaveAccessibleDescription(
        'Promjena nije spremljena.',
    );
    await expect(input).toBeFocused();
    await expect(input).toHaveValue('  Novi naziv ');
    await expect(
        dialog.getByRole('button', { name: 'Pokušaj ponovno' }),
    ).toBeEnabled();
    expect(calls).toEqual(['guide 7 Novi naziv']);

    await page.keyboard.press('Enter');
    await expect(input).toBeDisabled();
    await expect(input).toHaveAccessibleDescription('');
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    retry.resolve();
    await expect(dialog).toHaveCount(0);
    expect(calls).toEqual(['guide 7 Novi naziv', 'guide 7 Novi naziv']);
});
