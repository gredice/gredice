import { Button } from '@gredice/ui/Button';

export function DatabaseViewActions({
    draft,
    personal,
    shared,
    canEdit,
    pending,
    embedded,
    reset,
    save,
}: {
    draft: boolean;
    personal: boolean;
    shared: boolean;
    canEdit: boolean;
    pending: boolean;
    embedded: boolean;
    reset: () => void;
    save: (everyone: boolean) => void;
}) {
    if (!draft && !personal) return null;
    return (
        <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-xs text-muted-foreground">
                {draft ? 'Nacrt prikaza' : 'Samo za mene'}
            </span>
            {draft && (
                <Button
                    size="sm"
                    variant="outlined"
                    disabled={pending}
                    title="Dostupno samo vama na svim uređajima"
                    onClick={() => save(false)}
                >
                    Spremi za mene
                </Button>
            )}
            {canEdit && (
                <Button
                    size="sm"
                    variant="outlined"
                    disabled={pending}
                    onClick={() => save(true)}
                >
                    {embedded
                        ? shared
                            ? 'Spremi za sve u izvornoj bazi'
                            : 'Dodaj u izvornu bazu'
                        : 'Spremi za sve'}
                </Button>
            )}
            <Button
                size="sm"
                variant="plain"
                disabled={pending}
                onClick={reset}
            >
                {draft
                    ? 'Poništi prikaz'
                    : shared
                      ? 'Vrati zajednički prikaz'
                      : 'Ukloni osobni prikaz'}
            </Button>
        </div>
    );
}
