'use client';

import { CloudCheck, CloudUpload, LinkOff } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import Link from 'next/link';
import { OperationCompletionReview } from '../../app/sync/OperationCompletionReview';
import { useOperationCompletionSync } from './OperationCompletionSyncContext';
import { useFarmOnline } from './useFarmOnline';

export function OperationCompletionSyncButton() {
    const sync = useOperationCompletionSync();
    const online = useFarmOnline();
    const count =
        sync?.items.filter((item) => item.state !== 'server_confirmed')
            .length ?? 0;
    const label = count
        ? `Slanje i potvrde · ${count} za slanje`
        : 'Slanje i potvrde';
    const style = 'farm-icon-action relative w-auto min-w-11 gap-1 text-sm';
    if (!online) {
        return (
            <Modal
                title="Slanje i potvrde"
                trigger={
                    <button
                        type="button"
                        className={style}
                        aria-label="Slanje i potvrde · Bez veze"
                    >
                        <LinkOff className="size-5" />
                        <span className="text-xs">Bez veze</span>
                    </button>
                }
            >
                <h2 className="farm-dialog-title mb-4 pr-8">
                    Slanje i potvrde
                </h2>
                <OperationCompletionReview />
            </Modal>
        );
    }
    return (
        <Link
            href="/sync"
            data-farm-analytics="navigation"
            data-farm-navigation-destination="sync"
            data-farm-navigation-source="top_bar"
            prefetch={false}
            aria-label={label}
            title={label}
            className={style}
        >
            {count ? (
                <>
                    <CloudUpload className="size-5" aria-hidden />
                    <span className="absolute right-0 top-0 rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground">
                        {count}
                    </span>
                </>
            ) : (
                <CloudCheck className="size-5" aria-hidden />
            )}
        </Link>
    );
}
