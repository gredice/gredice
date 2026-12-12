import { Input } from '../Input';
import { Calendar } from '../icons';

export function DateRangeOption({
    name,
    value,
    onChange,
}: {
    name: string;
    value: string;
    onChange: (value: string) => void;
}) {
    const active = value.includes('..');
    const [start, end] = value.split('..');
    return (
        <>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent md:min-h-9">
                <input
                    className="size-4 accent-primary"
                    type="radio"
                    name={name}
                    checked={active}
                    onChange={() => onChange('..')}
                />
                Prilagođeno razdoblje
                <Calendar
                    aria-hidden
                    className="ml-auto size-4 text-muted-foreground"
                />
            </label>
            {active && (
                <div className="space-y-2 px-2 pb-3">
                    <Input
                        type="date"
                        label="Od"
                        fullWidth
                        max={end || undefined}
                        value={start}
                        onChange={(event) =>
                            onChange([event.target.value, end].join('..'))
                        }
                    />
                    <Input
                        type="date"
                        label="Do"
                        fullWidth
                        min={start || undefined}
                        value={end}
                        onChange={(event) =>
                            onChange([start, event.target.value].join('..'))
                        }
                    />
                    {start && end && start > end && (
                        <p role="alert" className="text-sm text-destructive">
                            Završni datum mora biti na dan početka ili poslije
                            njega.
                        </p>
                    )}
                </div>
            )}
        </>
    );
}
