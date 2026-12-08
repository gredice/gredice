/** One place in the delivery price table: where, and what delivery costs. */
export function DeliveryPriceRow({
    place,
    placeDetail,
    price,
    priceDetail,
}: {
    place: string;
    /** Distance or other note under the place name. */
    placeDetail?: string;
    price: string;
    /** How the price is calculated. */
    priceDetail: string;
}) {
    return (
        <tr>
            <th
                scope="row"
                className="border-t py-3 pr-4 text-left align-top font-semibold"
            >
                {place}
                {placeDetail ? (
                    <span className="block text-pretty text-sm font-normal text-secondary-foreground">
                        {placeDetail}
                    </span>
                ) : null}
            </th>
            <td className="border-t py-3 text-right align-top">
                <span className="block whitespace-nowrap font-[family-name:var(--font-montserrat)] text-lg font-medium tabular-nums">
                    {price}
                </span>
                <span className="block whitespace-nowrap text-sm text-secondary-foreground">
                    {priceDetail}
                </span>
            </td>
        </tr>
    );
}
