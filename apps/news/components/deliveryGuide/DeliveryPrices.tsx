import { slugify } from '@gredice/js/slug';
import type { SectionData } from '@gredice/ui/cms';
import {
    GameDeliveryIcon,
    GameLocationIcon,
    GameMarketStallIcon,
    GameRulerIcon,
} from '@gredice/ui/GameIcons';
import { Table } from '@gredice/ui/Table';

const icons = new Map([
    ['grad-zagreb', GameLocationIcon],
    ['osobno-preuzimanje', GameMarketStallIcon],
    ['izvan-zagreba', GameDeliveryIcon],
    ['najveca-udaljenost', GameRulerIcon],
]);

export function DeliveryPrices({
    rows,
    labelledBy,
}: {
    rows: SectionData[];
    labelledBy: string;
}) {
    return (
        <div className="w-full min-w-0 overflow-hidden rounded-2xl border border-tertiary border-b-4 bg-card">
            <Table aria-labelledby={labelledBy}>
                <Table.Header className="bg-brand/10 max-sm:sr-only">
                    <Table.Row>
                        <Table.Head scope="col" className="text-foreground">
                            Dostava i preuzimanje
                        </Table.Head>
                        <Table.Head scope="col" className="text-foreground">
                            Cijena ili ograničenje
                        </Table.Head>
                        <Table.Head scope="col" className="text-foreground">
                            Detalji
                        </Table.Head>
                    </Table.Row>
                </Table.Header>
                <Table.Body>
                    {rows.map((row) => {
                        const Icon = icons.get(slugify(row.header ?? ''));
                        return (
                            <Table.Row
                                key={row.header}
                                className="max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:items-center"
                            >
                                <Table.Head
                                    scope="row"
                                    className="h-auto pt-4 font-semibold text-foreground sm:py-5"
                                >
                                    <span className="flex items-center gap-3">
                                        {Icon && (
                                            <Icon
                                                aria-hidden
                                                className="size-9 shrink-0 sm:size-11"
                                            />
                                        )}
                                        {row.header}
                                    </span>
                                </Table.Head>
                                <Table.Cell className="font-semibold tabular-nums max-sm:pb-0 max-sm:pl-0 max-sm:text-right sm:bg-brand/5 sm:text-lg">
                                    {row.tagline}
                                </Table.Cell>
                                <Table.Cell className="text-secondary-foreground max-sm:col-span-full max-sm:pt-2">
                                    {row.description}
                                </Table.Cell>
                            </Table.Row>
                        );
                    })}
                </Table.Body>
            </Table>
        </div>
    );
}
