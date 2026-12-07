import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    fetchBjelovarForecastSnapshot,
    parseBjelovarForecastXml,
} from './forecast';
import forecastFixtures from './forecastFixtures.json' with { type: 'json' };

const currentFeedXml = `<?xml version="1.0" encoding="utf-8"?>
<sedamdana>
  <izmjena run="06">Zadnja izmjena 05.07.2026. u 13:48.</izmjena>
  <grad ime="ZAGREB" code="ZAGREB">
    <dan datum="05.07.2026." dtj="Nedjelja" sat="09" leadtime="1">
      <t_2m>21.2</t_2m>
      <simbol>2</simbol>
      <vjetar>C0</vjetar>
      <oborina>0.0</oborina>
    </dan>
  </grad>
  <grad ime="BJELOVAR" code="BJELOVAR">
    <dan datum="05.07.2026." dtj="Nedjelja" sat="09" leadtime="1">
      <t_2m>22.6</t_2m>
      <simbol>3</simbol>
      <vjetar>C0</vjetar>
      <oborina>0.0</oborina>
    </dan>
    <dan datum="05.07.2026." dtj="Nedjelja" sat="15" leadtime="7">
      <t_2m>28.7</t_2m>
      <simbol>15</simbol>
      <vjetar>NW1</vjetar>
      <oborina>0.2</oborina>
    </dan>
    <dan datum="06.07.2026." dtj="Ponedjeljak" sat="08" leadtime="24">
      <t_2m>24.0</t_2m>
      <simbol>2n</simbol>
      <vjetar>W2</vjetar>
      <oborina>1.4</oborina>
    </dan>
  </grad>
</sedamdana>`;

const legacyFeedXml = `<?xml version="1.0" encoding="UTF-8"?>
<sedmodnevna_aliec>
  <izmjena run="06">Zadnja izmjena 05.07.2026. u 14:51.</izmjena>
  <grad ime="Bjelovar" lokacija="Bjelovar" code="14253">
    <dan datum="05.07.2026." dtj="Nedjelja" sat="11">
      <t_2m>28</t_2m>
      <simbol>1</simbol>
      <vjetar>NE1</vjetar>
      <oborina>0.0</oborina>
    </dan>
    <dan datum="06.07.2026." dtj="Ponedjeljak" sat="2">
      <t_2m>22</t_2m>
      <simbol>2n</simbol>
      <vjetar>C0</vjetar>
      <oborina>0.0</oborina>
    </dan>
  </grad>
</sedmodnevna_aliec>`;

const staleFeedXml = `<?xml version="1.0" encoding="UTF-8"?>
<sedmodnevna_aliec>
  <izmjena run="06">Zadnja izmjena 25.06.2026. u 14:51.</izmjena>
  <grad ime="Bjelovar" lokacija="Bjelovar" code="14253">
    <dan datum="01.07.2026." dtj="Srijeda" sat="20">
      <t_2m>27</t_2m>
      <simbol>1</simbol>
      <vjetar>SE1</vjetar>
      <oborina>0.0</oborina>
    </dan>
  </grad>
</sedmodnevna_aliec>`;

describe('parseBjelovarForecastXml', () => {
    it('parses the current DHMZ meteogram feed shape', async () => {
        const forecast = await parseBjelovarForecastXml(
            currentFeedXml,
            new Date('2026-07-05T15:03:00+02:00'),
        );

        assert.equal(forecast.length, 2);
        assert.equal(forecast[0]?.date, '2026-07-05');
        assert.equal(forecast[0]?.minTemp, 22.6);
        assert.equal(forecast[0]?.maxTemp, 28.7);
        assert.equal(forecast[0]?.rain, 0.2);
        assert.equal(forecast[0]?.entries[0]?.windDirection, null);
        assert.equal(forecast[0]?.entries[1]?.windDirection, 'NW');
        assert.equal(forecast[1]?.entries[0]?.symbol, 2);
        assert.equal(forecast[1]?.entries[0]?.windStrength, 2);
    });

    it('keeps compatibility with the legacy DHMZ feed shape', async () => {
        const forecast = await parseBjelovarForecastXml(
            legacyFeedXml,
            new Date('2026-07-05T15:03:00+02:00'),
        );

        assert.equal(forecast.length, 2);
        assert.equal(forecast[0]?.date, '2026-07-05');
        assert.equal(forecast[0]?.entries[0]?.temperature, 28);
        assert.equal(forecast[0]?.entries[0]?.windDirection, 'NE');
        assert.equal(forecast[1]?.entries[0]?.windDirection, null);
    });

    it('preserves every DHMZ wind category, including stormy wind', async () => {
        for (const { symbol, strength, direction } of [
            { symbol: 'C0', strength: 0, direction: null },
            { symbol: 'NE1', strength: 1, direction: 'NE' },
            { symbol: 'W2', strength: 2, direction: 'W' },
            { symbol: 'S3', strength: 3, direction: 'S' },
            { symbol: 'NW4', strength: 4, direction: 'NW' },
        ]) {
            const forecast = await parseBjelovarForecastXml(
                currentFeedXml.replace(
                    '<vjetar>W2</vjetar>',
                    `<vjetar>${symbol}</vjetar>`,
                ),
                new Date('2026-07-05T15:03:00+02:00'),
            );

            assert.equal(
                forecast[1]?.entries[0]?.windStrength,
                strength,
                symbol,
            );
            assert.equal(
                forecast[1]?.entries[0]?.windDirection,
                direction,
                symbol,
            );
            assert.equal(forecast[1]?.windStrength, strength, symbol);
        }
    });

    it('rejects stale feeds before cron can write fake current history', async () => {
        await assert.rejects(
            () =>
                parseBjelovarForecastXml(
                    staleFeedXml,
                    new Date('2026-07-05T15:03:00+02:00'),
                ),
            /stale/,
        );
    });
});

for (const fixture of forecastFixtures) {
    it(`preserves forecast behavior for ${fixture.name}`, async () => {
        const result = () =>
            parseBjelovarForecastXml(fixture.xml, new Date(fixture.now));
        if (fixture.want === null) await assert.rejects(result);
        else
            assert.deepEqual(
                JSON.parse(JSON.stringify(await result())),
                fixture.want,
            );
    });
}

it('loads the DHMZ feed directly and handles split XML and UTF-8 chunks', async (t) => {
    const xml = `\uFEFF${currentFeedXml}`;
    const bytes = new TextEncoder().encode(xml);
    const read = t.mock.method(
        globalThis,
        'fetch',
        async (url: string, init?: RequestInit) => {
            assert.equal(url, 'https://meteo.hr/7d_graf_i_simboli.xml');
            assert.equal(init?.cache, 'no-store');
            assert.ok(init?.signal);
            return new Response(
                new ReadableStream({
                    start(controller) {
                        for (
                            let offset = 0;
                            offset < bytes.length;
                            offset += 7
                        ) {
                            controller.enqueue(
                                bytes.subarray(offset, offset + 7),
                            );
                        }
                        controller.close();
                    },
                }),
            );
        },
    );
    const now = new Date('2026-07-05T15:03:00+02:00');
    const snapshot = await fetchBjelovarForecastSnapshot(now);
    assert.deepEqual(
        snapshot.forecast,
        await parseBjelovarForecastXml(xml, now),
    );
    assert.equal(snapshot.issuedAtMs, Date.parse('2026-07-05T13:48:00+02:00'));
    assert.equal(read.mock.callCount(), 1);
});

it('rejects oversized forecast streams and upstream errors', async (t) => {
    const feed = t.mock.method(
        globalThis,
        'fetch',
        async () => new Response(new Uint8Array(16 * 1024 * 1024 + 1)),
    );
    await assert.rejects(() => fetchBjelovarForecastSnapshot(), /too large/);
    feed.mock.mockImplementation(
        async () => new Response(null, { status: 503 }),
    );
    await assert.rejects(() => fetchBjelovarForecastSnapshot(), /503/);
});
