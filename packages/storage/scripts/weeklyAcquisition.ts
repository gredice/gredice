import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { sql } from 'drizzle-orm';
import {
    addCalendarDays,
    zonedCalendarDateStart,
} from '../src/helpers/timezoneUtils';
import { weeklyAcquisitionQuery } from '../src/repositories/acquisitionRepo';
import { closeStorage, storage } from '../src/storage';
import { summarizePages, weeklyReport } from './acquisitionReport';

const {
    values: { week, search, posthog, launch },
} = parseArgs({
    options: {
        week: { type: 'string' },
        search: { type: 'string' },
        posthog: { type: 'string' },
        launch: { type: 'string' },
    },
});
function read(path: string) {
    return readFileSync(path === '-' ? 0 : path, 'utf8');
}
async function run() {
    if (!week) {
        if (!search)
            throw new Error(
                'Specify --search Pages.csv for a comparison or --week YYYY-MM-DD for a weekly report.',
            );
        return summarizePages(read(search));
    }
    const zone = 'Europe/Zagreb';
    const start = zonedCalendarDateStart(week, zone);
    const end = zonedCalendarDateStart(addCalendarDays(week, 7), zone);
    if (new Date(week).getUTCDay() !== 1 || end.getTime() > Date.now())
        throw new Error('Specify a completed week starting on a Monday.');
    const cohortReady =
        zonedCalendarDateStart(addCalendarDays(week, 35), zone).getTime() <=
        Date.now();
    const trackingLive = Boolean(
        launch && zonedCalendarDateStart(launch, zone) <= start,
    );
    const rows = await storage().transaction(async (db) => {
        await db.execute(sql`SET TRANSACTION READ ONLY`);
        await db.execute(sql`SET LOCAL statement_timeout = '15s'`);
        const result = await db.execute(weeklyAcquisitionQuery(start, end));
        if (!result || typeof result !== 'object' || !('rows' in result))
            throw new Error('Missing weekly totals.');
        return result.rows;
    });
    return weeklyReport(
        week,
        search ? read(search) : undefined,
        posthog ? read(posthog) : undefined,
        rows,
        cohortReady,
        trackingLive,
    );
}
try {
    console.log(JSON.stringify(await run(), null, 2));
} finally {
    await closeStorage();
}
