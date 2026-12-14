import { isChoiceFormat } from '@gredice/js/surveys';
import { useId } from 'react';
import type { SurveyAnswerValue, SurveyQuestionSettings } from './types';
export function SurveyTextAnswer({
    settings,
    answer,
    onChange,
    labelId,
    errorId,
    required,
}: {
    settings: Extract<SurveyQuestionSettings, { type: 'long_text' }>;
    answer: SurveyAnswerValue;
    onChange: (answer: SurveyAnswerValue) => void;
    labelId: string;
    errorId?: string;
    required: boolean;
}) {
    const name = useId();
    const { format, options } = settings;
    const a11y = {
        'aria-invalid': Boolean(errorId),
        'aria-describedby': errorId,
    };
    if (isChoiceFormat(format)) {
        const multiple = format === 'multiple_choice';
        const selected = Array.isArray(answer) ? answer : [];
        return (
            <div className="space-y-2">
                {options?.map((option) => (
                    <label
                        key={option}
                        className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border bg-card px-3 py-2 has-checked:border-primary has-checked:bg-muted"
                    >
                        <input
                            {...a11y}
                            className="size-4 shrink-0 accent-primary"
                            type={multiple ? 'checkbox' : 'radio'}
                            name={name}
                            required={!multiple && required}
                            checked={
                                multiple
                                    ? selected.includes(option)
                                    : answer === option
                            }
                            onChange={(event) =>
                                onChange(
                                    multiple
                                        ? event.target.checked
                                            ? [...selected, option]
                                            : selected.filter(
                                                  (v) => v !== option,
                                              )
                                        : option,
                                )
                            }
                        />
                        <span className="min-w-0 wrap-anywhere">{option}</span>
                    </label>
                ))}
                {!multiple && !required && typeof answer === 'string' && (
                    <button
                        type="button"
                        className="text-sm underline"
                        onClick={() => onChange(undefined)}
                    >
                        Poništi odabir
                    </button>
                )}
            </div>
        );
    }
    const props = {
        ...a11y,
        'aria-labelledby': labelId,
        required,
        placeholder: settings.placeholder ?? undefined,
        value: typeof answer === 'string' ? answer : '',
        maxLength: settings.maxLength,
        className:
            'min-h-11 w-full rounded-xl border bg-field px-3 py-2 text-base outline-hidden focus:border-ring focus:ring-2 focus:ring-ring/30',
    };
    if (format)
        return (
            <input
                {...props}
                inputMode={format === 'postal_code' ? 'numeric' : 'text'}
                autoComplete={
                    format === 'street'
                        ? 'address-line1'
                        : format === 'city'
                          ? 'address-level2'
                          : format === 'postal_code'
                            ? 'postal-code'
                            : 'off'
                }
                onChange={(event) => onChange(event.target.value)}
            />
        );
    return (
        <textarea
            {...props}
            rows={3}
            onChange={(event) => onChange(event.target.value)}
        />
    );
}
