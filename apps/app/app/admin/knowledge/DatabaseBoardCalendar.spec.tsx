import type {
    KnowledgeColumn,
    KnowledgeItem,
} from '@gredice/storage/knowledge';
import { expect, test } from '@playwright/experimental-ct-react';
import { DatabaseBoard } from './DatabaseBoard';
import { DatabaseCalendar } from './DatabaseCalendar';
import type { DatabaseViewProps } from './databaseModel';

const status: KnowledgeColumn = {
    key: 'phase',
    name: 'Faza',
    type: 'select',
    options: ['Ideja', 'Gotovo'],
};
const date: KnowledgeColumn = { key: 'due', name: 'Rok', type: 'date' };
const row: KnowledgeItem = {
    id: 'one',
    title: 'Priprema gredica',
    kind: 'archive',
    parentId: 'db',
    sectionId: 'section',
    body: '',
    tags: [],
    version: 3,
    updatedAt: new Date(),
    updatedBy: 'admin',
    position: 0,
    trashedAt: null,
    fields: {
        properties: {
            phase: 'Ideja',
            due: '2/28/2028',
            owner: 'Ana',
            internal: 'Skriveno',
        },
    },
};
const rows = [row, { ...row, id: 'two', title: 'Sjetva', fields: {} }];
const props: DatabaseViewProps = {
    rows,
    allRows: [
        ...rows,
        {
            ...row,
            id: 'three',
            title: 'Filtar',
            fields: { properties: { phase: 'Pauza' } },
        },
    ],
    columns: [
        status,
        { key: 'internal', name: 'Bilješka', type: 'text', hidden: true },
        date,
        { key: 'owner', name: 'Osoba', type: 'person' },
    ],
    canEdit: true,
    pending: false,
    today: '2028-03-01',
    base: '/admin/knowledge',
    column: status,
    onChange: async () => true,
    onCreate() {},
};

function history() {
    const changes: [string, string, string, number][] = [];
    const creates: Record<string, string>[] = [];
    return {
        changes,
        creates,
        actions: {
            async onChange(item: KnowledgeItem, key: string, value: string) {
                changes.push([item.id, key, value, item.version]);
                return true;
            },
            onCreate(values: Record<string, string>) {
                creates.push(values);
            },
        },
    };
}

test('board retains filtered-out destinations, prefills new records and moves cards including the empty group', async ({
    mount,
    page,
}) => {
    const { changes, creates, actions } = history();
    await mount(<DatabaseBoard {...props} {...actions} />);
    const group = (name: string) =>
        page.getByRole('region', { name, exact: true });
    const first = group('Ideja');
    await expect(first.getByRole('link', { name: row.title })).toHaveAttribute(
        'href',
        '/admin/knowledge/one',
    );
    await expect(first.getByText('Ana')).toBeVisible();
    await expect(first.getByText('Skriveno')).toHaveCount(0);
    await expect(group('Pauza').getByRole('link')).toHaveCount(0);
    await group('Pauza')
        .getByRole('button', { name: 'Novi zapis · Pauza' })
        .click();
    await group('Bez vrijednosti')
        .getByRole('button', { name: /Novi zapis/ })
        .click();
    await expect
        .poll(() => creates)
        .toEqual([{ phase: 'Pauza' }, { phase: '' }]);
    await first
        .getByRole('button', { name: 'Osoba · Priprema gredica' })
        .click();
    const owner = first.getByLabel('Osoba · Priprema gredica');
    await owner.fill('Maja');
    await owner.press('Enter');
    await expect.poll(() => changes).toEqual([['one', 'owner', 'Maja', 3]]);
    const card = first.getByRole('listitem');
    await card.dragTo(group('Gotovo'));
    await card.dragTo(group('Bez vrijednosti'));
    await card.dragTo(first);
    await group('Bez vrijednosti')
        .getByRole('combobox', { name: 'Faza · Sjetva' })
        .selectOption('Pauza');
    await expect
        .poll(() => changes)
        .toEqual([
            ['one', 'owner', 'Maja', 3],
            ['one', 'phase', 'Gotovo', 3],
            ['one', 'phase', '', 3],
            ['two', 'phase', 'Pauza', 3],
        ]);
});

test('read-only cards remain navigable and pending saves prevent edits', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const board = await mount(
        <DatabaseBoard {...props} base="/knowledge" canEdit={false} />,
    );
    await expect(page.getByRole('link', { name: row.title })).toHaveAttribute(
        'href',
        '/knowledge/one',
    );
    await expect(page.getByRole('combobox', { name: /Faza ·/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Novi zapis/ })).toHaveCount(
        0,
    );
    await page.getByRole('button', { name: 'Sažmi grupu · Ideja' }).click();
    await expect(page.getByRole('link', { name: row.title })).toHaveCount(0);
    await page.getByLabel('Prijeđi na grupu').selectOption('0');
    await expect(page.getByRole('link', { name: row.title })).toBeVisible();
    await expect(page.locator('[draggable=true]')).toHaveCount(0);
    await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBe(390);
    await board.update(<DatabaseBoard {...props} pending />);
    await expect(page.getByRole('combobox').first()).toBeDisabled();
    await expect(page.getByRole('button').first()).toBeDisabled();
    await expect(page.locator('[draggable=true]')).toHaveCount(0);
});

test('calendar navigates to imported dates and reschedules both dated and undated records', async ({
    mount,
    page,
}) => {
    const { changes, creates, actions } = history();
    await mount(<DatabaseCalendar {...props} column={date} {...actions} />);
    const month = page.getByLabel('Mjesec', { exact: true });
    await expect(month).toHaveValue('2028-02');
    const card = page.getByRole('listitem').filter({ hasText: row.title });
    await expect(card.getByRole('link')).toHaveAttribute(
        'href',
        '/admin/knowledge/one',
    );
    const undated = page.getByRole('region', { name: 'Bez datuma' });
    const leap = page.getByRole('button', { name: /Novi zapis · 29\./ });
    await card.dragTo(page.getByRole('button', { name: /Novi zapis · 28\./ }));
    await card.dragTo(leap);
    await card.dragTo(undated);
    await undated.getByRole('listitem').dragTo(leap);
    await expect
        .poll(() => changes)
        .toEqual([
            ['one', 'due', '2028-02-29', 3],
            ['one', 'due', '', 3],
            ['two', 'due', '2028-02-29', 3],
        ]);
    await leap.click();
    await undated.getByRole('button', { name: /Novi zapis/ }).click();
    await expect
        .poll(() => creates)
        .toEqual([{ due: '2028-02-29' }, { due: '' }]);
    await page.getByRole('button', { name: 'Danas' }).click();
    await expect(month).toHaveValue('2028-03');
    await expect(page.getByText('Nema zapisa u ovom mjesecu')).toBeVisible();
    await page.getByRole('button', { name: 'Prethodni mjesec' }).click();
    await expect(card).toBeVisible();
    await page.getByRole('button', { name: 'Sljedeći mjesec' }).click();
    await expect(month).toHaveValue('2028-03');
});

test('compact calendar supports day selection, keyboard changes and read-only navigation', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 800 });
    const { changes, creates, actions } = history();
    const calendar = await mount(
        <DatabaseCalendar {...props} column={date} {...actions} />,
    );
    const edit = page.getByRole('button', {
        name: `Promijeni datum · ${row.title}`,
    });
    await edit.press('Enter');
    await page.getByRole('button', { name: 'Ukloni datum' }).press('Enter');
    await expect.poll(() => changes).toEqual([['one', 'due', '', 3]]);
    await page.getByRole('button', { name: /^29\..*zapisa 0/ }).click();
    await expect(page.getByText('Nema zapisa za ovaj dan')).toBeVisible();
    await page.getByRole('button', { name: /Novi zapis · 29\./ }).click();
    await expect.poll(() => creates).toEqual([{ due: '2028-02-29' }]);
    await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBe(390);
    await calendar.update(
        <DatabaseCalendar {...props} column={date} canEdit={false} />,
    );
    await expect(
        page.getByRole('button', { name: /Novi zapis|Promijeni datum/ }),
    ).toHaveCount(0);
    await expect(page.locator('[draggable=true]')).toHaveCount(0);
    await page.getByRole('button', { name: /^28\..*zapisa 1/ }).click();
    await expect(page.getByRole('link', { name: row.title })).toBeVisible();
});

test('empty calendar lets editors navigate to a different year and create on a specific day', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 768, height: 900 });
    const { actions, creates } = history();
    const calendar = await mount(
        <DatabaseCalendar
            {...props}
            column={date}
            {...actions}
            rows={[]}
            allRows={[]}
        />,
    );
    await expect(page.getByText('Nema zapisa u ovom mjesecu')).toBeVisible();
    await page.getByLabel('Godina').selectOption('2027');
    await page.getByLabel('Mjesec', { exact: true }).selectOption('2027-02');
    await expect(
        page.getByRole('button', { name: /Novi zapis · 29\./ }),
    ).toHaveCount(0);
    await page.getByRole('button', { name: /Novi zapis · 28\./ }).click();
    await expect.poll(() => creates).toEqual([{ due: '2027-02-28' }]);
    await calendar.update(
        <DatabaseCalendar {...props} column={date} pending />,
    );
    await expect(
        page.getByRole('button', { name: /Novi zapis · 28\./ }),
    ).toBeDisabled();
    await expect(
        page.getByRole('button', { name: /Promijeni datum · Sjetva/ }),
    ).toBeDisabled();
    await expect(page.locator('[draggable=true]')).toHaveCount(0);
});
