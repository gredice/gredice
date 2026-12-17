'use client';

import { Bell, Hammer, History, LayoutGrid } from '@gredice/ui/icons';
import { SelectItems } from '@gredice/ui/SelectItems';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';

const sections = [
    {
        value: 'fields',
        label: 'Polja',
        icon: <LayoutGrid aria-hidden className="size-4 shrink-0" />,
    },
    {
        value: 'operations',
        label: 'Radnje',
        icon: <Hammer aria-hidden className="size-4 shrink-0" />,
    },
    {
        value: 'notifications',
        label: 'Obavijesti',
        icon: <Bell aria-hidden className="size-4 shrink-0" />,
    },
    {
        value: 'events',
        label: 'Događaji',
        icon: <History aria-hidden className="size-4 shrink-0" />,
    },
];

export function RaisedBedSections({
    raisedBedId,
    list = {},
    active,
    showAccountHistory,
}: {
    raisedBedId: number;
    list?: Record<string, string>;
    active: string;
    showAccountHistory: boolean;
}) {
    const router = useRouter();
    const availableSections = showAccountHistory
        ? sections
        : sections.filter(
              ({ value }) => value === 'fields' || value === 'events',
          );
    function href(section: string) {
        return listHref(KnownPages.RaisedBed(raisedBedId), {
            ...list,
            section,
        });
    }
    return (
        <nav className="@container" aria-label="Pregled gredice">
            <div className="@md:hidden">
                <SelectItems
                    label="Prikaz"
                    className="w-full"
                    items={availableSections}
                    value={active}
                    onValueChange={(value) =>
                        router.push(href(value), { scroll: false })
                    }
                />
            </div>
            <div className="hidden items-end gap-1 border-b @md:flex">
                {availableSections.map(({ label, value, icon }) => (
                    <Link
                        key={value}
                        href={href(value)}
                        aria-current={value === active ? 'page' : undefined}
                        scroll={false}
                        className={cx(
                            'flex items-center gap-2 border-b-2 px-2 py-3 text-sm font-medium hover:bg-muted @lg:px-4',
                            value === active
                                ? 'border-primary'
                                : 'border-transparent text-muted-foreground',
                        )}
                    >
                        {icon}
                        {label}
                    </Link>
                ))}
            </div>
        </nav>
    );
}
