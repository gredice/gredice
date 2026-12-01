'use client';

import { slugify } from '@gredice/js/slug';
import { Chip } from '@gredice/ui/Chip';
import { List } from '@gredice/ui/List';
import { ListItem } from '@gredice/ui/ListItem';
import type { Route } from 'next';
import { usePathname } from 'next/navigation';

type OccasionsFilesMenuProps = {
    occasions: {
        id: number | string;
        name: string;
        startDate: string;
        endDate?: string;
    }[];
};

export function OccasionsFilesMenu({ occasions }: OccasionsFilesMenuProps) {
    const pathname = usePathname();
    const now = new Date();

    return (
        <List variant="outlined" className="bg-card">
            {occasions.map(({ id, name, startDate, endDate }) => {
                const isExpired = endDate ? now > new Date(endDate) : false;
                const hasStarted = now >= new Date(startDate);
                const href = `/legalno/natjecaji/${slugify(name)}` as Route;

                return (
                    <ListItem
                        key={id}
                        selected={(pathname as Route) === href}
                        href={href}
                        label={name}
                        variant="outlined"
                        endDecorator={
                            <Chip
                                color={
                                    isExpired
                                        ? 'neutral'
                                        : hasStarted
                                          ? 'success'
                                          : 'warning'
                                }
                            >
                                {isExpired
                                    ? 'Završeno'
                                    : hasStarted
                                      ? 'U tijeku'
                                      : 'Uskoro'}
                            </Chip>
                        }
                    />
                );
            })}
        </List>
    );
}
