import assert from 'node:assert/strict';
import test from 'node:test';
import { type Quote, readColumns, remarkColumns } from './knowledgeColumns';
import {
    adminKnowledgePath,
    ancestors,
    checkedBody,
    fileUrl,
    imageSource,
    inlineImage,
    knowledgeLink,
    parentOptions,
    type Summary,
    safeRelatedPath,
} from './knowledgeModel';
import { blankKnowledgePage, newKnowledgePage } from './knowledgeNewPage';

function row(id: string, parentId: string | null): Summary {
    return {
        id,
        parentId,
        kind: 'page',
        version: 1,
        title: id,
        sectionId: 'test',
        tags: [],
        position: 0,
        updatedAt: new Date(),
        trashedAt: null,
    };
}
test('only full top-level column layouts consume marker paragraphs', () => {
    function paragraph(value: string): Quote['children'][number] {
        return { type: 'paragraph', children: [{ type: 'text', value }] };
    }
    const start = paragraph(':::columns');
    const separator = paragraph(':::column');
    const code = { type: 'code', value: ':::column' } as const;
    const list: Quote['children'][number] = {
        type: 'list',
        children: [{ type: 'listItem', children: [separator] }],
    };
    const quote: Quote = {
        type: 'blockquote',
        children: [
            start,
            code,
            list,
            separator,
            paragraph('Razvoj'),
            separator,
        ],
    };
    assert.deepEqual(readColumns(quote), [
        [code, list],
        [paragraph('Razvoj')],
        [],
    ]);
    for (const children of [
        [start],
        [start, code, list],
        [separator, start],
        [start, separator, separator, separator],
    ]) {
        assert.equal(readColumns({ type: 'blockquote', children }), undefined);
    }
    const nested: Quote = { type: 'blockquote', children: [quote] };
    remarkColumns()({ type: 'root', children: [nested] });
    assert.equal(quote.data, undefined);
    assert.equal(nested.data, undefined);
});
test('paths stay ordered and page moves exclude the entire subtree', () => {
    const rows = [row('c', 'b'), row('a', null), row('b', 'a'), row('d', null)];
    assert.deepEqual(
        ancestors(rows, 'c').map((p) => p.id),
        ['a', 'b', 'c'],
    );
    assert.deepEqual(
        parentOptions(rows, 'b').map((p) => p.id),
        ['a', 'd'],
    );
    assert.equal(ancestors([row('a', 'b'), row('b', 'a')], 'a').length, 2);
});
test('only private images are rendered inline, and attachment names stay inside link labels', () => {
    const path = fileUrl('ac143cf1-7a95-45d7-89fa-01178653c001');
    assert.equal(imageSource(path), path);
    for (const src of [
        null,
        '//other.example/file',
        'https://other.example/image.png',
        `${path}/other`,
        'javascript:alert(1)',
    ])
        assert.equal(imageSource(src), undefined);
    assert.ok(inlineImage('image/png'));
    assert.equal(inlineImage('image/svg+xml'), false);
    assert.equal(knowledgeLink('a](b)[c', path, true), `![a (b) c](${path})`);
});
test('related links keep application records local', () => {
    assert.equal(
        safeRelatedPath('/admin/raised-beds/34'),
        '/admin/raised-beds/34',
    );
    for (const url of [
        '//example.com',
        '/admin/../../other',
        '/admin/x)[](/elsewhere',
        '/admin/x?y=z',
        ['test'],
    ])
        assert.equal(safeRelatedPath(url), '');
});

test('shared Knowledge links keep the same destination in the admin sidebar', () => {
    const id = 'ac143cf1-7a95-45d7-89fa-01178653c001';
    assert.equal(adminKnowledgePath({}), '/admin/knowledge');
    assert.equal(
        adminKnowledgePath({ view: 'inbox', section: id }),
        `/admin/knowledge?view=inbox&section=${id}`,
    );
    assert.equal(adminKnowledgePath({}, id), `/admin/knowledge/${id}`);
    const target = adminKnowledgePath(
        {
            dbView: 'Berba & plan #2',
            mention: 'me',
            edit: ['1', ''],
            missing: undefined,
        },
        id,
    );
    assert.ok(target);
    const url = new URL(target, 'https://example.test');
    assert.equal(url.pathname, `/admin/knowledge/${id}`);
    assert.equal(url.hash, '');
    assert.deepEqual(
        [...url.searchParams],
        [
            ['dbView', 'Berba & plan #2'],
            ['mention', 'me'],
            ['edit', '1'],
            ['edit', ''],
        ],
    );
    for (const invalid of ['', '..', '../settings', 'x?a=b', `${id}#fragment`])
        assert.equal(adminKnowledgePath({}, invalid), null);
});

test('new page routes preserve hierarchy and related records only in writable spaces', () => {
    const section = {
        id: 'test',
        name: 'Upute',
        canEdit: true,
        canManage: false,
        restricted: true,
    };
    const parent = row('seed', null);
    const url = new URL(
        newKnowledgePage({
            sectionId: section.id,
            base: '/admin/knowledge',
            parentId: parent.id,
            related: '/admin/raised-beds/34',
        }),
        'https://example.test',
    );
    const id = url.pathname.split('/').pop();
    assert.ok(id);
    assert.equal(url.pathname, `/admin/knowledge/${id}`);
    const query = Object.fromEntries(url.searchParams);
    const detail = blankKnowledgePage(id, query, [section], [parent]);
    assert.equal(detail?.item.version, 0);
    assert.equal(detail?.item.title, '');
    assert.equal(detail?.item.parentId, parent.id);
    assert.equal(detail?.item.body, '[Povezani zapis](/admin/raised-beds/34)');
    assert.equal(
        blankKnowledgePage(
            id,
            query,
            [{ ...section, canEdit: false }],
            [parent],
        ),
        null,
    );
    assert.equal(
        blankKnowledgePage(
            id,
            query,
            [section],
            [{ ...parent, sectionId: 'other' }],
        ),
        null,
    );
    assert.equal(blankKnowledgePage(id, query, [section], []), null);
    assert.equal(
        blankKnowledgePage(
            id,
            { ...query, new: undefined },
            [section],
            [parent],
        ),
        null,
    );
    assert.equal(blankKnowledgePage('bad', query, [section], [parent]), null);
});

test('a nested checkbox changes only its own marker', () => {
    const body = '- [ ] prvo\n  - [x] drugo\n  - [ ] treće';
    assert.equal(
        checkedBody(body, body.indexOf('- [x]'), false),
        body.replace('[x]', '[ ]'),
    );
    assert.equal(checkedBody(body, 0, true), body.replace('[ ]', '[x]'));
    assert.equal(checkedBody(body, 1, true), body);
    assert.equal(checkedBody(body, NaN, true), body);
});
