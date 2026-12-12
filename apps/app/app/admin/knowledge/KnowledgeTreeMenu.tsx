import {
    Bookmark,
    Check,
    Close,
    Delete,
    Duplicate,
    Edit,
    Link,
    MoreHorizontal,
    Move,
} from '@gredice/ui/icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { useCopyKnowledgeLink } from './copyKnowledgeLink';
import type { Summary } from './knowledgeModel';

export type PageCommand = 'rename' | 'duplicate' | 'trash';

export function KnowledgeTreeMenu({
    row,
    favorite,
    onFavorite,
    onMove,
    onCommand,
}: {
    row: Summary;
    favorite?: boolean;
    onFavorite?: () => void;
    onMove?: () => void;
    onCommand?: (action: PageCommand) => void;
}) {
    const { copied, copy } = useCopyKnowledgeLink(row.id);
    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                className="flex size-7 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring data-[popup-open]:bg-secondary"
                title={`Radnje · ${row.title}`}
                aria-label={`Radnje · ${row.title}`}
            >
                {copied === undefined ? (
                    <MoreHorizontal className="size-4" />
                ) : copied ? (
                    <Check className="size-4 text-primary" />
                ) : (
                    <Close className="size-4 text-destructive" />
                )}
                {copied !== undefined && (
                    <span role="status" className="sr-only">
                        {copied
                            ? 'Poveznica je kopirana.'
                            : 'Kopiranje nije uspjelo.'}
                    </span>
                )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="ph-no-capture">
                <DropdownMenuItem onSelect={copy}>
                    <Link className="mr-2 size-4" /> Kopiraj poveznicu
                </DropdownMenuItem>
                {onFavorite && (
                    <DropdownMenuItem onSelect={onFavorite}>
                        <Bookmark className="mr-2 size-4" />
                        {favorite ? 'Ukloni iz omiljenih' : 'Dodaj u omiljene'}
                    </DropdownMenuItem>
                )}
                {onCommand && (
                    <>
                        {onFavorite && <DropdownMenuSeparator />}
                        <DropdownMenuItem onSelect={() => onCommand('rename')}>
                            <Edit className="mr-2 size-4" />
                            Preimenuj
                        </DropdownMenuItem>
                        {!row.isPlanner && (
                            <DropdownMenuItem
                                onSelect={() => onCommand('duplicate')}
                            >
                                <Duplicate className="mr-2 size-4" />
                                Dupliciraj
                            </DropdownMenuItem>
                        )}
                        {onMove && (
                            <DropdownMenuItem onSelect={onMove}>
                                <Move className="mr-2 size-4" />
                                Premjesti
                            </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            className="text-red-700 dark:text-red-300"
                            onSelect={() => onCommand('trash')}
                        >
                            <Delete className="mr-2 size-4" />
                            Premjesti u smeće
                        </DropdownMenuItem>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
