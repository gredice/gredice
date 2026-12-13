'use client';

import { Button } from '@gredice/ui/Button';
import { Reset } from '@gredice/ui/icons';

export function SandboxDebugActions({
    storageKey,
    gardens,
    selected,
}: {
    storageKey: string;
    gardens?: { id: string; label: string }[];
    selected?: string;
}) {
    const handleReset = () => {
        window.localStorage.removeItem(storageKey);
        window.location.reload();
    };

    return (
        <>
            {gardens && (
                <select
                    aria-label="Odaberi lokalni vrt"
                    className="h-9 max-w-36 rounded-lg border bg-card px-2 text-sm text-foreground sm:max-w-60"
                    value={selected ?? ''}
                    onChange={(event) => {
                        const url = new URL(window.location.href);
                        const id = event.currentTarget.value;
                        url.pathname = id
                            ? `/debug/winter/${id}`
                            : '/debug/sandbox';
                        url.searchParams.delete('winter');
                        window.location.assign(url.href);
                    }}
                >
                    <option value="">Moj vrt</option>
                    <optgroup label="Zimski vrtovi">
                        {gardens.map(({ id, label }) => (
                            <option key={id} value={id}>
                                {label}
                            </option>
                        ))}
                    </optgroup>
                </select>
            )}
            <Button
                onClick={handleReset}
                title="Vrati zadano"
                className="h-9 rounded-lg px-3 max-sm:w-9 max-sm:px-0"
                startDecorator={<Reset aria-hidden className="size-4" />}
                variant="soft"
            >
                <span className="max-sm:sr-only">Vrati zadano</span>
            </Button>
        </>
    );
}
