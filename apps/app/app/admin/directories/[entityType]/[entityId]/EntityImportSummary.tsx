import { cx } from '@gredice/ui/utils';
import type { EntityImportResult } from '../../(actions)/entityImportResult';

export function EntityImportSummary({
    result,
}: {
    result: EntityImportResult;
}) {
    const fieldLists = [
        { label: 'Spremljeno', names: result.saved },
        { label: 'Bez promjene', names: result.unchanged },
        {
            label: 'Preskočeno jer ne postoji u ovom tipu zapisa',
            names: result.skipped,
        },
    ];

    return (
        <div
            role={result.success ? 'status' : 'alert'}
            className="space-y-1 text-sm wrap-anywhere"
        >
            <p className={cx(!result.success && 'text-red-600')}>
                {result.message}
            </p>
            {result.problems.length > 0 && (
                <ul className="list-disc space-y-1 pl-4">
                    {result.problems.map(({ name, message }) => (
                        <li key={name}>
                            {name}: {message}
                        </li>
                    ))}
                </ul>
            )}
            {fieldLists.map(
                ({ label, names }) =>
                    names.length > 0 && (
                        <p key={label}>
                            {label}: {names.join(', ')}
                        </p>
                    ),
            )}
        </div>
    );
}
