import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { Typography } from '@gredice/ui/Typography';
import { saveConflictMessage } from '../saveConflictMessage';
import type { useRecordSaves } from '../useRecordSaves';

const statusLabels = {
    conflict: 'Spremanje je zaustavljeno.',
    failed: 'Spremanje nije uspjelo.',
    saving: 'Spremanje u tijeku…',
    unsaved: 'Nespremljene promjene',
};

export function CmsPageSaveStatus({
    saves: { errors, isUnsaved, status, version },
}: {
    saves: ReturnType<typeof useRecordSaves>;
}) {
    const isStopped = status === 'failed' || status === 'conflict';

    return (
        <div className="space-y-1">
            <div className="flex items-center justify-between gap-3">
                <Typography level="body3" secondary>
                    Zadnje spremanje
                </Typography>
                <Typography
                    level="body3"
                    className={
                        isStopped ? 'text-right text-red-600' : 'text-right'
                    }
                    secondary={!isStopped}
                    semiBold={status !== 'saved'}
                >
                    {status === 'saved' ? (
                        <LocalDateTime
                            format={{
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit',
                            }}
                        >
                            {version}
                        </LocalDateTime>
                    ) : (
                        statusLabels[status]
                    )}
                </Typography>
            </div>
            {/* `SaveConflictNotice` already announces a conflict. */}
            {isStopped ? (
                <Typography
                    level="body3"
                    className="text-right text-red-600"
                    role={status === 'failed' ? 'alert' : undefined}
                >
                    {status === 'conflict'
                        ? saveConflictMessage('page', isUnsaved)
                        : errors.join(' ')}
                </Typography>
            ) : null}
        </div>
    );
}
