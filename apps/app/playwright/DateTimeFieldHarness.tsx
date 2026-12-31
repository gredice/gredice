import { type ComponentProps, useState } from 'react';
import { DateTimeField } from '../components/shared/fields/DateTimeField';

export function DateTimeFieldHarness(
    props: Pick<ComponentProps<typeof DateTimeField>, 'defaultValue' | 'max'>,
) {
    const [sent, setSent] = useState('');
    const [changed, setChanged] = useState<string | null>('bez promjene');

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                const value = new FormData(event.currentTarget).get('startAt');
                setSent(value === '' ? 'prazno' : String(value));
            }}
        >
            <DateTimeField
                {...props}
                name="startAt"
                label="Početak"
                onValueChange={setChanged}
            />
            <button type="submit">Spremi</button>
            <output aria-label="Poslano">{sent}</output>
            <output aria-label="Promjena">{changed ?? 'prazno'}</output>
        </form>
    );
}
