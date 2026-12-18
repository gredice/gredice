import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizePages, weeklyReport } from '../scripts/acquisitionReport';

const pages =
    'Top pages,Clicks,Impressions,CTR,Position\nhttps://www.gredice.com/biljke/rajcica?secret,3,12,25%,4\nhttps://www.gredice.com/biljke,2,8,25%,2';
const traffic =
    'week,page_group,channel,cta_clicks,app_starts\n2026-09-21,plants,organic,10,9\n2026-09-14,plants,organic,12,12';
const order = {
    week: '2026-09-21',
    page_group: 'plants',
    channel: 'organic',
    registrations: 4,
    converted_28d: 1,
    first_paid: 2,
    fulfilled: 1,
};
test('joins weekly aggregates, weights positions and waits for a complete conversion cohort', () => {
    const report = weeklyReport(
        order.week,
        pages,
        traffic,
        [order],
        true,
        true,
    );
    const plants = report.find((r) => r.page_group === 'plants');
    assert.deepEqual(plants, {
        week: order.week,
        page_group: 'plants',
        channel: 'organic',
        impressions: 20,
        clicks: 5,
        ctr: 0.25,
        position: 3.2,
        cta_clicks: 10,
        app_starts: 9,
        registrations: 4,
        first_paid: 2,
        fulfilled: 1,
        conversion_28d: 0.25,
    });
    assert.ok(!JSON.stringify(report).includes('secret'));
    assert.equal(
        weeklyReport(order.week, pages, traffic, [order], false, true).find(
            (r) => r.page_group === 'plants',
        )?.conversion_28d,
        null,
    );
});
test('keeps missing data unknown and refuses to mix comparison periods or unapproved groups', () => {
    const report = weeklyReport(
        order.week,
        undefined,
        undefined,
        [{ ...order, page_group: 'unknown', channel: 'unknown' }],
        true,
        false,
    );
    const unknown = report.find((r) => r.page_group === 'unknown');
    assert.equal(unknown?.first_paid, 2);
    assert.equal(unknown?.app_starts, null);
    assert.equal(unknown?.registrations, null);
    assert.equal(unknown?.clicks, null);
    const comparison =
        'Top pages,A Clicks,B Clicks,A Impressions,B Impressions,A Position,B Position\nhttps://www.gredice.com/cjenik,1,2,10,20,3,5';
    assert.equal(summarizePages(comparison)[1].groups.service.clicks, 2);
    assert.throws(() =>
        weeklyReport(order.week, comparison, undefined, [], true, true),
    );
    assert.throws(() =>
        weeklyReport(
            order.week,
            undefined,
            traffic.replaceAll('plants', 'secret'),
            [],
            true,
            true,
        ),
    );
});
