import { type PropsWithChildren, Suspense, useSyncExternalStore } from 'react';
import type { EntityGridStream } from '../../viewers/entityGridStream';

export function EntityGridBlock({
    children,
    name,
    stream,
}: PropsWithChildren<{ name: string; stream: EntityGridStream }>) {
    const ready = useSyncExternalStore(stream.subscribe, () =>
        stream.canMount(name),
    );
    return ready ? <Suspense fallback={null}>{children}</Suspense> : null;
}
