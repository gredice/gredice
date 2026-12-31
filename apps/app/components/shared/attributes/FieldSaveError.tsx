import { Typography } from '@gredice/ui/Typography';

/** Stays under a field until the next change of it is saved. */
export function FieldSaveError({ error }: { error: string | null }) {
    return error ? (
        <Typography level="body3" color="danger" role="alert">
            {error}
        </Typography>
    ) : null;
}
