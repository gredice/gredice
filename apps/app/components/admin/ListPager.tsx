import { Button } from '@gredice/ui/Button';
import type { Route } from 'next';
import { listHref } from '../../lib/utils/listQuery';

export function ListPager({
    path,
    query,
    hasNext,
}: {
    path: Route;
    query: Record<string, string | number> & { page: number };
    hasNext: boolean;
}) {
    const { page } = query;
    if (page === 1 && !hasNext) return null;
    return (
        <nav
            aria-label="Stranice rezultata"
            className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-3 sm:px-4"
        >
            <Button
                size="sm"
                className="min-h-11 md:min-h-8"
                variant="outlined"
                {...(page > 1
                    ? { href: listHref(path, { ...query, page: page - 1 }) }
                    : { disabled: true })}
            >
                Prethodna
            </Button>
            <span className="text-sm text-muted-foreground">
                Stranica {page}
            </span>
            <Button
                size="sm"
                className="min-h-11 md:min-h-8"
                variant="outlined"
                {...(hasNext
                    ? { href: listHref(path, { ...query, page: page + 1 }) }
                    : { disabled: true })}
            >
                Sljedeća
            </Button>
        </nav>
    );
}
