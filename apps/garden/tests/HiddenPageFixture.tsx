import { Activity, type PropsWithChildren } from 'react';

/** Hides what it holds the way Next.js hides a page the player has left. */
export function HiddenPageFixture({
    children,
    hidden = false,
}: PropsWithChildren<{ hidden?: boolean }>) {
    return (
        <div>
            <Activity mode={hidden ? 'hidden' : 'visible'}>{children}</Activity>
        </div>
    );
}
