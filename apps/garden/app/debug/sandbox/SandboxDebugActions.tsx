'use client';

import { Button } from '@gredice/ui/Button';
import { Reset } from '@gredice/ui/icons';

export function SandboxDebugActions({ storageKey }: { storageKey: string }) {
    const handleReset = () => {
        window.localStorage.removeItem(storageKey);
        window.location.reload();
    };

    return (
        <Button
            onClick={handleReset}
            title="Vrati zadano"
            className="h-9 rounded-lg px-3 max-sm:w-9 max-sm:px-0"
            startDecorator={<Reset aria-hidden className="size-4" />}
            variant="soft"
        >
            <span className="max-sm:sr-only">Vrati zadano</span>
        </Button>
    );
}
