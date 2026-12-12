'use client';

import { Button } from '@gredice/ui/Button';
import { type ReactNode, useState } from 'react';

const pageSize = 25;

// The scrollable cards show only a handful of items at once. Mount older
// history on demand so the initial render doesn't hydrate hundreds of controls.
export function RaisedBedHistory<T>({
    items,
    children,
}: {
    items: T[];
    children: (visible: T[]) => ReactNode;
}) {
    const [limit, setLimit] = useState(pageSize);
    return (
        <>
            {children(items.slice(0, limit))}
            {limit < items.length && (
                <div className="border-t p-3">
                    <Button
                        type="button"
                        variant="outlined"
                        size="sm"
                        className="w-full"
                        onClick={() =>
                            setLimit((current) => current + pageSize)
                        }
                    >
                        Učitaj još ({items.length - limit})
                    </Button>
                </div>
            )}
        </>
    );
}
