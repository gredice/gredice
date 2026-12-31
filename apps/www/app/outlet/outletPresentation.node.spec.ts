import assert from 'node:assert/strict';
import test from 'node:test';

// The formatters take their zone when the module loads, so set it first.
process.env.TZ = 'UTC';
const { formatOutletSowingDate, offerEndFormatter, outletPriceValidUntil } =
    await import('./outletPresentation');

test('a server in UTC shows the end of an offer on the Zagreb clock', () => {
    // Winter, summer, and 00:00 in Zagreb, which is the day before in UTC.
    const ends = [
        ['2027-01-04T19:00:00.000Z', '4. sij 20:00', '2027-01-04'],
        ['2026-07-05T18:00:00.000Z', '5. srp 20:00', '2026-07-05'],
        ['2026-12-31T23:00:00.000Z', '1. sij 00:00', '2027-01-01'],
        ['2026-06-30T22:00:00.000Z', '1. srp 00:00', '2026-07-01'],
    ] as const;

    for (const [endAt, shown, day] of ends) {
        assert.equal(offerEndFormatter.format(new Date(endAt)), shown);
        assert.equal(outletPriceValidUntil({ endAt }), day);
    }
});

test('a sowing date stays the same day, also around New Year', () => {
    // The admin stores noon. A day without a time is midnight in UTC.
    for (const time of ['12:00', '00:00']) {
        const lastDay = new Date(`2026-12-31T${time}Z`);
        const firstDay = new Date(`2027-01-01T${time}Z`);

        const december = new Date('2026-12-31T22:59:00Z');
        assert.equal(formatOutletSowingDate(lastDay, december), '31. prosinca');
        assert.equal(
            formatOutletSowingDate(firstDay, december),
            '1. siječnja 2027.',
        );

        // 00:30 on 1 January in Zagreb, still 2026 in UTC.
        const january = new Date('2026-12-31T23:30:00Z');
        assert.equal(
            formatOutletSowingDate(lastDay, january),
            '31. prosinca 2026.',
        );
        assert.equal(formatOutletSowingDate(firstDay, january), '1. siječnja');
    }
});
