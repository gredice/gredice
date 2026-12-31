import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { useState } from 'react';

export function ButtonDefaultTypeHarness() {
    const [sent, setSent] = useState(0);

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                setSent((count) => count + 1);
            }}
        >
            <Button>Odustani</Button>
            <IconButton aria-label="Ukloni stavku">×</IconButton>
            <Button type="submit">Spremi</Button>
            <output>{sent}</output>
        </form>
    );
}
