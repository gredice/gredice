import { useEffect, useState } from 'react';

const dateTime = new Intl.DateTimeFormat('hr-HR', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Zagreb',
});

export function SocialStoryExpiry({ expiresAt }: { expiresAt: Date }) {
    const [expired, setExpired] = useState(false);
    useEffect(() => {
        let timer: number | undefined;
        function checkExpiry() {
            const remaining = expiresAt.getTime() - Date.now();
            setExpired(remaining <= 0);
            if (remaining > 0) {
                timer = window.setTimeout(
                    checkExpiry,
                    Math.min(remaining, 86_400_000),
                );
            }
        }
        checkExpiry();
        return () => window.clearTimeout(timer);
    }, [expiresAt]);

    return (
        <p className="text-xs text-muted-foreground">
            {expired ? 'Isteklo (procjena)' : 'Procijenjeni istek'} ·{' '}
            <time dateTime={expiresAt.toISOString()} title="24 sata od objave">
                {dateTime.format(expiresAt)}
            </time>
        </p>
    );
}
