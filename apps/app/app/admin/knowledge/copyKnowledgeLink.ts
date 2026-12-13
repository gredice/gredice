import { useEffect, useState } from 'react';

export function useCopyKnowledgeLink(id: string) {
    const [copied, setCopied] = useState<boolean>();
    useEffect(() => {
        if (copied === undefined) return;
        const timer = window.setTimeout(() => setCopied(undefined), 2500);
        return () => window.clearTimeout(timer);
    }, [copied]);
    return {
        copied,
        copy: () => {
            void copyKnowledgeLink(id).then(setCopied);
        },
    };
}

export async function copyKnowledgeLink(id: string) {
    try {
        await navigator.clipboard.writeText(
            new URL(
                `/knowledge/${encodeURIComponent(id)}`,
                window.location.origin,
            ).href,
        );
        return true;
    } catch {
        return false;
    }
}
