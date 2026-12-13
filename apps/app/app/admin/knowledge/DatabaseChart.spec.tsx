import type {
    KnowledgeItem,
    KnowledgeSave,
    KnowledgeView,
} from '@gredice/storage/knowledge';
import { expect, test } from '@playwright/experimental-ct-react';
import { DatabaseWorkspace } from './DatabaseWorkspace';

const parent: KnowledgeItem = {
    id: 'db',
    kind: 'archive',
    title: 'Troškovi',
    version: 1,
    sectionId: 'demo',
    fields: {
        database: {
            columns: [
                { key: 'date', name: 'Datum', type: 'date' },
                { key: 'type', name: 'Kategorija', type: 'select' },
                { key: 'amount', name: 'Iznos', type: 'number' },
            ],
            views: [
                {
                    id: 'month',
                    name: 'Mjesečno',
                    type: 'chart',
                    group: 'date',
                    chart: {
                        type: 'bar',
                        interval: 'month',
                        aggregate: 'sum',
                        value: 'amount',
                        color: 'red',
                        currency: 'EUR',
                    },
                },
                {
                    id: 'type',
                    name: 'Po kategoriji',
                    type: 'chart',
                    group: 'type',
                    chart: {
                        type: 'donut',
                        descending: true,
                        aggregate: 'sum',
                        value: 'amount',
                        currency: 'EUR',
                    },
                },
            ],
        },
    },
    parentId: null,
    position: 0,
    body: '',
    tags: [],
    updatedAt: new Date(),
    updatedBy: 'test',
    trashedAt: null,
};

function setup() {
    const saved: KnowledgeSave[] = [];
    const initialRows = [
        ['Sjemenke', 'Sjeme', '4,50', '2026-04-04'],
        ['Špinat', 'Sjeme', '10', '2026-04-05'],
        ['Alat', 'Oprema', '6', '2026-05-01'],
    ].map(([title, type, amount, date], i) => ({
        ...parent,
        title,
        id: String(i),
        parentId: parent.id,
        fields: { properties: { amount, date, type } },
    }));
    return {
        saved,
        props: {
            parent,
            initialRows,
            base: '/knowledge' as const,
            canEdit: true,
            today: '2026-05-01',
            relations: [],
            async saveAction(input: KnowledgeSave) {
                saved.push(input);
                return {
                    ok: true as const,
                    item: {
                        ...parent,
                        fields: input.fields,
                        version: parent.version + 1,
                    },
                };
            },
            async trashAction() {
                throw new Error('Unexpected delete');
            },
        },
    };
}

test('date charts support cumulative daily sums, filters and saving a configured view', async ({
    mount,
    page,
}) => {
    const { saved, props } = setup();
    const view = await mount(<DatabaseWorkspace {...props} />);
    await expect(
        view.getByRole('img', { name: /Stupčasti grafikon/ }),
    ).toBeVisible();
    await view.locator('.recharts-bar-rectangle path').first().click();
    await expect(
        view.getByRole('region', { name: /Zapisi ·/ }).getByRole('link'),
    ).toHaveCount(2);
    await view.getByRole('button', { name: 'Sakrij zapise' }).click();
    await view.getByText('Vrijednosti po grupama · 2').click();
    await expect(view.getByRole('cell', { name: /14,50\s*€/ })).toBeVisible();
    await view.getByRole('button', { name: 'Prikaz i filtri' }).click();
    await view.getByLabel('Vrsta grafikona').click();
    await page.getByRole('option', { name: 'Linijski grafikon' }).click();
    await view.getByLabel('Razdoblje').click();
    await page.getByRole('option', { name: 'Dan', exact: true }).click();
    await view.getByLabel('Kumulativni zbroj').check();
    await expect(
        view.getByRole('img', { name: /Linijski grafikon/ }),
    ).toBeVisible();
    await expect(view.getByRole('row').last()).toContainText(/20,50\s*€/);
    await view.getByRole('img', { name: /Linijski grafikon/ }).click();
    await expect(
        view.getByRole('region', { name: /Zapisi ·/ }).getByRole('link'),
    ).toHaveCount(1);
    await view.getByRole('button', { name: '+ Filtar' }).click();
    await view.getByLabel('Vrijednost', { exact: true }).fill('Špinat');
    await view.getByRole('button', { name: 'Spremi za sve' }).click();
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0]?.fields.database?.views[0]).toMatchObject({
        type: 'chart',
        group: 'date',
        filters: [{ key: '', value: 'Špinat' }],
        chart: {
            type: 'line',
            interval: 'day',
            cumulative: true,
            aggregate: 'sum',
            value: 'amount',
            color: 'red',
            currency: 'EUR',
        },
    });
    await expect(view.locator('figcaption')).toContainText(/10,00\s*€/);
});

test('donut categories drill into matching records with the keyboard on mobile and respect search', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 720 });
    const { props } = setup();
    const view = await mount(<DatabaseWorkspace {...props} />);
    await view.getByRole('button', { name: 'Po kategoriji' }).click();
    await expect(
        view.getByRole('img', { name: /Prstenasti grafikon/ }),
    ).toBeVisible();
    await expect(view.getByRole('row').nth(1)).toContainText(
        /Sjeme.*14,50\s*€/,
    );
    await view.getByRole('button', { name: /Sjeme/ }).press('Enter');
    const section = view.getByRole('region', { name: 'Zapisi · Sjeme' });
    await expect(section.getByRole('link')).toHaveCount(2);
    await expect(section.getByRole('link', { name: /Špinat/ })).toHaveAttribute(
        'href',
        '/knowledge/1',
    );
    await view.getByLabel('Pretraži zapise').fill('Alat');
    await expect(section).toHaveCount(0);
    await expect(view.locator('figcaption')).toContainText(/6,00\s*€/);
    expect(
        await view
            .locator('figure')
            .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
});

test('readers create a personal chart from the add-view menu without writing shared data', async ({
    mount,
    page,
}) => {
    const { saved, props } = setup();
    const personal: KnowledgeView[] = [];
    const view = await mount(
        <DatabaseWorkspace
            {...props}
            canEdit={false}
            preferenceScope="reader"
            personalViewAction={async (_scope, _source, change) => {
                if ('save' in change) personal.push(change.save);
                return { ok: true, item: personal };
            }}
        />,
    );
    await view.getByLabel('Novi prikaz').selectOption('chart');
    await view.getByLabel('Izračun').click();
    await page.getByRole('option', { name: 'Prosjek', exact: true }).click();
    await view.getByLabel('Oblik broja').click();
    await page.getByRole('option', { name: 'Euro (€)' }).click();
    await view.getByRole('button', { name: 'Spremi za mene' }).click();
    await expect.poll(() => personal.length).toBe(1);
    expect(personal[0]).toMatchObject({
        type: 'chart',
        group: 'type',
        chart: {
            type: 'bar',
            aggregate: 'average',
            value: 'amount',
            currency: 'EUR',
        },
    });
    expect(saved).toEqual([]);
});

test('invalid donut shares keep the signed values in the accessible table', async ({
    mount,
}) => {
    const { props } = setup();
    props.initialRows[2].fields.properties.amount = '-6';
    const view = await mount(<DatabaseWorkspace {...props} />);
    await view.getByRole('button', { name: 'Po kategoriji' }).click();
    await expect(
        view.getByText(/ne podržava negativne vrijednosti/),
    ).toBeVisible();
    await expect(
        view.getByRole('img', { name: /Prstenasti grafikon/ }),
    ).toHaveCount(0);
    await expect(
        view.getByRole('cell', { name: /[−-]6,00\s*€/ }),
    ).toBeVisible();
});
