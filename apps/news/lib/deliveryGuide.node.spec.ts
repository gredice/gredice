import assert from 'node:assert/strict';
import test from 'node:test';
import type { SectionData } from '@gredice/ui/cms';
import { deliveryGuideSections } from './deliveryGuide.ts';

const slug = 'novosti/povrtna-kosarica-ili-vlastita-gredica';
const intro = {
    component: 'TextBlock',
    header: 'Usporedba',
    ctas: [{ href: '/dostava', label: 'Dostava' }],
};
const comparison = { component: 'MarkdownBlock', markdown: '## Razlike' };
const checklist = {
    component: 'Feature1',
    header: 'Što provjeriti',
    features: [{ header: 'Vrijeme do berbe' }],
};

test('the basket layout requires the original article and section order', () => {
    const sections = [intro, comparison, checklist];
    assert.equal(
        deliveryGuideSections('novosti/drugi-vodic', sections),
        undefined,
    );
    assert.deepEqual(deliveryGuideSections(slug, sections), {
        kind: 'basket',
        intro,
        markdown: comparison.markdown,
        checklist,
    });
});

test('unsupported edits use the complete CMS renderer', () => {
    for (const sections of [
        [intro, comparison],
        [intro, comparison, checklist, { component: 'Faq1' }],
        [intro, checklist, comparison],
        [
            intro,
            comparison,
            {
                ...checklist,
                features: [{ header: 'Berba', assetUrl: '/berba.jpg' }],
            },
        ],
    ]) {
        assert.equal(deliveryGuideSections(slug, sections), undefined);
    }
});

const priceSlug = 'novosti/koliko-kosta-dostava-povrca-u-zagrebu';
const harvestSlug =
    'novosti/dostava-povrca-u-zagrebu-kako-funkcioniraju-gredice';
const prices = {
    component: 'DataTable',
    header: 'Dostava',
    features: [{ header: 'Zagreb', tagline: '0 €', description: 'Na adresu' }],
};
const faq = {
    component: 'Faq1',
    header: 'Pitanja',
    features: [{ header: 'Gdje?', description: 'U aplikaciji.' }],
};
const steps = {
    component: 'StepList',
    header: 'Koraci',
    features: [{ header: 'Odaberi biljke' }],
};
const action = { ...intro, component: 'CtaBand' };

test('delivery layouts keep CMS prices, questions, steps and actions', () => {
    assert.deepEqual(
        deliveryGuideSections(priceSlug, [intro, prices, comparison, faq]),
        {
            kind: 'price',
            intro,
            prices,
            markdown: comparison.markdown,
            faq,
        },
    );
    assert.deepEqual(
        deliveryGuideSections(harvestSlug, [intro, steps, comparison, action]),
        {
            kind: 'harvest',
            intro,
            steps,
            markdown: comparison.markdown,
            action,
        },
    );
});

test('delivery guides defer new content and layout overrides to the CMS renderer', () => {
    for (const sections of [
        [intro, prices, comparison, faq, action],
        [intro, comparison, prices, faq],
        [intro, steps, comparison, action],
        [intro, prices, { ...comparison, ctas: intro.ctas }, faq],
        [
            intro,
            { ...prices, features: [{ header: 'Zagreb' }] },
            comparison,
            faq,
        ],
        [intro, prices, comparison, { ...faq, features: [intro] }],
    ]) {
        assert.equal(deliveryGuideSections(priceSlug, sections), undefined);
    }
    for (const sections of [
        [intro, steps, comparison],
        [intro, { ...steps, features: [] }, comparison, action],
        [intro, steps, comparison, { ...action, assetUrl: '/foto.jpg' }],
        [intro, steps, comparison, { ...action, renderMode: 'container' }],
    ] satisfies SectionData[][]) {
        assert.equal(deliveryGuideSections(harvestSlug, sections), undefined);
    }
});
