import type { KnowledgeItem, KnowledgeSave } from '@gredice/storage/knowledge';
import { expect, test } from '@playwright/experimental-ct-react';
import { SocialPlannerWorkspace } from './SocialPlannerWorkspace';
import type { PlannerPost } from './socialPlannerModel';

const sample: KnowledgeItem = {
    kind: 'social',
    id: 'example',
    sectionId: 'marketing',
    version: 7,
    parentId: null,
    position: 0,
    title: 'Čili',
    body: 'Privatne bilješke',
    tags: [],
    trashedAt: null,
    updatedAt: new Date(),
    updatedBy: 'editor',
    fields: {
        status: 'review',
        plannedDate: '2026-03-27',
        channels: ['Instagram', 'Facebook'],
        owner: 'Ana',
        caption: 'Proljetna berba',
        properties: { 'Post name': 'Čili' },
        media: ['photo', 'logo'],
    },
};
const section = {
    id: 'marketing',
    name: 'Marketing',
    canEdit: true,
    canManage: false,
    restricted: true,
};
const file = {
    id: 'photo',
    hash: 'abc',
    sectionId: 'marketing',
    name: 'Čili.pdf',
    mime: 'application/pdf',
    size: 40,
};
const props = {
    items: [
        sample,
        {
            ...sample,
            id: 'example2',
            title: 'Objava bez datuma',
            fields: { status: 'idea' },
        },
    ],
    sections: [section],
    today: '2026-03-07',
    files: [file, { ...file, id: 'logo', name: 'Logo.pdf' }],
    async saveKnowledge(input: KnowledgeSave) {
        return { ok: true as const, item: { ...sample, ...input, version: 8 } };
    },
    async trashKnowledge() {
        return { ok: true as const, item: sample };
    },
    refresh() {},
    openComposer() {},
};

test('calendar cards name visible labels in order and show each platform once', async ({
    mount,
    page,
}) => {
    const story = {
        ...sample,
        id: 'story',
        title: 'Story · Instagram · Berba',
        fields: {
            ...sample.fields,
            channels: ['Story', 'instagram', 'Instagram'],
        },
    };
    await mount(<SocialPlannerWorkspace {...props} items={[sample, story]} />);
    const card = page.getByRole('button', { name: /^Čili/ });
    await expect(card).toHaveAccessibleName(
        'Čili Objava Za pregled Instagram, Facebook · Ana',
    );
    await expect(card).toHaveAttribute(
        'title',
        'Čili · Objava · Za pregled · Instagram, Facebook · Ana',
    );
    await expect(card.getByTitle('Instagram', { exact: true })).toBeVisible();
    await expect(card.getByTitle('Facebook', { exact: true })).toBeVisible();
    const storyCard = page.getByRole('button', { name: /^Story · Instagram/ });
    await expect(storyCard).toHaveAccessibleName(
        'Story · Instagram · Berba Story Za pregled Instagram · Ana',
    );
    await expect(
        storyCard.getByTitle('Instagram', { exact: true }),
    ).toBeVisible();
    await expect(storyCard.getByTitle('Facebook', { exact: true })).toHaveCount(
        0,
    );
});

test('calendar, agenda, board and searchable list work on desktop and phone', async ({
    mount,
    page,
}) => {
    await mount(<SocialPlannerWorkspace {...props} />);
    await expect(page.getByText('U mjesecu 1')).toBeVisible();
    await expect(page.getByRole('button', { name: /Čili/ })).toBeVisible();
    await page.getByRole('button', { name: 'Sljedeći mjesec' }).click();
    await expect(page.getByText('U mjesecu 0')).toBeVisible();
    await page.getByRole('button', { name: 'Prethodni mjesec' }).click();
    await page.setViewportSize({ width: 360, height: 740 });
    await expect(page.getByText('Slijedi ovaj mjesec')).toBeVisible();
    await page.getByRole('button', { name: 'Kalendar', exact: true }).click();
    await page.getByRole('button', { name: /27.*planova 1/ }).click();
    await expect(page.getByRole('button', { name: /Čili/ })).toBeVisible();
    await page.getByRole('button', { name: 'Dodaj plan' }).click();
    const modal = page.getByRole('dialog');
    await expect(modal.getByLabel('Planirani datum')).toHaveValue('2026-03-27');
    await modal
        .getByRole('button', { name: 'Zatvori', exact: true })
        .first()
        .click();
    await page.getByRole('tab', { name: 'Ploča' }).click();
    await expect(
        page.getByRole('heading', { name: /Za pregled · 1/ }),
    ).toBeVisible();
    await page.getByRole('tab', { name: 'Popis' }).click();
    await expect(page.getByRole('listitem')).toHaveCount(2);
    await page.getByRole('searchbox').fill('cili');
    await expect(page.getByRole('listitem')).toHaveCount(1);
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
});

test('empty months keep the Croatian month controls and return to today without suggesting another month', async ({
    mount,
    page,
}) => {
    await mount(<SocialPlannerWorkspace {...props} today="2026-12-17" />);
    const month = page.getByRole('combobox', { name: 'Mjesec' });
    const year = page.getByRole('combobox', { name: 'Godina' });
    await expect(page.getByText('U mjesecu 0')).toBeVisible();
    await expect(
        page.getByRole('button', { name: /Prikaži planove za/ }),
    ).toHaveCount(0);
    await expect(month.locator('option:checked')).toHaveText('prosinac');
    await page.getByRole('button', { name: 'Sljedeći mjesec' }).click();
    await expect(month.locator('option:checked')).toHaveText('siječanj');
    await expect(year).toHaveValue('2027');
    await year.selectOption('2026');
    await month.selectOption('2026-03');
    await expect(page.getByText('U mjesecu 1')).toBeVisible();
    await expect(page.getByRole('button', { name: /Čili/ })).toBeVisible();
    await page.getByRole('button', { name: 'Danas', exact: true }).click();
    await expect(month).toHaveValue('2026-12');
});

test('the compact toolbar labels its icons and opens phone filters', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await mount(<SocialPlannerWorkspace {...props} />);
    await expect(page.getByText(/^Ukupno /)).toHaveCount(0);
    await expect(page.getByText(/Promjena statusa ili datuma/)).toHaveCount(0);
    await expect(
        page.getByRole('heading', { name: 'Planer objava' }),
    ).toHaveClass('sr-only');
    for (const name of ['Raspored', 'Popis', 'Ploča']) {
        await expect(
            page.getByRole('tab', { name }).locator('svg'),
        ).toBeVisible();
    }
    const filters = page.getByRole('button', { name: 'Filtri', exact: true });
    await expect(filters).toHaveText('');
    await expect(filters.locator('svg')).toBeVisible();
    await filters.click();
    const sheet = page.getByRole('dialog', { name: 'Filtri' });
    await sheet.getByRole('button', { name: 'Prikaži', exact: true }).click();
    await expect(sheet).toHaveCount(0);
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
});

test('editing channels and media changes the versioned plan without a handoff', async ({
    mount,
    page,
}) => {
    const saved: KnowledgeSave[] = [];
    const routes: string[] = [];
    await mount(
        <SocialPlannerWorkspace
            {...props}
            openComposer={(url) => routes.push(url)}
            saveKnowledge={async (input) => {
                saved.push(input);
                return props.saveKnowledge(input);
            }}
        />,
    );
    await page.getByRole('button', { name: /Čili/ }).click();
    const modal = page.getByRole('dialog');
    await modal.getByLabel('Zadužena osoba').fill('Iva');
    await modal.getByRole('checkbox', { name: 'Instagram' }).click();
    await modal.getByRole('button', { name: 'Pomakni prilog 2 gore' }).click();
    await modal.getByRole('button', { name: 'Dodaj kontrolni popis' }).click();
    await modal.getByRole('button', { name: 'Spremi plan' }).click();
    await expect(modal).toHaveCount(0);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
        id: sample.id,
        version: 7,
        fields: {
            ...sample.fields,
            channels: ['Facebook'],
            owner: 'Iva',
            media: ['logo', 'photo'],
        },
    });
    expect(saved[0].body).toContain('- [ ] Logo');
    expect(routes).toEqual([]);
});

test('handoff waits for a successful save and navigates with IDs only', async ({
    mount,
    page,
}) => {
    const routes: string[] = [];
    let attempts = 0;
    await mount(
        <SocialPlannerWorkspace
            {...props}
            openComposer={(url) => routes.push(url)}
            saveKnowledge={async (input) => {
                if (attempts++ === 0)
                    return { ok: false, error: 'Neuspjela izmjena.' };
                return props.saveKnowledge(input);
            }}
        />,
    );
    await page.getByRole('button', { name: /Čili/ }).click();
    const modal = page.getByRole('dialog');
    const button = modal.getByRole('button', { name: 'Pripremi za Instagram' });
    await button.click();
    await expect(modal.getByRole('alert')).toHaveText('Neuspjela izmjena.');
    expect(routes).toEqual([]);
    await button.click();
    await expect
        .poll(() => routes)
        .toEqual([
            '/admin/social-publishing?plan=example&channel=instagram&version=8',
        ]);
});

test('a saved plan can open all supported channels together on a phone', async ({
    mount,
    page,
}) => {
    const routes: string[] = [];
    await page.setViewportSize({ width: 360, height: 740 });
    await mount(
        <SocialPlannerWorkspace
            {...props}
            openComposer={(url) => routes.push(url)}
        />,
    );
    await page.getByRole('tab', { name: 'Popis' }).click();
    await page
        .getByRole('tabpanel', { name: 'Popis' })
        .getByRole('button', { name: /Čili/ })
        .click();
    const modal = page.getByRole('dialog');
    const all = modal.getByRole('button', {
        name: /Pripremi za sve podržane kanale/,
    });
    await expect(modal.getByRole('checkbox', { name: 'Story' })).toHaveCount(0);
    await modal.getByRole('button', { name: 'Story', exact: true }).click();
    await modal.getByRole('checkbox', { name: 'TikTok' }).click();
    expect(
        await modal.evaluate(
            (element) => element.scrollWidth - element.clientWidth,
        ),
    ).toBeLessThanOrEqual(1);
    await expect(modal.getByText('Preskočeni kanali · TikTok')).toBeVisible();
    await expect(
        modal.getByRole('button', { name: 'Pripremi za TikTok' }),
    ).toHaveCount(0);
    await expect(all).toContainText('(2)');
    const facebook = modal.getByRole('checkbox', { name: 'Facebook' });
    await facebook.click();
    await expect(all).toHaveCount(0);
    await facebook.click();
    const caption = modal.getByLabel('Tekst za objavu');
    await caption.fill('/api/knowledge/files/photo');
    await expect(all).toHaveCount(0);
    await caption.fill('Jutarnja berba');
    await all.click();
    await expect
        .poll(() => routes)
        .toEqual([
            '/admin/social-publishing?plan=example&channel=all&version=8',
        ]);
});

test('format badges, filters and handoff preserve imported Story plans and content type', async ({
    page,
    mount,
}) => {
    await page.setViewportSize({ width: 820, height: 900 });
    const routes: string[] = [];
    const saves: KnowledgeSave[] = [];
    const legacy = {
        ...sample,
        fields: {
            ...sample.fields,
            channels: ['Story', 'TikTok', 'Lokalni portal'],
            contentType: 'Video o berbi',
        },
    };
    await mount(
        <SocialPlannerWorkspace
            {...props}
            items={[legacy, props.items[1]]}
            openComposer={(url) => routes.push(url)}
            saveKnowledge={async (input) => {
                saves.push(input);
                return props.saveKnowledge(input);
            }}
        />,
    );
    const plan = (name: string) =>
        page
            .getByRole('tabpanel', { name })
            .getByRole('button', { name: /Čili/ });
    await expect(
        plan('Kalendar').getByText('Story', { exact: true }),
    ).toBeVisible();
    await page.getByRole('tab', { name: 'Popis' }).click();
    await expect(
        plan('Popis').getByText('Story', { exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Filtri', exact: true }).click();
    await page.getByRole('combobox', { name: 'Format', exact: true }).click();
    await page.getByRole('option', { name: 'Story' }).click();
    await expect(page.getByRole('listitem')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Filtri · 1' })).toHaveText(
        '',
    );
    await page.getByRole('tab', { name: 'Ploča' }).click();
    await expect(
        plan('Ploča').getByText('Story', { exact: true }),
    ).toBeVisible();
    await plan('Ploča').click();
    const modal = page.getByRole('dialog');
    await expect(
        modal.getByRole('button', { name: 'Story', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
        modal.getByRole('button', { name: /Pripremi za/ }),
    ).toHaveCount(0);
    await expect(
        modal.getByText('Preskočeni kanali · TikTok, Lokalni portal'),
    ).toBeVisible();
    await modal.getByRole('checkbox', { name: 'Instagram' }).click();
    await modal.getByRole('button', { name: 'Oboje' }).click();
    await expect(modal.getByText('Samo objava · TikTok')).toBeVisible();
    await expect(
        modal.getByText('Preskočeni kanali · Lokalni portal'),
    ).toBeVisible();
    await modal
        .getByRole('button', { name: /Pripremi za sve podržane kanale/ })
        .click();
    await expect
        .poll(() => routes)
        .toEqual([
            '/admin/social-publishing?plan=example&channel=all&version=8',
        ]);
    expect(saves[0].fields).toEqual({
        ...legacy.fields,
        channels: ['TikTok', 'Lokalni portal', 'Instagram'],
        publishingFormat: 'both',
    });
});

test('read-only sections do not offer writes or a composer handoff', async ({
    mount,
    page,
}) => {
    await mount(
        <SocialPlannerWorkspace
            {...props}
            sections={[{ ...section, canEdit: false }]}
        />,
    );
    await expect(page.getByRole('button', { name: 'Novi plan' })).toHaveCount(
        0,
    );
    await page.getByRole('button', { name: /Čili/ }).click();
    const modal = page.getByRole('dialog');
    await expect(modal.getByLabel('Naziv plana')).toBeDisabled();
    await expect(
        modal.getByRole('button', { name: 'Story', exact: true }),
    ).toBeDisabled();
    await expect(
        modal.getByRole('button', { name: /Pripremi za|Spremi plan|U smeće/ }),
    ).toHaveCount(0);
});

test('dragging a plan updates only its date or editorial status', async ({
    mount,
    page,
}) => {
    const saved: KnowledgeSave[] = [];
    const routes: string[] = [];
    await mount(
        <SocialPlannerWorkspace
            {...props}
            openComposer={(url) => routes.push(url)}
            saveKnowledge={async (input) => {
                saved.push(input);
                return props.saveKnowledge(input);
            }}
        />,
    );
    const plan = page.getByRole('button', { name: /Čili/ });
    await plan.dragTo(page.getByRole('button', { name: /Dodaj plan – 26/ }));
    await expect.poll(() => saved.length).toBe(1);
    expect(saved[0]).toMatchObject({
        id: sample.id,
        version: 7,
        fields: { ...sample.fields, plannedDate: '2026-03-26' },
    });
    await page.getByRole('tab', { name: 'Ploča' }).click();
    await page
        .getByRole('region', { name: 'Za pregled' })
        .getByRole('button', { name: /Čili/ })
        .dragTo(page.getByRole('region', { name: 'Objavljeno' }));
    await expect.poll(() => saved.length).toBe(2);
    expect(saved[1]).toMatchObject({
        id: sample.id,
        version: 7,
        fields: { ...sample.fields, status: 'published' },
    });
    expect(routes).toEqual([]);
});

test('a private upload is scoped to the chosen section and kept in order', async ({
    mount,
    page,
}) => {
    const saved: KnowledgeSave[] = [];
    const uploads: string[] = [];
    await page.route('**/api/knowledge/files', async (route) => {
        uploads.push(route.request().postData() ?? '');
        await route.fulfill({
            status: 201,
            json: { file: { ...file, id: 'flyer', name: 'Flyer.pdf' } },
        });
    });
    await mount(
        <SocialPlannerWorkspace
            {...props}
            saveKnowledge={async (input) => {
                saved.push(input);
                return props.saveKnowledge(input);
            }}
        />,
    );
    await page.getByRole('button', { name: /Čili/ }).click();
    const modal = page.getByRole('dialog');
    await modal.getByLabel('Učitaj datoteke do 4 MB').setInputFiles({
        name: 'Flyer.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('attachment'),
    });
    await expect(
        modal.getByRole('link', { name: 'Flyer.pdf' }),
    ).toHaveAttribute('href', '/api/knowledge/files/flyer');
    await modal.getByRole('button', { name: 'Spremi plan' }).click();
    await expect(modal).toHaveCount(0);
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toContain('marketing');
    expect(saved[0].fields.media).toEqual(['photo', 'logo', 'flyer']);
});

test('quick capture and inline updates preserve private editorial details and do not open the composer', async ({
    mount,
    page,
}) => {
    const saves: KnowledgeSave[] = [];
    const routes: string[] = [];
    await mount(
        <SocialPlannerWorkspace
            {...props}
            scoped
            openComposer={(url) => routes.push(url)}
            saveKnowledge={async (input) => {
                saves.push(input);
                return props.saveKnowledge(input);
            }}
        />,
    );
    await page.getByRole('tab', { name: 'Ploča' }).click();
    const input = page.getByLabel('Brzo dodaj plan – Skica');
    await input.fill('Salata');
    await input.press('Enter');
    await expect(input).toHaveValue('');
    expect(saves[0]).toMatchObject({
        title: 'Salata',
        sectionId: 'marketing',
        fields: { status: 'draft' },
    });
    const card = page.getByRole('listitem', { name: 'Čili' });
    await expect(
        card.getByRole('link', { name: /Otvori dokument/ }),
    ).toHaveAttribute('href', '/admin/knowledge/example');
    await card.getByRole('button', { name: 'Uredi svojstva' }).click();
    await card.getByLabel('Planirani datum').fill('2026-04-04');
    await card.getByRole('button', { name: 'Spremi svojstva' }).click();
    await expect(card.getByRole('form')).toHaveCount(0);
    expect(saves[1]).toMatchObject({
        id: sample.id,
        version: 7,
        body: sample.body,
        fields: { ...sample.fields, plannedDate: '2026-04-04' },
    });
    await card.getByRole('combobox').selectOption('published');
    await expect.poll(() => saves.length).toBe(3);
    expect(saves[2].fields.status).toBe('published');
    expect(routes).toEqual([]);
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('quick capture requires an explicit destination across writable sections and retains failed input', async ({
    mount,
    page,
}) => {
    const saves: KnowledgeSave[] = [];
    await mount(
        <SocialPlannerWorkspace
            {...props}
            sections={[
                section,
                { ...section, id: 'private', name: 'Privatno' },
                {
                    ...section,
                    id: 'read-only',
                    name: 'Čitanje',
                    canEdit: false,
                },
            ]}
            saveKnowledge={async (input) => {
                saves.push(input);
                return { ok: false, error: 'Neuspjela izmjena.' };
            }}
        />,
    );
    await page.getByRole('tab', { name: 'Ploča' }).click();
    const column = page.getByRole('region', { name: 'Skica' });
    const capture = column.getByRole('textbox');
    await capture.fill('Salata');
    await expect(
        column.getByRole('button', { name: 'Dodaj', exact: true }),
    ).toBeDisabled();
    const destination = column.getByRole('combobox');
    await expect(
        destination.getByRole('option', { name: 'Čitanje' }),
    ).toHaveCount(0);
    await destination.selectOption('private');
    await capture.press('Enter');
    await expect(page.getByRole('alert')).toHaveText('Neuspjela izmjena.');
    await expect(capture).toHaveValue('Salata');
    expect(saves).toHaveLength(1);
    expect(saves[0]).toMatchObject({
        title: 'Salata',
        sectionId: 'private',
        fields: { status: 'draft' },
    });
});

test('planner recalls month, selected view and editorial status without retaining searches or people', async ({
    mount,
    page,
}) => {
    const workspace = await mount(
        <SocialPlannerWorkspace {...props} preferenceScope="editor" />,
    );
    await page.getByRole('button', { name: 'Sljedeći mjesec' }).click();
    await page.getByRole('tab', { name: 'Ploča' }).click();
    await page.getByRole('button', { name: 'Filtri', exact: true }).click();
    await page.getByRole('combobox', { name: 'Status', exact: true }).click();
    await page
        .getByRole('listbox')
        .getByRole('option', { name: 'Za pregled' })
        .click();
    await page.getByRole('searchbox').fill('Čili');
    await page.getByRole('combobox', { name: 'Zaduženje' }).click();
    await page.getByRole('option', { name: 'Ana' }).click();
    const settings = await page.evaluate(() =>
        localStorage.getItem('gredice:social:editor'),
    );
    expect(settings).not.toContain('Čili');
    expect(settings).not.toContain('Ana');
    expect(JSON.parse(settings ?? '{}')).toMatchObject({
        view: 'board',
        month: '2026-04',
        filters: { status: 'review' },
    });
    await workspace.unmount();
    await mount(<SocialPlannerWorkspace {...props} preferenceScope="editor" />);
    await expect(page.getByRole('tab', { name: 'Ploča' })).toHaveAttribute(
        'aria-selected',
        'true',
    );
    await expect(
        page.getByRole('button', { name: 'Ukloni filtar · Status' }),
    ).toBeVisible();
    await expect(page.getByRole('searchbox')).toHaveValue('');
    await page.getByRole('tab', { name: 'Kalendar' }).click();
    await expect(page.getByLabel('Mjesec', { exact: true })).toHaveValue(
        '2026-04',
    );
});

test('phone agenda opens on today and offers review directly from the lane selector', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const rows = [
        ...props.items,
        {
            ...sample,
            id: 'today',
            title: 'Danas beremo',
            fields: { ...sample.fields, plannedDate: props.today },
        },
    ];
    await mount(<SocialPlannerWorkspace {...props} items={rows} />);
    await expect(
        page.getByRole('button', { name: /Danas beremo/ }),
    ).toBeInViewport();
    await expect(page.getByRole('button', { name: /Čili/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /planova 1/ })).toHaveCount(
        0,
    );
    await page.getByRole('tab', { name: 'Ploča' }).click();
    await page.getByLabel('Stupac ploče').selectOption('review');
    await expect(
        page.getByRole('region', { name: 'Za pregled' }),
    ).toBeInViewport({ ratio: 0.75 });
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
});

test('the main planner opens the publishing composer directly and schedules from desktop and phone dates', async ({
    mount,
    page,
}) => {
    await page.clock.setFixedTime(new Date('2026-03-07T08:30:00Z'));
    const attempts: string[] = [];
    await mount(
        <SocialPlannerWorkspace
            {...props}
            publishing={{
                counts: { queue: 0, failed: 0 },
                accounts: [
                    {
                        id: 1,
                        provider: 'facebook',
                        providerAccountKey: 'gredice',
                        label: 'Gredice',
                        handle: null,
                        status: 'active',
                        defaultDestination: '12345',
                        allowedDestinations: null,
                    },
                ],
                posts: [],
                async publishAction() {
                    attempts.push('publish');
                    return { ok: true, message: 'Objava je zakazana.' };
                },
            }}
            saveKnowledge={async (input) => {
                attempts.push('save');
                return props.saveKnowledge(input);
            }}
        />,
    );
    await expect(page.getByRole('button', { name: 'Novi plan' })).toHaveCount(
        0,
    );
    await page.getByRole('button', { name: 'Nova objava' }).click();
    const modal = page.getByRole('dialog');
    await expect(modal.getByLabel('Sadržaj objave')).toHaveValue('');
    await expect(modal.getByLabel('Naziv plana')).toHaveCount(0);
    await expect(
        modal.getByRole('button', { name: 'Dodaj u red' }),
    ).toBeVisible();
    await modal.getByRole('button', { name: 'Odustani' }).click();
    await expect(
        page.getByRole('button', { name: /Zakaži objavu – 6\./ }),
    ).toHaveCount(0);
    const emptyDay = page.getByRole('button', { name: /Zakaži objavu – 8\./ });
    await emptyDay.press('Enter');
    await expect(modal.getByLabel('Zakazano vrijeme (lokalno)')).toBeVisible();
    await modal.getByRole('button', { name: 'Odustani' }).click();
    const plannedDay = page.getByRole('button', { name: /Zakaži objavu – 27/ });
    await expect(plannedDay.getByText('Zakaži')).toBeVisible();
    await plannedDay.click();
    const time = modal.getByLabel('Zakazano vrijeme (lokalno)');
    await expect(time).toHaveValue(
        await page.evaluate(() => {
            const d = new Date('2026-03-27T10:00:00Z');
            return new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
                .toISOString()
                .slice(0, 16);
        }),
    );
    await modal.getByRole('button', { name: 'Odustani' }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page
        .getByRole('button', { name: 'Zakaži objavu', exact: true })
        .click();
    await expect(time).toBeVisible();
    expect(attempts).toEqual([]);
    await modal.getByLabel('Sadržaj objave').fill('Jutarnja berba');
    await modal.getByRole('button', { name: 'Zakaži', exact: true }).click();
    await expect(modal).toHaveCount(0);
    await expect(page.getByText('Objava je zakazana.')).toBeVisible();
    expect(attempts).toEqual(['publish']);
});

test('app posts are linked and read-only in calendar, agenda, list and board', async ({
    mount,
    page,
}) => {
    await mount(
        <SocialPlannerWorkspace
            {...props}
            publishing={{
                counts: { queue: 0, failed: 0 },
                accounts: [],
                posts: [
                    {
                        kind: 'post',
                        provider: 'instagram',
                        id: 'post-17',
                        postId: 17,
                        groupId: 17,
                        title: 'Jutarnja berba',
                        time: '19:41',
                        fields: {
                            status: 'published',
                            plannedDate: props.today,
                            channels: ['Instagram'],
                            publishingFormat: 'story',
                        },
                    },
                    {
                        kind: 'post',
                        provider: 'tiktok',
                        id: 'post-18',
                        postId: 18,
                        groupId: 18,
                        title: 'Jutarnja berba',
                        time: '19:41',
                        fields: {
                            status: 'submitted',
                            plannedDate: props.today,
                            channels: ['TikTok'],
                            publishingFormat: 'feed',
                        },
                    },
                ],
                async publishAction() {
                    throw new Error('Unexpected publication');
                },
            }}
        />,
    );
    await expect(page.getByText('U mjesecu 3')).toBeVisible();
    await expect(
        page.getByText('Termini su prikazani po zagrebačkom vremenu.'),
    ).toHaveCount(0);
    const sent = page.getByRole('link', { name: /Instagram.*Jutarnja berba/ });
    await expect(sent).toHaveAttribute(
        'href',
        '/admin/social-publishing?view=all&post=17#post-17',
    );
    await expect(sent).toHaveAttribute('draggable', 'false');
    await expect(sent).toContainText('Story');
    await expect(sent).toContainText('Objavljeno');
    const second = page.getByRole('link', { name: /TikTok.*Jutarnja berba/ });
    await expect(second).toContainText('Čeka potvrdu');
    const placeholder = page.getByRole('button', {
        name: /Zakaži objavu – 7\./,
    });
    await expect(placeholder).toBeVisible();
    expect((await placeholder.boundingBox())?.y).toBeGreaterThan(
        (await second.boundingBox())?.y ?? Infinity,
    );
    await expect(second).toHaveAttribute(
        'href',
        '/admin/social-publishing?view=all&post=18#post-18',
    );
    await page.setViewportSize({ width: 360, height: 740 });
    await expect(sent).toBeVisible();
    await expect(sent).toContainText('19:41');
    await page.getByRole('tab', { name: 'Popis' }).click();
    await expect(page.getByRole('listitem')).toHaveCount(4);
    await page.getByRole('searchbox').fill('berba');
    await expect(page.getByRole('listitem')).toHaveCount(3);
    const row = page
        .getByRole('listitem', { name: 'Jutarnja berba' })
        .filter({ has: sent });
    await expect(row.getByRole('link')).toHaveCount(1);
    await expect(row.getByRole('button')).toHaveCount(0);
    await expect(row.getByRole('combobox')).toHaveCount(0);
    await page.getByRole('tab', { name: 'Ploča' }).click();
    await expect(
        page.getByRole('heading', { name: 'Objavljeno · 1' }),
    ).toBeVisible();
    const pending = page.getByRole('region', { name: 'Čeka potvrdu' });
    await expect(pending.getByRole('textbox')).toHaveCount(0);
    await expect(pending.getByRole('link')).toContainText('Jutarnja berba');
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
});

test('cross-platform calendar cards keep each delivery accessible after filtering and on phones', async ({
    mount,
    page,
}) => {
    const title = 'Jutarnja berba';
    function post(
        postId: number,
        provider: PlannerPost['provider'],
        channel: string,
        time: string,
        status = 'published',
    ): PlannerPost {
        return {
            kind: 'post',
            id: `post-${postId}`,
            postId,
            groupId: 17,
            provider,
            title,
            time,
            fields: {
                plannedDate: props.today,
                publishingFormat: 'feed',
                channels: [channel],
                status,
            },
        };
    }
    await mount(
        <SocialPlannerWorkspace
            {...props}
            items={[]}
            publishing={{
                counts: { queue: 0, failed: 0 },
                accounts: [],
                posts: [
                    post(17, 'instagram', 'Instagram', '19:41'),
                    post(18, 'tiktok', 'TikTok', '19:43'),
                    post(19, 'threads', 'Threads', '20:36', 'manual'),
                    post(20, 'linkedin', 'LinkedIn', '21:00', 'manual'),
                    post(
                        21,
                        'google_business',
                        'Google Business',
                        '21:10',
                        'manual',
                    ),
                ],
                async publishAction() {
                    throw new Error('Unexpected publication');
                },
            }}
        />,
    );
    const group = page.getByRole('article', { name: title });
    await expect(page.getByText('U mjesecu 1')).toBeVisible();
    for (const width of [1280, 720, 320]) {
        await page.setViewportSize({ width, height: 800 });
        await expect(group.getByText(title, { exact: true })).toBeVisible();
        await expect(group.getByRole('link')).toHaveCount(5);
        await expect(group.getByRole('button')).toHaveCount(0);
        const links = group.getByRole('link');
        for (const [index, name] of [
            'Instagram 19:41 Objavljeno',
            'TikTok 19:43 Objavljeno',
            'Threads 20:36 Provjeri na platformi',
            'LinkedIn 21:00 Provjeri na platformi',
            'Google Business 21:10 Provjeri na platformi',
        ].entries()) {
            await expect(links.nth(index)).toHaveAccessibleName(
                `${name} – Objava · ${title}`,
            );
        }
        const link = group.getByRole('link', { name: /^Threads / });
        await expect(link).toHaveAttribute(
            'href',
            '/admin/social-publishing?view=all&post=19#post-19',
        );
        await expect(link).toHaveAttribute('draggable', 'false');
        await expect(link).toContainText('Provjeri na platformi');
        expect(
            await group.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('button', { name: 'Filtri', exact: true }).click();
    await page.getByRole('combobox', { name: 'Status', exact: true }).click();
    await page.getByRole('option', { name: 'Objavljeno' }).click();
    await expect(group.getByRole('link')).toHaveCount(2);
    await expect(group.getByText('Objavljeno', { exact: true })).toHaveCount(1);
    await expect(
        group.getByRole('link', {
            name: 'Instagram 19:41 – Objavljeno – Objava · Jutarnja berba',
            exact: true,
        }),
    ).toHaveAttribute(
        'href',
        '/admin/social-publishing?view=all&post=17#post-17',
    );
    await page.getByRole('combobox', { name: 'Kanal', exact: true }).click();
    await page.getByRole('option', { name: 'TikTok' }).click();
    await expect(group).toHaveCount(0);
    await expect(
        page.getByRole('link', { name: /TikTok.*19:43.*Jutarnja berba/ }),
    ).toHaveAttribute(
        'href',
        '/admin/social-publishing?view=all&post=18#post-18',
    );
});
