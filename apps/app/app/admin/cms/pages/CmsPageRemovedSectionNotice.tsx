import { Button } from '@gredice/ui/Button';
import { Typography } from '@gredice/ui/Typography';

export function CmsPageRemovedSectionNotice({
    sectionId,
    onUndo,
}: {
    /** The removed section, or `null` when there is nothing to undo. */
    sectionId: string | null;
    onUndo: () => void;
}) {
    return (
        // Always there, so that screen readers announce the text put in it.
        // While empty it takes no room among the fields.
        <div className="empty:absolute" role="status">
            {sectionId ? (
                <div
                    key={sectionId}
                    className="flex items-center justify-between gap-3 rounded-md border bg-muted/20 p-3"
                >
                    <Typography level="body2">Sekcija je uklonjena.</Typography>
                    <Button size="sm" variant="outlined" onClick={onUndo}>
                        Poništi
                    </Button>
                </div>
            ) : null}
        </div>
    );
}
