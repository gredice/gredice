import { useState } from 'react';

/** Keep a requested panel mounted so its dialog can finish closing and restore focus. */
export function useHasOpened(open: boolean) {
    const [hasOpened, setHasOpened] = useState(open);
    if (open && !hasOpened) setHasOpened(true);
    return open || hasOpened;
}
