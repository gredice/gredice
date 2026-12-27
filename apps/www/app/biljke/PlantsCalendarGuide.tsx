import { Chip } from '@gredice/ui/Chip';
import { Info } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import {
    type CalendarActivity,
    calendarActivities,
    calendarActivityKeys,
} from '../../lib/plants/calendarActivities';

const descriptions = {
    propagating: 'Na zaštićenom mjestu siješ sjeme za presadnice.',
    sowing: 'Sjeme siješ izravno u gredicu. Kod češnjaka sadiš češnjeve.',
    planting: 'Presadnice premještaš u gredicu.',
    harvest: 'Urod bi mogao biti spreman za branje.',
} satisfies Record<CalendarActivity, string>;

export function PlantsCalendarGuide() {
    return (
        <details className="group/guide contents [&::details-content]:col-span-full [&:not([open])::details-content]:hidden">
            <summary
                className="inline-flex cursor-pointer list-none rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden"
                aria-label="Kako čitati kalendar?"
                title="Kako čitati kalendar?"
            >
                <Chip
                    size="sm"
                    className="min-h-7 hover:bg-muted group-open/guide:bg-primary/10"
                >
                    <Info aria-hidden className="size-4" />
                    <span className="max-sm:sr-only">
                        Kako čitati kalendar?
                    </span>
                </Chip>
            </summary>
            <div className="col-span-full w-full border-t px-1 pt-3 pb-1">
                <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {calendarActivityKeys.map((key) => (
                        <div key={key}>
                            <dt className="mb-1 font-semibold">
                                <span
                                    aria-hidden
                                    className={cx(
                                        'mr-2 inline-block h-1.5 w-4 rounded-full align-middle',
                                        calendarActivities[key].color,
                                    )}
                                />
                                {calendarActivities[key].name}
                            </dt>
                            <dd>{descriptions[key]}</dd>
                        </div>
                    ))}
                </dl>
                <p className="mt-3 text-muted-foreground">
                    Termini su okvirni. Prazno polje znači da termin nije
                    naveden. Prije sjetve provjeri sortu, temperaturu tla i
                    prognozu.
                </p>
            </div>
        </details>
    );
}
