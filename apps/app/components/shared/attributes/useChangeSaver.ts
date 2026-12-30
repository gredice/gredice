'use client';

import { unstable_rethrow } from 'next/navigation';
import { useState } from 'react';
import { createChangeSaver } from './changeSaver';

/**
 * Saves a field by itself and says when what it shows is not stored. A field
 * that also shows a newer stored value has to `load` it here too.
 */
export function useChangeSaver(loadedValue: string) {
    const [changes] = useState(() => createChangeSaver(loadedValue));
    const [error, setError] = useState<string | null>(null);

    async function save(value: string, send: () => Promise<unknown>) {
        try {
            await changes.save(value, send);
            setError(null);
        } catch (caught) {
            unstable_rethrow(caught);
            console.error('Saving a field failed', { error: caught });
            setError('Promjena nije spremljena. Pokušaj ponovno.');
        }
    }

    return { error, load: changes.load, save };
}
