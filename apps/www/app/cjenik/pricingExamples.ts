import { isPlantingPrice, plantingUnit } from '@gredice/js/pricing';
import {
    minimumShoppingCartAmountCents,
    newRaisedBedPlantingMinimum,
} from '@gredice/js/shoppingCart';
import { parse } from 'csv-parse/sync';
import type { PlantSortDataWithRelationships } from '../../lib/plants/getPlantSortsData';
import { resolvePlantSowingPrice } from '../../lib/plants/resolvePlantSowingPrice';
import type { OperationPricingRow, PlantPricingRow } from './pricingRows';

// The 12 individual cart plantings in the garden's "Staza za grickanje"
// (raisedBedOnboardingLayouts.ts). Never multiply by plants per field.
const starter = [
    { sortId: 230, quantity: 4, crop: 'Mrkva' },
    { sortId: 357, quantity: 2, crop: 'Salata' },
    { sortId: 226, quantity: 3, crop: 'Krastavac' },
    { sortId: 206, quantity: 2, crop: 'Rajčica' },
    { sortId: 216, quantity: 1, crop: 'Paprika' },
];
const care = [
    { id: 652, label: 'Detaljno pregledavanje gredice' },
    { id: 369, label: 'Uklanjanje korova u gredici' },
];

type Sort = Pick<PlantSortDataWithRelationships, 'id' | 'store' | 'prices'> & {
    information: {
        name: string;
        plant: { id: number; prices?: { perPlant: number } };
    };
};
type Line = {
    key: string;
    label: string;
    quantity: number;
    unit: typeof plantingUnit | 'radnja';
    price: number;
};
type Example = { error: string } | { lines: Line[]; totalCents: number };
type Publication = { createdAt: Date; csv: string };

function publishedRows(snapshot: Publication | null) {
    if (!snapshot || !Number.isFinite(snapshot.createdAt.getTime()))
        return null;
    try {
        return parse<Record<string, string>>(snapshot.csv, {
            bom: true,
            columns: true,
            delimiter: ';',
        });
    } catch {
        return null;
    }
}

export function priceExample(
    lines: Line[],
    published: ReturnType<typeof publishedRows>,
): Example {
    if (!published?.length) {
        return {
            error: 'Objavljeni cjenik trenutačno nije dostupan. Pokušaj ponovno kasnije.',
        };
    }
    let totalCents = 0;
    let plantings = 0;
    for (const line of lines) {
        const cents = Math.round(line.price * 100);
        const matches = published.filter((row) => row.Sifra === line.key);
        const [record] = matches;
        if (
            !Number.isSafeInteger(line.quantity) ||
            line.quantity <= 0 ||
            !Number.isSafeInteger(cents) ||
            cents <= 0 ||
            cents / 100 !== line.price ||
            matches.length !== 1 ||
            record['Jedinica mjere'] !== line.unit ||
            record.Valuta !== 'EUR' ||
            record.Dostupnost !== 'DOSTUPNO' ||
            record['Maloprodajna cijena'] !== line.price.toFixed(2)
        ) {
            return {
                error: `Ne možemo potvrditi cijenu za „${line.label}”. Provjeri iznos u košarici.`,
            };
        }
        totalCents += cents * line.quantity;
        if (line.unit === plantingUnit) plantings += line.quantity;
    }
    if (plantings > 0 && plantings < newRaisedBedPlantingMinimum) {
        return {
            error: 'U primjeru nema dovoljno sadnji za postavljanje prve gredice.',
        };
    }
    if (
        !Number.isSafeInteger(totalCents) ||
        totalCents < minimumShoppingCartAmountCents
    ) {
        return {
            error: 'Primjer ne zadovoljava uvjete narudžbe. Provjeri iznos u košarici.',
        };
    }
    return { lines, totalCents };
}

export function getPricingExamples(
    snapshot: Publication | null,
    plants: readonly PlantPricingRow[],
    sorts: readonly Sort[],
    operations: readonly OperationPricingRow[],
) {
    const published = publishedRows(snapshot);

    function plantingExample(): Example {
        const lines: Line[] = [];
        for (const { sortId, crop, quantity } of starter) {
            const sort = sorts.find((item) => item.id === sortId);
            // Checkout accepts a variety, even when the price comes from its parent.
            const plant = sort?.information.plant;
            const source = plant && resolvePlantSowingPrice(plant, sort);
            const row =
                source &&
                plants.find(
                    (item) =>
                        item.kind ===
                            (source.entityTypeName === 'plantSort'
                                ? 'sort'
                                : 'plant') && item.entityId === source.entityId,
                );
            if (
                !sort?.store?.availableInStore ||
                row?.availableInStore === false
            ) {
                return {
                    error: `Sadnja trenutačno nije dostupna za „${sort?.information.name ?? crop}”. Provjeri ponudu biljaka i sorti.`,
                };
            }
            if (
                !source ||
                !row ||
                !isPlantingPrice(row.price) ||
                row.price !== source.currentPrice
            ) {
                return {
                    error: `Ne možemo potvrditi cijenu za „${sort.information.name}”. Provjeri iznos u košarici.`,
                };
            }
            lines.push({
                key: `${source.entityTypeName}:${source.entityId}`,
                label: sort.information.name,
                quantity,
                unit: plantingUnit,
                price: row.price,
            });
        }
        return priceExample(lines, published);
    }

    function careExample(): Example {
        const lines: Line[] = [];
        for (const { id, label } of care) {
            const row = operations.find((item) => item.entityId === id);
            if (
                row?.availability !== 'available' ||
                row.operation.attributes?.application !== 'raisedBedFull'
            ) {
                return {
                    error: `Radnja „${label}” trenutačno nije dostupna za cijelu gredicu. Provjeri popis radnji.`,
                };
            }
            lines.push({
                key: `operation:${id}`,
                label: row.label,
                quantity: 1,
                unit: 'radnja',
                price: row.price,
            });
        }
        return priceExample(lines, published);
    }

    return {
        publishedAt: published?.length ? snapshot?.createdAt : undefined,
        planting: plantingExample(),
        care: careExample(),
    };
}
