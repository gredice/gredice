type PriceListEntry = {
    key: string;
    name: string;
    price: number;
    currency: string;
    unit: string;
    available: boolean;
    specialSale: string;
    basePrice: { price: number; date: string } | null;
};

function cell(value: string) {
    // Quoting preserves delimiters/newlines; the prefix prevents spreadsheet
    // formula evaluation in names supplied through the CMS.
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return `"${safe.replaceAll('"', '""')}"`;
}

export function priceListCsv(entries: ReadonlyArray<PriceListEntry>) {
    // NN 132/2026-1584, art. 3(3–4). Keep supplementary fields after the
    // service name, retail price, special-sale flag and base price.
    const rows = [
        [
            'Naziv usluge',
            'Maloprodajna cijena',
            'Posebni oblik prodaje',
            'Bazna cijena',
            'Sifra',
            'Jedinica mjere',
            'Valuta',
            'Naziv posebnog oblika prodaje',
            'Datum bazne cijene',
            'Dostupnost',
        ],
        ...entries.map((entry) => [
            entry.name,
            entry.price.toFixed(2),
            entry.specialSale ? 'DA' : 'NE',
            entry.basePrice?.price.toFixed(2) ?? '',
            entry.key,
            entry.unit,
            entry.currency,
            entry.specialSale,
            entry.basePrice?.date ?? '',
            entry.available ? 'DOSTUPNO' : 'NEDOSTUPNO',
        ]),
    ];
    return `\uFEFF${rows.map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`;
}

// Gredice d.o.o. (https://www.gredice.com/legalno/tvrtka) and the existing
// web outlet. A single price list across all outlets is not assumed.
const sellerOib = '86171547809';
const webOutlet = 'web_Ulica-Julija-Knifera-3-Zagreb_GREDICE';
const publicationTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Zagreb',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
});

export function priceListFilename({
    id,
    createdAt,
    version,
}: {
    id: number;
    createdAt: Date;
    version: number;
}) {
    if (version === 1) {
        const stamp = createdAt.toISOString().replaceAll(/[-:.]/g, '');
        return `${webOutlet}_${id}_${stamp}.csv`;
    }
    const { year, month, day, hour, minute } = Object.fromEntries(
        publicationTime.formatToParts(createdAt).map(({ type, value }) => [
            type,
            value,
        ]),
    );
    return `${sellerOib}_${webOutlet}_USLUGE_${id}_${year}${month}${day}_${hour}${minute}.csv`;
}
