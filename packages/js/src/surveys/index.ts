export type SurveyCondition =
    | { questionKey: string; equals: string }
    | { questionKey: string; atMost: number };

export type SurveyTextFormat =
    | 'short_text'
    | 'single_choice'
    | 'multiple_choice'
    | 'street'
    | 'postal_code'
    | 'city';

export type SurveyQuestionSettings = { showWhen?: SurveyCondition } & (
    | {
          type: 'opinion_scale';
          min: number;
          max: number;
          step?: number;
          minLabel?: string | null;
          maxLabel?: string | null;
      }
    | {
          type: 'long_text';
          maxLength?: number;
          placeholder?: string | null;
          format?: SurveyTextFormat;
          options?: string[];
      }
    | {
          type: 'contact_info';
          fields: Array<'first_name' | 'last_name' | 'phone' | 'email'>;
          phoneDefaultCountry?: string | null;
          requireAll?: boolean;
      }
);

export const surveyFormatLabels = {
    short_text: 'Kratki tekst',
    single_choice: 'Jedan odabir',
    multiple_choice: 'Višestruki odabir',
    street: 'Ulica i kućni broj',
    postal_code: 'Poštanski broj (HR)',
    city: 'Mjesto',
} satisfies Record<SurveyTextFormat, string>;

export function isSurveyTextFormat(value: unknown): value is SurveyTextFormat {
    return (
        typeof value === 'string' && Object.hasOwn(surveyFormatLabels, value)
    );
}

export function isChoiceFormat(format?: SurveyTextFormat) {
    return format === 'single_choice' || format === 'multiple_choice';
}

// Conditions only refer to earlier questions. A hidden parent cannot reveal descendants.
export function surveyQuestionVisible(
    condition: SurveyCondition | undefined,
    values: ReadonlyMap<string, unknown>,
) {
    if (!condition) return true;
    const answer = values.get(condition.questionKey);
    return 'equals' in condition
        ? answer === condition.equals
        : typeof answer === 'number' && answer <= condition.atMost;
}

export function visibleSurveyQuestions<
    Q extends {
        key: string;
        type: string;
        settings: SurveyQuestionSettings;
        sortOrder: number;
        id: string;
    },
>(questions: Q[], surveyKey: string, answers: Record<string, unknown>) {
    const values = new Map<string, unknown>();
    return questions
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .filter((question) => {
            if (
                surveyKey === 'delivery_satisfaction' &&
                question.type === 'contact_info' &&
                question.key === 'contact_info'
            )
                return false;
            if (!surveyQuestionVisible(question.settings.showWhen, values))
                return false;
            values.set(question.key, answers[question.id]);
            return true;
        });
}

export function displaySurveyText(
    value: string,
    settings: SurveyQuestionSettings,
) {
    if (
        settings.type === 'long_text' &&
        settings.format === 'multiple_choice'
    ) {
        try {
            const decoded: unknown = JSON.parse(value);
            if (
                Array.isArray(decoded) &&
                decoded.every((v) => typeof v === 'string')
            )
                return decoded.join(', ');
        } catch {
            return value;
        }
    }
    return value;
}
