import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { changelogArticle } from './changelogArticle.ts';

const entry = {
    title: 'Novi ukrasi',
    metaImageUrl: '/ukrasi.png',
    excerpt: 'Sažetak za pretragu.',
};
const cover = {
    component: 'MediaBlock',
    assetUrl: entry.metaImageUrl,
    header: entry.title,
    description: 'Pogledaj nove ukrase za vrt.',
    assetAlt: 'Snjegović u vrtu',
    tagline: 'Zima',
};
const body = {
    component: 'MarkdownBlock',
    markdown: 'Uredi [vrt](https://vrt.gredice.com/).',
};

describe('individual changelog updates', () => {
    it('uses the authored lead and image description once for a repeated CMS cover', () => {
        assert.deepEqual(changelogArticle(entry, [cover, body]), {
            intro: cover,
            lead: cover.description,
            markdown: body.markdown,
        });
    });

    it('keeps the summary for an update without body sections', () => {
        assert.deepEqual(changelogArticle(entry, []), {
            intro: undefined,
            lead: entry.excerpt,
            markdown: undefined,
        });
    });

    it('supports Markdown alone and avoids repeating its opening sentence', () => {
        const post = { ...entry, metaImageUrl: null };
        assert.equal(changelogArticle(post, [body])?.lead, entry.excerpt);
        const markdown = `${entry.excerpt}\n\n${body.markdown}`;
        assert.deepEqual(changelogArticle(post, [{ ...body, markdown }]), {
            intro: undefined,
            lead: undefined,
            markdown,
        });
    });

    it('leaves custom media, actions, layouts and additional sections to the CMS renderer', () => {
        for (const intro of [
            { ...cover, assetUrl: '/other.png' },
            { ...cover, header: 'Dodatna slika' },
            { ...cover, assetDarkUrl: '/night.png' },
            { ...cover, ctas: [{ label: 'Vrt', href: '/vrt' }] },
        ]) {
            assert.equal(changelogArticle(entry, [intro, body]), undefined);
        }
        assert.equal(changelogArticle(entry, [cover, body, body]), undefined);
        assert.equal(
            changelogArticle(entry, [{ ...body, renderMode: 'fullWidth' }]),
            undefined,
        );
    });
});
