import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildChangelogWeeks } from './weeklyChangelog.ts';
import { groupArchiveWeeks } from './weeklyChangelogArchive.ts';

const weeks = buildChangelogWeeks(
    [
        {
            id: 1,
            slug: 'berba',
            title: 'Berba',
            publishedAt: '2026-08-12T10:00:00Z',
            tags: [' Vrt ', 'Životinje'],
        },
        {
            id: 2,
            slug: 'sadnja',
            title: 'Sadnja',
            publishedAt: '2026-08-13T10:00:00Z',
            tags: ['Vrt'],
        },
        {
            id: 3,
            slug: 'prva',
            title: 'Prva',
            publishedAt: '2026-08-02T10:00:00Z',
            tags: ['Farma'],
        },
    ],
    { now: new Date('2026-08-20T10:00:00Z') },
);

describe('weekly archive', () => {
    it('keeps the empty current week accessible without replacing the latest update', () => {
        const months = groupArchiveWeeks(weeks);
        assert.deepEqual(
            months.map((month) => month.monthKey),
            ['2026-08', '2026-07'],
        );
        assert.equal(months[0].pendingWeek?.weekKey, '2026-08-17');
        assert.equal(months[0].weeks.length, 1);
        assert.equal(months[0].weeks[0].highlight.slug, 'sadnja');
        assert.equal(months[1].weeks[0].week.weekKey, '2026-07-27');
    });

    it('leads with the matching update while keeping the complete week', () => {
        const months = groupArchiveWeeks(weeks, '  životinje ');
        assert.equal(months.length, 1);
        assert.equal(months[0].pendingWeek, undefined);
        const [result] = months[0].weeks;
        assert.equal(result.highlight.slug, 'berba');
        assert.equal(result.week.entries.length, 2);
        assert.equal(result.week.href, '/sto-je-novo/tjedan/2026-08-10');
        assert.equal(groupArchiveWeeks(weeks, 'vrt')[0].weeks.length, 1);
        assert.deepEqual(groupArchiveWeeks(weeks, 'nepoznato'), []);
    });
});
