import { Button } from '@gredice/ui/Button';
import { useEffect, useRef, useState } from 'react';

export function DatabaseInlineNew({
    pending,
    add,
}: {
    pending: boolean;
    add: (title: string) => Promise<boolean>;
}) {
    const [title, setTitle] = useState('');
    const ref = useRef<HTMLInputElement>(null);
    const [restoreFocus, setRestoreFocus] = useState(false);
    useEffect(() => {
        if (!restoreFocus || pending) return;
        // A successful submission inserts a row above this control. Wait for
        // React to commit the new row before scrolling the input into view.
        if (
            document.activeElement === document.body ||
            document.activeElement === ref.current
        ) {
            ref.current?.focus();
            ref.current?.scrollIntoView({
                block: 'nearest',
                inline: 'nearest',
            });
        }
        setRestoreFocus(false);
    }, [pending, restoreFocus]);
    return (
        <form
            className="flex w-full max-w-sm items-center gap-1"
            onSubmit={async (event) => {
                event.preventDefault();
                if (!title.trim() || pending) return;
                if (await add(title.trim())) {
                    setTitle('');
                    setRestoreFocus(true);
                }
            }}
        >
            <input
                ref={ref}
                type="text"
                aria-label="Novi redak"
                placeholder="+ Novi redak"
                readOnly={pending}
                aria-busy={pending}
                value={title}
                maxLength={512}
                onChange={(event) => setTitle(event.target.value)}
                onKeyDown={(event) => {
                    if (!pending && event.key === 'Escape') {
                        setTitle('');
                        event.currentTarget.blur();
                    }
                }}
                className="h-9 min-w-0 flex-1 rounded px-2 text-sm hover:bg-muted focus:bg-field"
            />
            {title.trim() && (
                <Button size="xs" type="submit" disabled={pending}>
                    Dodaj redak
                </Button>
            )}
        </form>
    );
}
