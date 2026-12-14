import assert from 'node:assert/strict';
import test from 'node:test';
import { priceListCsv, priceListFilename } from '../src/helpers/priceListCsv';

test('CSV leads with the ordered service fields and keeps known, unknown and sale prices distinct', () => {
    const entry = {
        key: 'plant:1',
        name: 'Uzgoj: Rajčica',
        price: 5,
        currency: 'EUR',
        unit: 'biljka',
        available: true,
        specialSale: '',
        basePrice: { price: 5, date: '2026-09-10' },
    };
    const csv = priceListCsv([
        entry,
        { ...entry, key: 'plant:2', basePrice: null, available: false },
        { ...entry, key: 'plant:3', price: 4, specialSale: 'Akcija' },
        {
            ...entry,
            key: 'plant:4',
            basePrice: { price: 0, date: '2026-11-01' },
        },
    ]);
    assert.deepEqual(csv.split('\r\n'), [
        '\uFEFF"Naziv usluge";"Maloprodajna cijena";"Posebni oblik prodaje";"Bazna cijena";"Sifra";"Jedinica mjere";"Valuta";"Naziv posebnog oblika prodaje";"Datum bazne cijene";"Dostupnost"',
        '"Uzgoj: Rajčica";"5.00";"NE";"5.00";"plant:1";"biljka";"EUR";"";"2026-09-10";"DOSTUPNO"',
        '"Uzgoj: Rajčica";"5.00";"NE";"";"plant:2";"biljka";"EUR";"";"";"NEDOSTUPNO"',
        '"Uzgoj: Rajčica";"4.00";"DA";"5.00";"plant:3";"biljka";"EUR";"Akcija";"2026-09-10";"DOSTUPNO"',
        '"Uzgoj: Rajčica";"5.00";"NE";"0.00";"plant:4";"biljka";"EUR";"";"2026-11-01";"DOSTUPNO"',
        '',
    ]);
});

test('CSV quotes delimiters, newlines and quotes and neutralizes formula names', () => {
    const csv = priceListCsv([
        {
            key: 'operation:1',
            name: '=HYPERLINK("url");\nNaziv',
            price: 5,
            currency: 'EUR',
            unit: 'radnja',
            available: true,
            specialSale: '',
            basePrice: null,
        },
    ]);
    assert.ok(csv.includes('"\'=HYPERLINK(""url"");\nNaziv"'));
});

test('service filenames use the web outlet, event id and Zagreb publication minute', () => {
    const snapshot = {
        id: 88818,
        version: 2,
        createdAt: new Date('2026-12-14T05:00:16.691Z'),
    };
    assert.equal(
        priceListFilename(snapshot),
        '86171547809_web_Ulica-Julija-Knifera-3-Zagreb_GREDICE_USLUGE_88818_20261214_0600.csv',
    );
    assert.equal(
        priceListFilename({
            ...snapshot,
            id: 42,
            createdAt: new Date('2027-06-30T22:03:59.999Z'),
        }),
        '86171547809_web_Ulica-Julija-Knifera-3-Zagreb_GREDICE_USLUGE_42_20270701_0003.csv',
    );
    assert.equal(
        priceListFilename({ ...snapshot, version: 1 }),
        'web_Ulica-Julija-Knifera-3-Zagreb_GREDICE_88818_20261214T050016691Z.csv',
    );
});
