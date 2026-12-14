import type { SurveyContactValue } from './types';

function contactFieldLabel(field: string) {
    return (
        {
            email: 'E-pošta',
            first_name: 'Ime',
            last_name: 'Prezime',
            phone: 'Telefon',
        }[field] ?? field
    );
}

function contactFieldKey(field: string): keyof SurveyContactValue {
    if (field === 'first_name') return 'firstName';
    if (field === 'last_name') return 'lastName';
    if (field === 'phone') return 'phone';
    return 'email';
}

export function SurveyContactFields({
    fields,
    required,
    errorId,
    onChange,
    value,
}: {
    errorId?: string;
    required?: boolean;
    fields: Array<'first_name' | 'last_name' | 'phone' | 'email'>;
    onChange: (value: SurveyContactValue) => void;
    value: SurveyContactValue;
}) {
    return (
        <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((field) => {
                const key = contactFieldKey(field);
                return (
                    <label className="space-y-1" key={field}>
                        <span className="block text-sm font-medium text-foreground">
                            {contactFieldLabel(field)}
                        </span>
                        <input
                            className="h-11 w-full rounded-xl border bg-field px-3 text-base outline-hidden focus:border-ring focus:ring-2 focus:ring-ring/30"
                            required={required}
                            aria-invalid={Boolean(errorId)}
                            aria-describedby={errorId}
                            autoComplete={
                                field === 'first_name'
                                    ? 'given-name'
                                    : field === 'last_name'
                                      ? 'family-name'
                                      : field === 'phone'
                                        ? 'tel'
                                        : 'email'
                            }
                            type={
                                field === 'email'
                                    ? 'email'
                                    : field === 'phone'
                                      ? 'tel'
                                      : 'text'
                            }
                            value={value[key] ?? ''}
                            onChange={(event) =>
                                onChange({
                                    ...value,
                                    [key]: event.target.value,
                                })
                            }
                        />
                    </label>
                );
            })}
        </div>
    );
}
