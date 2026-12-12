import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
    mkdir,
    mkdtemp,
    readFile,
    rm,
    symlink,
    writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { writeExport } from '../scripts/knowledge/export';
import { planImport } from '../scripts/knowledge/notion';

const sectionId = randomUUID();
const home = '1'.repeat(32);
const projects = '2'.repeat(32);
const planner = '3'.repeat(32);
const parent = '4'.repeat(32);
const task = '5'.repeat(32);
const post = '6'.repeat(32);
const costs = '7'.repeat(32);
const view = '8'.repeat(32);

async function fixture(t: TestContext, files: Record<string, string>) {
    const dir = await mkdtemp(join(tmpdir(), 'gredice-knowledge-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    for (const [name, content] of Object.entries(files)) {
        await mkdir(join(dir, name, '..'), { recursive: true });
        await writeFile(join(dir, name), content);
    }
    return dir;
}

test('joins row bodies and relations, prefers full table over filtered view and preserves code', async (t) => {
    const dir = await fixture(t, {
        [`Index ${home}.md`]:
            `# Index\n[View](Index/View%20${view}.csv)\n\n[Task](https://app.notion.com/p/${task}#details)\n\n` +
            '\x60[Hero](hero.png)\x60',
        [`Index/Projects ${projects}.csv`]: 'Project name,Status\nHome,Done',
        [`Index/View ${view}.csv`]: 'Project name,Status\nHome,Done',
        [`Index/Projects ${projects}_all.csv`]: `\uFEFFProject name,Status,Parent task,Priority,Kategorija,Assignee,Start date,End date,GH Issue\r\nWork,In progress,https://www.notion.so/Home-${parent},High,Dostava,Tester,"April 2, 2026",4. 4. 2026.,https://github.com/x/y/issues/3\r\nHome,Done,,,,,,,`,
        [`Index/Projects/Home ${parent}.md`]: '# Home\n',
        [`Index/Projects/Work ${task}.md`]:
            '# Work\n- [ ] Water\n  - [x] Clean\n\n<aside>\n💫 Test\n</aside>',
    });
    const map = {
        databases: { [projects]: { kind: 'project' } },
        views: { [view]: projects },
    };
    const { items, report } = await planImport(dir, sectionId, map);
    assert.deepEqual(report.databases, [
        { source: projects, kind: 'project', rows: 2 },
    ]);
    assert.deepEqual(
        report.warnings.map((w) => w.code),
        ['using-full-table'],
    );
    const [page, table, root, child] = [home, projects, parent, task].map(
        (key) => items.find((i) => i.sourceId === key),
    );
    assert.ok(page && table && root && child);
    assert.equal(items.length, 4);
    assert.equal(
        page.body,
        `[View](/knowledge/${table.id})\n\n[Task](/knowledge/${child.id}#details)\n\n` +
            '\x60[Hero](hero.png)\x60',
    );
    assert.equal(table.parentId, page.id);
    assert.equal(child.parentId, root.id);
    assert.equal(root.parentId, null);
    assert.equal(child.fields.owner, 'Tester');
    assert.equal(child.fields.status, 'in-progress');
    assert.equal(child.fields.priority, 'high');
    assert.equal(child.fields.category, 'Dostava');
    assert.equal(child.fields.startDate, '2026-04-02');
    assert.equal(child.fields.dueDate, '2026-04-04');
    assert.equal(child.fields.issueUrl, 'https://github.com/x/y/issues/3');
    assert.match(child.body, /- \[ \] Water\n {2}- \[x\] Clean\n\n> 💫 Test/);
    assert.deepEqual((await planImport(dir, sectionId, map)).items, items);
});

test('resolves encoded project relations and removes matching row properties from notes', async (t) => {
    const relation = `Home (Projects/Home%20${parent}.csv)`;
    const dir = await fixture(t, {
        [`Projects ${projects}.csv`]:
            'Project name,Status,Parent task,Start date,End date,Notes\n' +
            'Home,Done,,,,\n' +
            `Work,In progress,${relation},10/04/2025,10/26/2025,"First line\nSecond line"`,
        [`Projects/Home ${parent}.md`]: '# Home\n\nStatus: Done',
        [`Projects/Work ${task}.md`]:
            '# Work\n\nStatus: In progress\nStart date: 10/04/2025\nEnd date: 10/26/2025\n' +
            `Parent task: Home (Home%20${parent}.md)\nNotes: First line\nSecond line\n\n` +
            '- [ ] Water the garden',
    });
    const { items, report } = await planImport(dir, sectionId, {
        databases: { [projects]: { kind: 'project' } },
    });
    assert.deepEqual(report.warnings, []);
    const root = items.find((item) => item.sourceId === parent);
    const child = items.find((item) => item.sourceId === task);
    assert.ok(root && child);
    assert.equal(root.body, '');
    assert.equal(child.parentId, root.id);
    assert.equal(child.fields.startDate, '2025-10-04');
    assert.equal(child.fields.dueDate, '2025-10-26');
    assert.deepEqual(child.fields.properties, {
        'Project name': 'Work',
        Status: 'In progress',
        'Parent task': relation,
        'Start date': '10/04/2025',
        'End date': '10/26/2025',
        Notes: 'First line\nSecond line',
    });
    assert.equal(
        child.body,
        `- [ ] Water the garden\n\n- [Parent task](/knowledge/${root.id})`,
    );
});

test('preserves the full opening paragraph when one property differs from the CSV', async (t) => {
    const notes = 'Status: Done\nNotes: A later update\n\nKeep this paragraph.';
    const dir = await fixture(t, {
        [`Projects ${projects}.csv`]:
            'Project name,Status,Notes\nWork,Done,Original',
        [`Projects/Work ${task}.md`]: `# Work\n\n${notes}`,
    });
    const { items } = await planImport(dir, sectionId, {
        databases: { [projects]: { kind: 'project' } },
    });
    const child = items.find((item) => item.sourceId === task);
    assert.ok(child);
    assert.equal(child.fields.properties?.Notes, 'Original');
    assert.equal(child.body, notes);
});

test('maps untitled post media, preserves multi-line cells and produces a private export', async (t) => {
    const dir = await fixture(t, {
        [`Planner ${planner}.csv`]:
            'Post name,Platform,Post date,Status,Notes,Owner\n,"Facebook, Instagram, Facebook",2026-05-01,Ready for Review,"hello\nworld",Example',
        [`Planner/Untitled ${post}.md`]:
            '# Untitled\n![A](second%20photo.jpg)\n![B](first.png)',
        'Planner/first.png': 'one',
        'Planner/second photo.jpg': 'two',
        [`Cost ${costs}.csv`]: 'Name,Price\n=1+1,19.99',
    });
    const { items, files, report } = await planImport(dir, sectionId, {
        databases: { [planner]: { kind: 'social' } },
    });
    assert.deepEqual(
        report.warnings.map((w) => w.code),
        ['derived-row-id'],
    );
    const idea = items.find((item) => item.sourceId === post);
    assert.ok(idea);
    assert.equal(idea.kind, 'social');
    assert.equal(idea.title, 'Planner · 1');
    assert.equal(idea.fields.plannedDate, '2026-05-01');
    assert.equal(idea.fields.status, 'review');
    assert.deepEqual(idea.fields.channels, ['Facebook', 'Instagram']);
    assert.equal(idea.fields.properties?.Notes, 'hello\nworld');
    assert.deepEqual(idea.fields.media, [files[1].id, files[0].id]);
    assert.ok(idea.body.includes(`/api/knowledge/files/${files[1].id}`));
    const output = join(dir, 'copy');
    const snapshot = {
        section: { id: sectionId, name: 'Demo' },
        items: items.map((item) => ({
            ...item,
            version: 1,
            updatedBy: 'test',
            updatedAt: new Date(),
            trashedAt: null,
        })),
        files,
    };
    await writeExport(output, snapshot);
    assert.match(await readFile(join(output, 'index.csv'), 'utf8'), /"'=1\+1"/);
    assert.ok(
        (
            await readFile(join(output, 'pages', `${idea.id}.md`), 'utf8')
        ).includes(`../files/${files[1].id}.jpeg`),
    );
    assert.equal(
        await readFile(join(output, 'files', `${files[0].id}.png`), 'utf8'),
        'one',
    );
    const saved = JSON.parse(
        await readFile(join(output, 'manifest.json'), 'utf8'),
    );
    assert.equal(saved.items.length, 4);
    assert.equal(saved.files[0].hash, files[0].hash);
    await assert.rejects(writeExport(output, snapshot), { code: 'EEXIST' });
    await writeFile(join(dir, 'Planner/first.png'), 'changed');
    await assert.rejects(files[0].read(), /changed during import/);
});

test('requires a disambiguation map for duplicate titles with bodies and keeps unsupported fields', async (t) => {
    const dir = await fixture(t, {
        [`Dupe ${projects}.csv`]:
            'Project name,Status,Start date\nWork,Other,2026-02-31\nWork,Done,',
        [`Dupe/Work ${parent}.md`]: '# Work\nFirst',
        [`Dupe/Work ${task}.md`]: '# Work\nSecond',
    });
    const plan = (rowIds: Record<string, string>) =>
        planImport(dir, sectionId, {
            databases: { [projects]: { kind: 'project', rowIds } },
        });
    await assert.rejects(plan({}), /Ambiguous/);
    const { items, report } = await plan({ 1: task, 2: parent });
    const first = items.find((item) => item.sourceId === task);
    assert.equal(first?.body, 'Second');
    assert.equal(first?.fields.status, 'idea');
    assert.equal(first?.fields.properties?.Status, 'Other');
    assert.equal(first?.fields.startDate, undefined);
    assert.deepEqual(
        report.warnings.map((w) => w.code),
        ['unrecognized-status', 'unrecognized-date'],
    );
});

test('blocks CSV truncation, project cycles and symlinks', async (t) => {
    const dir = await fixture(t, {
        [`Projects ${projects}.csv`]: 'Name,Amount\nno amount',
    });
    await assert.rejects(planImport(dir, sectionId), /Malformed CSV/);
    await writeFile(
        join(dir, `Projects ${projects}.csv`),
        'Project name,Status,Parent task\nA,Done,B\nB,Done,A',
    );
    await assert.rejects(
        planImport(dir, sectionId, {
            databases: { [projects]: { kind: 'project' } },
        }),
        /Cyclic/,
    );
    await symlink(tmpdir(), join(dir, 'outside'));
    await assert.rejects(planImport(dir, sectionId), /Remove links/);
});

test('reports broken links, preserves repeated untitled archive rows and retains long page titles', async (t) => {
    const title = 'Č'.repeat(600);
    const dir = await fixture(t, {
        [`Home ${home}.md`]: `# ${title}\n[Missing](../outside.pdf)`,
        [`Ledger ${costs}.csv`]: 'Name,Amount\n,10\n,10',
    });
    const { items, report } = await planImport(dir, sectionId);
    assert.equal(new Set(items.map((item) => item.id)).size, 4);
    assert.equal(items.filter((item) => item.kind === 'archive').length, 3);
    const page = items.find((item) => item.kind === 'page');
    assert.equal(page?.title.length, 512);
    assert.ok(page?.body.includes(title));
    assert.ok(report.warnings.some((w) => w.code === 'unresolved-link'));
});

test('keeps fenced callout examples, reports external images and pairs file properties with private assets', async (t) => {
    const code = ['~~~', '<aside>', 'Example', '</aside>', '~~~'].join('\n');
    const dir = await fixture(t, {
        [`Index ${home}.md`]: `# Index\n${code}\n\n![Remote](https://example.test/other.jpg)`,
        [`Archive ${costs}.csv`]:
            'Name,Files,Tagovi\nDemo,logo%20copy.png,"A, B"',
        'logo copy.png': 'proof',
    });
    const { items, files, report } = await planImport(dir, sectionId);
    assert.deepEqual(report.warnings.map((w) => w.code).sort(), [
        'derived-row-id',
        'remote-image',
    ]);
    assert.ok(items.find((p) => p.sourceId === home)?.body.startsWith(code));
    const record = items.find((item) => item.title === 'Demo');
    assert.equal(
        record?.body,
        `- [Files](/api/knowledge/files/${files[0].id})`,
    );
    assert.deepEqual(record?.tags, ['A', 'B']);
});
