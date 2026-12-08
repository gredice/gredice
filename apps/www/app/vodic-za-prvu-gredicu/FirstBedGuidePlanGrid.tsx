import { Sprout } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';

/**
 * The 18 fields of a bed, three rows of six. A proposed plan fills 12 and
 * leaves 6 empty; which ones differs between proposals, so this pattern only
 * illustrates the proportion.
 */
const fields = [
    { id: 'a1', planted: true },
    { id: 'a2', planted: true },
    { id: 'a3', planted: false },
    { id: 'a4', planted: true },
    { id: 'a5', planted: true },
    { id: 'a6', planted: false },
    { id: 'b1', planted: true },
    { id: 'b2', planted: false },
    { id: 'b3', planted: true },
    { id: 'b4', planted: true },
    { id: 'b5', planted: false },
    { id: 'b6', planted: true },
    { id: 'c1', planted: false },
    { id: 'c2', planted: true },
    { id: 'c3', planted: true },
    { id: 'c4', planted: false },
    { id: 'c5', planted: true },
    { id: 'c6', planted: true },
];

const plantedFieldClassName = 'border-brand/40 bg-brand/15 text-brand';
const emptyFieldClassName = 'border-dashed border-muted-foreground/50';

/** Schematic of a proposed plan: 12 planted fields and 6 left empty. */
export function FirstBedGuidePlanGrid() {
    return (
        <div className="mx-auto flex w-full max-w-md flex-col gap-4">
            <div
                aria-hidden
                className="grid grid-cols-6 gap-1.5 rounded-xl border border-tertiary bg-card p-2.5 sm:gap-2 sm:p-3"
            >
                {fields.map((field) => (
                    <span
                        key={field.id}
                        className={cx(
                            'flex aspect-square items-center justify-center rounded-md border',
                            field.planted
                                ? plantedFieldClassName
                                : emptyFieldClassName,
                        )}
                    >
                        {field.planted ? <Sprout className="size-1/2" /> : null}
                    </span>
                ))}
            </div>
            <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-2 p-0 text-sm font-medium">
                <li className="flex items-center gap-2">
                    <span
                        aria-hidden
                        className={cx(
                            'size-4 rounded border',
                            plantedFieldClassName,
                        )}
                    />
                    12 predloženih sadnji
                </li>
                <li className="flex items-center gap-2">
                    <span
                        aria-hidden
                        className={cx(
                            'size-4 rounded border',
                            emptyFieldClassName,
                        )}
                    />
                    6 praznih polja
                </li>
            </ul>
        </div>
    );
}
