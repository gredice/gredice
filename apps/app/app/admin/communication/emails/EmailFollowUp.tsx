'use client';

import { Button } from '@gredice/ui/Button';
import { Edit } from '@gredice/ui/icons';
import type { MouseEvent } from 'react';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { useEmailDraft } from '../EmailDraftProvider';
import type { emailListQuery } from './emailListQuery';

export function EmailFollowUp({
    address,
    query,
}: {
    address: string;
    query: ReturnType<typeof emailListQuery>;
}) {
    const { edit, hasDraft } = useEmailDraft();
    if (hasDraft) return null;
    return (
        <Button
            size="sm"
            variant="outlined"
            href={listHref(KnownPages.CommunicationEmails, {
                ...query,
                compose: '1',
            })}
            title={`Piši na ${address}`}
            onClick={(event: MouseEvent<HTMLAnchorElement>) => {
                if (
                    !event.ctrlKey &&
                    !event.metaKey &&
                    !event.shiftKey &&
                    !event.altKey
                )
                    edit({ to: `${address},` });
            }}
            startDecorator={<Edit className="size-4" />}
        >
            Piši primatelju
        </Button>
    );
}
