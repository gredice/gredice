import { Alert } from '@gredice/ui/Alert';
import { saveConflictMessage } from './saveConflictMessage';

/** Stays in view while the form scrolls, because an editor can be very long. */
export function SaveConflictNotice({
    hasUnsavedChanges,
    record,
}: {
    hasUnsavedChanges: boolean;
    record: Parameters<typeof saveConflictMessage>[0];
}) {
    return (
        <Alert className="sticky top-2 z-30 shadow-md" color="danger">
            {saveConflictMessage(record, hasUnsavedChanges)}
        </Alert>
    );
}
