import assert from 'node:assert/strict';
import test from 'node:test';
import { basketGuideSections } from './basketGuide.ts';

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

test('only the basket guide uses the illustrated layout with the current CMS copy', () => {
    const sections = [intro, comparison, checklist];
    assert.equal(
        basketGuideSections('novosti/drugi-vodic', sections),
        undefined,
    );
    assert.deepEqual(basketGuideSections(slug, sections), {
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
        assert.equal(basketGuideSections(slug, sections), undefined);
    }
});
