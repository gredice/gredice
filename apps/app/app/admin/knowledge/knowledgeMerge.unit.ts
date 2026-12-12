import assert from 'node:assert/strict';
import test from 'node:test';
import type { KnowledgeItem } from '@gredice/storage/knowledge';
import { mergeKnowledge } from './knowledgeMerge';
import { documentDraft } from './knowledgeModel';

const base: KnowledgeItem = {
    id: 'a',
    sectionId: 's',
    kind: 'page',
    version: 3,
    title: 'Upute',
    body: 'Prvi\n\nDrugi\n\nTreći',
    fields: {},
    tags: ['Oznaka'],
    parentId: null,
    position: 1,
    updatedAt: new Date(),
    updatedBy: 'u',
    trashedAt: null,
};
const mine = documentDraft(base);
const latest = { ...base, version: 4 };

test('independent edits combine on the latest version without changing the snapshots', () => {
    const draft = { ...mine, title: 'Novi naslov', body: 'A\n\nDrugi\n\nC' };
    const remote = {
        ...latest,
        tags: ['Sjeme'],
        body: 'Prvi\n\n**B**\n\nTreći',
        parentId: 'p',
        fields: { icon: '🌱', treeOrder: 'ab' },
    };
    const result = mergeKnowledge(base, draft, remote);
    assert.ok(result?.ready);
    assert.deepEqual(result.conflicts, []);
    assert.deepEqual(result.candidate, {
        ...documentDraft(remote),
        title: draft.title,
        body: 'A\n\n**B**\n\nC',
    });
    assert.equal(draft.version, 3);
    assert.equal(remote.title, 'Upute');
});
test('non-overlapping insertion and deletion preserve unchanged Markdown', () => {
    const draft = { ...mine, body: 'Drugi\n\nTreći' };
    const remote = {
        ...latest,
        body: `${base.body}\n\n[Stranica](/knowledge/1)`,
    };
    assert.equal(
        mergeKnowledge(base, draft, remote)?.candidate.body,
        `${draft.body}\n\n[Stranica](/knowledge/1)`,
    );
});
test('overlapping changes need individual decisions and retain unrelated remote edits', () => {
    const draft = {
        ...mine,
        title: 'Moj naslov',
        body: 'Moj prvi\n\nDrugi\n\nTreći',
        fields: { icon: '🌱' },
    };
    const remote = {
        ...latest,
        title: 'Novi',
        body: 'Njihov prvi\n\nDrugi\n\nTreći',
        tags: ['Nove oznake'],
        fields: { icon: '🌿' },
    };
    const unresolved = mergeKnowledge(base, draft, remote);
    assert.equal(unresolved?.ready, false);
    assert.deepEqual(unresolved?.conflicts, ['body', 'title', 'fields']);
    assert.equal(
        mergeKnowledge(base, draft, remote, { title: 'latest' })?.ready,
        false,
    );
    const resolved = mergeKnowledge(base, draft, remote, {
        body: 'mine',
        title: 'latest',
        fields: 'latest',
    });
    assert.ok(resolved?.ready);
    assert.deepEqual(resolved.candidate, {
        ...documentDraft(remote),
        body: draft.body,
    });
});
test('deciding on a conflicting paragraph keeps both sides’ independent edits', () => {
    const draft = { ...mine, body: 'Moj prvi\n\nMoj drugi\n\nTreći' };
    const remote = { ...latest, body: 'Njihov prvi\n\nDrugi\n\nNjihov treći' };
    const unresolved = mergeKnowledge(base, draft, remote);
    assert.deepEqual(unresolved?.overlaps, [1]);
    assert.equal(unresolved?.ready, false);
    assert.equal(
        mergeKnowledge(base, draft, remote, { body: 'mine' })?.candidate.body,
        'Moj prvi\n\nMoj drugi\n\nNjihov treći',
    );
    assert.equal(
        mergeKnowledge(base, draft, remote, { body: 'latest' })?.candidate.body,
        'Njihov prvi\n\nMoj drugi\n\nNjihov treći',
    );
});
test('shared changes, stale server snapshots, mismatched identities and trash are handled conservatively', () => {
    assert.ok(
        mergeKnowledge(
            base,
            { ...mine, title: 'Isto' },
            { ...latest, title: 'Isto' },
        )?.ready,
    );
    for (const remote of [
        base,
        { ...latest, id: 'b' },
        { ...latest, sectionId: 'another' },
        { ...latest, trashedAt: new Date() },
    ])
        assert.equal(mergeKnowledge(base, mine, remote), undefined);
    assert.equal(
        mergeKnowledge(base, { ...mine, version: 1 }, latest),
        undefined,
    );
    assert.equal(
        mergeKnowledge(base, { ...mine, title: ' ' }, latest)?.ready,
        false,
    );
});
test('ambiguous replacements, moved blocks, fenced content and simultaneous inserts require review', () => {
    for (const [original, a, b] of [
        ['A\n\nB', 'B\n\nA', 'A\n\nC'],
        ['A\n\nA', 'B\n\nA', 'A\n\nC'],
        ['A\n\nB', 'A\n\nX\n\nB', 'A\n\nY\n\nB'],
        ['~~~\nA\n\nB\n~~~', '~~~\nX\n\nB\n~~~', '~~~\nA\n\nY\n~~~'],
        ['A\nB', 'X\nB', 'A\nY'],
    ]) {
        const result = mergeKnowledge(
            { ...base, body: original },
            { ...mine, body: a },
            { ...latest, body: b },
        );
        assert.deepEqual(result?.conflicts, ['body']);
        assert.equal(result?.ready, false);
    }
});
