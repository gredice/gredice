import { cx } from '@gredice/ui/utils';

/** Colour key under one of the sowing page's calendar examples. */
export function SowingCalendarLegend({
    label,
    items,
}: {
    label: string;
    items: { dotClassName: string; name: string; description: string }[];
}) {
    return (
        <ul aria-label={label} className="flex flex-col gap-1.5 text-sm">
            {items.map((item) => (
                <li key={item.name} className="flex gap-2.5">
                    <span
                        aria-hidden
                        className={cx(
                            'mt-1 size-3 shrink-0 rounded-full',
                            item.dotClassName,
                        )}
                    />
                    <span className="text-pretty">
                        <strong>{item.name}</strong> — {item.description}
                    </span>
                </li>
            ))}
        </ul>
    );
}
