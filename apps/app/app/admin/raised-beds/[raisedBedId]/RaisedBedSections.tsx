'use client';

import { SelectItems } from '@gredice/ui/SelectItems';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';

const sections = [
    { value: 'fields', label: 'Polja' },
    { value: 'operations', label: 'Radnje' },
    { value: 'notifications', label: 'Obavijesti' },
    { value: 'events', label: 'Događaji' },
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
                {availableSections.map(({ label, value }) => (
                    <Link
                        key={value}
                        href={href(value)}
                        aria-current={value === active ? 'page' : undefined}
                        scroll={false}
                        className={cx(
                            'border-b-2 px-4 py-3 text-sm font-medium hover:bg-muted',
                            value === active
                                ? 'border-primary'
                                : 'border-transparent text-muted-foreground',
                        )}
                    >
                        {label}
                    </Link>
                ))}
            </div>
        </nav>
    );
}
