import { useId } from 'react';
import { Typography } from '../Typography';
import { SurveyContactFields } from './SurveyContactFields';
import { SurveyOpinionScale } from './SurveyOpinionScale';
import { SurveyTextAnswer } from './SurveyTextAnswer';
import {
    isSurveyContactValue,
    type SurveyAnswerValue,
    type SurveyQuestionnaireQuestion,
} from './types';

export function SurveyQuestionField({
    answer,
    error,
    index,
    onAnswerChange,
    question,
}: {
    answer: SurveyAnswerValue;
    error?: string;
    index: number;
    onAnswerChange: (value: SurveyAnswerValue) => void;
    question: SurveyQuestionnaireQuestion;
}) {
    const id = useId();
    const errorId = error ? `${id}-error` : undefined;
    return (
        <fieldset
            className="min-w-0 space-y-2"
            aria-describedby={errorId}
            data-survey-error={error ? true : undefined}
        >
            <legend id={id} className="mb-2 min-w-0 wrap-anywhere">
                <Typography level="h6">
                    {index + 1}. {question.title}
                    {question.required ? ' *' : ''}
                </Typography>
            </legend>
            {question.description ? (
                <Typography level="body2" className="text-muted-foreground">
                    {question.description}
                </Typography>
            ) : null}

            {question.type === 'opinion_scale' &&
            question.settings.type === 'opinion_scale' ? (
                <SurveyOpinionScale
                    required={question.required}
                    errorId={errorId}
                    max={question.settings.max}
                    maxLabel={question.settings.maxLabel}
                    min={question.settings.min}
                    minLabel={question.settings.minLabel}
                    step={question.settings.step}
                    value={typeof answer === 'number' ? answer : undefined}
                    onChange={onAnswerChange}
                />
            ) : null}

            {question.type === 'long_text' &&
            question.settings.type === 'long_text' ? (
                <SurveyTextAnswer
                    settings={question.settings}
                    answer={answer}
                    onChange={onAnswerChange}
                    required={question.required}
                    labelId={id}
                    errorId={errorId}
                />
            ) : null}

            {question.type === 'contact_info' &&
            question.settings.type === 'contact_info' ? (
                <SurveyContactFields
                    errorId={errorId}
                    fields={question.settings.fields}
                    required={question.required && question.settings.requireAll}
                    value={isSurveyContactValue(answer) ? answer : {}}
                    onChange={onAnswerChange}
                />
            ) : null}

            {error ? (
                <p id={errorId} className="text-sm text-destructive">
                    {error}
                </p>
            ) : null}
        </fieldset>
    );
}
