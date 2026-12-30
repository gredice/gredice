import { Input } from '@gredice/ui/Input';
import { Typography } from '@gredice/ui/Typography';
import { useId } from 'react';

/** Unit price of an offer line, marked while its price is unknown. */
export function UnitPriceField({
    isMissing,
    label,
    onValueChange,
    value,
}: {
    isMissing: boolean;
    label: string;
    onValueChange: (value: string) => void;
    value: string;
}) {
    const noteId = useId();

    return (
        <>
            <Input
                aria-describedby={isMissing ? noteId : undefined}
                aria-invalid={isMissing}
                aria-label={label}
                type="number"
                step="0.01"
                value={value}
                onChange={(event) => onValueChange(event.target.value)}
                required
                fullWidth
            />
            {isMissing && (
                <Typography id={noteId} level="body3" color="danger">
                    Cijena nije poznata. Upiši je prije spremanja.
                </Typography>
            )}
        </>
    );
}
