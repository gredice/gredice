import assert from 'node:assert/strict';
import test from 'node:test';

// The live server's clock. The formatter is made when the file is loaded.
process.env.TZ = 'UTC';
const { recentRaisedBedImages } = await import('./recentRaisedBedImages.ts');

function photo(takenAt: string) {
    return {
        id: 1,
        cursorKey: takenAt,
        name: 'Fotografiranje gredice',
        description: undefined,
        status: 'Završeno',
        timestamp: new Date(takenAt),
        imageUrls: [`https://images.example.test/${takenAt}.png`],
        rescheduleTarget: undefined,
    };
}

test('a photo taken just after midnight is dated by the day on the farm', () => {
    const images = recentRaisedBedImages(
        [photo('2026-12-27T23:30:00Z'), photo('2026-07-01T22:30:00Z')],
        50,
    );

    assert.deepEqual(
        images.map(({ dateLabel }) => dateLabel),
        ['28. 12. 2026.', '02. 07. 2026.'],
    );
});
