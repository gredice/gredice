import assert from 'node:assert/strict';
import test from 'node:test';
import {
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
