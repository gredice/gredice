import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { Field } from '../../shared/fields/Field';

/** A key that records are tied to: plain text to select and copy, not a field. */
export function ReadOnlyKey({
    label,
    value,
}: {
    label: string;
    value: string;
}) {
    return (
        <Stack spacing={1}>
            <Field
                name={label}
                mono
                value={<span className="break-all">{value}</span>}
            />
            <Typography level="body3">
                Ne može se mijenjati jer zapisi koriste ovu vrijednost.
            </Typography>
        </Stack>
    );
}
