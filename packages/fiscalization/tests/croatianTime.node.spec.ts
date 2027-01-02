import assert from 'node:assert/strict';
import test from 'node:test';
import { toDataURL } from 'qrcode';
import { generateQr } from '../src/clients/generateQr';
import { soapDateTime } from '../src/clients/helpers/soapDateTime';

// The result must not depend on the time zone of the machine.
const serverTimeZones = [
    'UTC',
    'Europe/Zagreb',
    'America/New_York',
    'Asia/Tokyo',
];

for (const serverTimeZone of serverTimeZones) {
    test(`message times are Croatian on a server in ${serverTimeZone}`, () => {
        process.env.TZ = serverTimeZone;

        for (const [moment, expected] of [
            // Winter time is UTC+1, summer time UTC+2
            ['2026-12-01T09:08:07Z', '01.12.2026T10:08:07'],
            ['2026-07-05T10:00:00Z', '05.07.2026T12:00:00'],
            // Just before, at and after midnight, also into another year
            ['2026-12-31T22:59:59.999Z', '31.12.2026T23:59:59'],
            ['2026-12-31T23:00:00Z', '01.01.2027T00:00:00'],
            ['2026-12-31T23:30:00Z', '01.01.2027T00:30:00'],
            ['2026-07-05T22:30:00Z', '06.07.2026T00:30:00'],
            // The clock goes forward from 2:00 to 3:00
            ['2027-03-28T00:59:59Z', '28.03.2027T01:59:59'],
            ['2027-03-28T01:00:00Z', '28.03.2027T03:00:00'],
            // The clock goes back from 3:00 to 2:00
            ['2026-10-25T00:30:00Z', '25.10.2026T02:30:00'],
            ['2026-10-25T01:30:00Z', '25.10.2026T02:30:00'],
            ['2026-10-25T02:00:00Z', '25.10.2026T03:00:00'],
        ] as const) {
            assert.equal(soapDateTime(new Date(moment)), expected, moment);
        }
    });

    test(`QR code holds Croatian time on a server in ${serverTimeZone}`, async () => {
        process.env.TZ = serverTimeZone;

        assert.equal(
            await generateQr({
                jir: 'test-jir',
                date: new Date('2026-12-31T23:30:00Z'),
                totalAmount: 12.34,
            }),
            await toDataURL(
                'https://porezna.gov.hr/rn/?jir=test-jir&datv=20270101_0030&izn=1234',
                { margin: 2, width: 256 },
            ),
        );
    });
}
