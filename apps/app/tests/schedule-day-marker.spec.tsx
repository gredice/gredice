import { expect, test } from '@playwright/experimental-ct-react';
import { ScheduleDayMarker } from '../app/admin/schedule/ScheduleDayMarker';

// Monday, 28 December, as midnight on a server in UTC and on one in Zagreb.
const mondays = ['2026-12-28T00:00:00Z', '2026-12-27T23:00:00Z'];

for (const timezoneId of ['UTC', 'Europe/Zagreb', 'America/New_York']) {
    test.describe(timezoneId, () => {
        test.use({ timezoneId });

        for (const monday of mondays) {
            test(`the schedule day of ${monday} is a Monday`, async ({
                mount,
            }) => {
                const marker = await mount(
                    <ScheduleDayMarker
                        date={new Date(monday)}
                        isToday={false}
                    />,
                );
                await expect(marker).toContainText('pon');
            });
        }
    });
}
