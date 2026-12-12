import type { SelectEntityTypeCategory } from '@gredice/storage';
import { Edit } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import { NoDataPlaceholder } from '@gredice/ui/NoDataPlaceholder';
import { EntityTypeIcon } from '../../../../components/admin/directories/EntityTypeIcon';
import { KnownPages } from '../../../../src/KnownPages';

/** Directory categories with a link to edit each one. */
export function DirectoryCategoriesList({
    categories,
}: {
    categories: Pick<
        SelectEntityTypeCategory,
        'id' | 'name' | 'label' | 'icon'
    >[];
}) {
    if (categories.length === 0) {
        return (
            <NoDataPlaceholder className="py-4">
                Još nema kategorija zapisa.
            </NoDataPlaceholder>
        );
    }

    return (
        <ul className="grid grid-cols-1 gap-2 @lg/settings:grid-cols-2 @3xl/settings:grid-cols-3">
            {categories.map((category) => (
                <li key={category.id} className="min-w-0">
                    <Link
                        href={KnownPages.DirectoryCategoryEdit(category.id)}
                        aria-label={`Uredi kategoriju ${category.label}`}
                        className="flex items-center gap-3 rounded-md border px-3 py-2 hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <EntityTypeIcon
                            icon={
                                category.icon ??
                                (category.label === 'Ostali'
                                    ? 'MoreHorizontal'
                                    : undefined)
                            }
                            className="size-4 shrink-0 text-muted-foreground"
                        />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                                {category.label}
                            </p>
                            <p className="truncate font-mono text-xs text-muted-foreground">
                                {category.name}
                            </p>
                        </div>
                        <Edit
                            aria-hidden
                            className="size-4 shrink-0 text-muted-foreground"
                        />
                    </Link>
                </li>
            ))}
        </ul>
    );
}
