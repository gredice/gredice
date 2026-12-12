'use client';
import { IconButton } from '@gredice/ui/IconButton';
import { Check, Link } from '@gredice/ui/icons';
import { useCopyKnowledgeLink } from './copyKnowledgeLink';

export function KnowledgeCopyLink({ id }: { id: string }) {
    const { copied, copy } = useCopyKnowledgeLink(id);
    return (
        <div className="flex min-w-0 items-center gap-1">
            <IconButton title="Kopiraj poveznicu" size="sm" onClick={copy}>
                {copied ? (
                    <Check className="size-4" />
                ) : (
                    <Link className="size-4" />
                )}
            </IconButton>
            {copied !== undefined && (
                <span
                    role="status"
                    className={copied ? 'sr-only' : 'text-xs text-destructive'}
                >
                    {copied
                        ? 'Poveznica je kopirana.'
                        : 'Kopiranje nije uspjelo.'}
                </span>
            )}
        </div>
    );
}
