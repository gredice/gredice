import type { SurveyCondition } from '@gredice/js/surveys';
import type { SurveyQuestionFormState } from './surveyDefinitionFormModel';

export function SurveyConditionEditor({
    previous,
    condition,
    onChange,
}: {
    previous: SurveyQuestionFormState[];
    condition?: SurveyCondition;
    onChange: (condition?: SurveyCondition) => void;
}) {
    const options = previous.filter(
        (q) =>
            q.key &&
            (q.type === 'opinion_scale' ||
                (q.type === 'long_text' && q.format === 'single_choice')),
    );
    if (!options.length && !condition) return null;
    const parent = options.find((q) => q.key === condition?.questionKey);
    return (
        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <label>
                Prikaži pitanje
                <select
                    className="mt-1 h-10 w-full rounded-md border bg-field px-2"
                    value={condition?.questionKey ?? ''}
                    onChange={(event) => {
                        const q = options.find(
                            (item) => item.key === event.target.value,
                        );
                        onChange(
                            !q
                                ? undefined
                                : q.type === 'opinion_scale'
                                  ? { questionKey: q.key, atMost: q.opinionMin }
                                  : {
                                        questionKey: q.key,
                                        equals: q.options?.[0]?.trim() ?? '',
                                    },
                        );
                    }}
                >
                    <option value="">Uvijek</option>
                    {condition && !parent && (
                        <option value={condition.questionKey}>
                            Odaberi ranije pitanje
                        </option>
                    )}
                    {options.map((q) => (
                        <option key={q.id} value={q.key}>
                            Ako · {q.title}
                        </option>
                    ))}
                </select>
            </label>
            {parent &&
                condition &&
                ('atMost' in condition ? (
                    <label>
                        Ocjena do uključivo
                        <input
                            className="mt-1 h-10 w-full rounded-md border bg-field px-2"
                            type="number"
                            min={parent.opinionMin}
                            max={parent.opinionMax}
                            value={condition.atMost}
                            onChange={(e) =>
                                onChange({
                                    questionKey: parent.key,
                                    atMost: Number(e.target.value),
                                })
                            }
                        />
                    </label>
                ) : (
                    <label>
                        Odgovor je
                        <select
                            className="mt-1 h-10 w-full rounded-md border bg-field px-2"
                            value={condition.equals}
                            onChange={(e) =>
                                onChange({
                                    questionKey: parent.key,
                                    equals: e.target.value,
                                })
                            }
                        >
                            {parent.options
                                ?.map((o) => o.trim())
                                .filter(Boolean)
                                .map((o) => (
                                    <option key={o} value={o}>
                                        {o}
                                    </option>
                                ))}
                        </select>
                    </label>
                ))}
        </div>
    );
}
