import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sectionWithItemIds } from './cmsPageSectionItemIds';

test('every item without an id gets one, also inside of other items', () => {
    const footer = {
        component: 'Footer1',
        tagline: 'Gredice',
        features: [
            { header: 'Vrt', ctas: [{ label: 'Biljke', href: '/biljke' }] },
            { header: 'Pomoć', ctas: [{ label: 'Kontakt' }, { label: 'FAQ' }] },
        ],
        ctas: [{ label: 'Instagram' }],
    };

    assert.deepEqual(sectionWithItemIds(footer), {
        component: 'Footer1',
        tagline: 'Gredice',
        features: [
            {
                id: 'features-1',
                header: 'Vrt',
                ctas: [{ id: 'ctas-1', label: 'Biljke', href: '/biljke' }],
            },
            {
                id: 'features-2',
                header: 'Pomoć',
                ctas: [
                    { id: 'ctas-1', label: 'Kontakt' },
                    { id: 'ctas-2', label: 'FAQ' },
                ],
            },
        ],
        ctas: [{ id: 'ctas-1', label: 'Instagram' }],
    });
    // The same text gives the same ids, on the server and in the browser.
    assert.deepEqual(sectionWithItemIds(footer), sectionWithItemIds(footer));
});

test('an item keeps the id it has and no id is given twice', () => {
    const { features } = sectionWithItemIds({
        component: 'Faq1',
        features: [
            { header: 'Novo' },
            { id: 'features-1', header: 'Prvo' },
            { id: 'b7d2', header: 'Drugo' },
            { id: '', header: 'Bez oznake' },
            { id: 7, header: 'Broj' },
        ],
    });

    assert.deepEqual(features, [
        { id: 'features-2', header: 'Novo' },
        { id: 'features-1', header: 'Prvo' },
        { id: 'b7d2', header: 'Drugo' },
        { id: 'features-3', header: 'Bez oznake' },
        { id: 'features-4', header: 'Broj' },
    ]);
});

test('everything else in a section stays as it is stored', () => {
    for (const section of [
        { component: 'TextBlock', header: 'Uvod' },
        { component: 'TextBlock', header: 'Uvod', ctas: 'nije popis' },
        { component: 'Faq1', features: ['nije stavka', null] },
        { component: 'NepoznatBlok', features: [{ header: 'Stavka' }] },
    ]) {
        assert.deepEqual(sectionWithItemIds(section), section);
    }
});
