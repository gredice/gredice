import {
    type NotSproutedPlanting,
    notSproutedConsequences,
} from '@gredice/js/plants';

/** Shown wherever an admin is about to save „Nije proklijala”. */
export function NotSproutedConsequences({
    planting,
    changedAt,
}: {
    planting: NotSproutedPlanting;
    changedAt: Date | string;
}) {
    return (
        <ul aria-live="polite" className="list-disc space-y-1 pl-5 text-sm">
            {notSproutedConsequences(planting, changedAt).map((consequence) => (
                <li key={consequence}>{consequence}</li>
            ))}
        </ul>
    );
}
