'use client';

import { visibleSurveyQuestions } from '@gredice/js/surveys';
import { useEffect, useRef, useState } from 'react';
import { Button } from '../Button';
import { Card, CardContent, CardHeader, CardTitle } from '../Card';
import { Stack } from '../Stack';
import { Typography } from '../Typography';
import { SurveyQuestionField } from './SurveyQuestionField';
import type {
    SurveyAnswerState,
    SurveyAnswerValue,
    SurveyQuestionnaireQuestion,
} from './types';

function isLegacyDeliveryContactQuestion(
    surveyKey: string,
    question: SurveyQuestionnaireQuestion,
) {
    return (
        surveyKey === 'delivery_satisfaction' &&
        question.type === 'contact_info' &&
        question.key === 'contact_info'
    );
}

function visibleIntroDescription(
    description: string | null,
    hidesLegacyContactQuestion: boolean,
) {
    if (!hidesLegacyContactQuestion) return description;
    return description?.replace(', a kontakt podatke možeš preskočiti.', '.');
}

export function SurveyQuestionnaire({
    answers,
    contextLabel,
    error,
    fieldErrors = {},
    introDescription,
    introTitle,
    onAnswerChange,
    onSubmit,
    questions,
    submitDisabled,
    submitLabel = 'Pošalji odgovor',
    submitting,
    surveyKey,
    title,
}: {
    answers: SurveyAnswerState;
    contextLabel?: string;
    error?: string | null;
    fieldErrors?: Record<string, string>;
    introDescription: string | null;
    introTitle: string | null;
    onAnswerChange: (questionId: string, value: SurveyAnswerValue) => void;
    onSubmit?: () => void;
    questions: SurveyQuestionnaireQuestion[];
    submitDisabled?: boolean;
    submitLabel?: string;
    submitting?: boolean;
    surveyKey: string;
    title: string;
}) {
    const content = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (error) {
            const target = content.current?.querySelector<HTMLElement>(
                '[data-survey-error] input,[data-survey-error] textarea',
            );
            target?.focus();
            target?.scrollIntoView({ block: 'center' });
        }
    }, [error]);
    const visibleQuestions = visibleSurveyQuestions(
        questions,
        surveyKey,
        answers,
    );
    // A follow-up question that an answer reveals fades and rises in; the
    // questions the survey opens with simply show.
    const [openingQuestionIds] = useState(
        () => new Set(visibleQuestions.map((question) => question.id)),
    );
    const description = visibleIntroDescription(
        introDescription,
        questions.some((q) => isLegacyDeliveryContactQuestion(surveyKey, q)),
    );

    return (
        <Card className="mx-auto max-w-2xl bg-background">
            <CardHeader>
                <Stack spacing={2}>
                    <Typography level="body3" className="text-muted-foreground">
                        {contextLabel || 'Gredice anketa'}
                    </Typography>
                    <CardTitle>{introTitle ?? title}</CardTitle>
                    {description ? (
                        <Typography className="text-muted-foreground">
                            {description}
                        </Typography>
                    ) : null}
                </Stack>
                {visibleQuestions.some((q) => q.required) && (
                    <p className="mt-2 text-xs text-muted-foreground">
                        * Obavezno pitanje
                    </p>
                )}
                {surveyKey === 'delivery_satisfaction' && (
                    <p className="mt-2 text-sm">
                        Dovoljna je jedna ocjena ili komentar.
                    </p>
                )}
            </CardHeader>
            <CardContent>
                <div ref={content}>
                    <Stack spacing={6}>
                        {visibleQuestions.map((question, index) => {
                            const field = (
                                <SurveyQuestionField
                                    answer={answers[question.id]}
                                    error={
                                        fieldErrors[question.key] ??
                                        fieldErrors[question.id]
                                    }
                                    index={index}
                                    key={question.id}
                                    question={question}
                                    onAnswerChange={(value) =>
                                        onAnswerChange(question.id, value)
                                    }
                                />
                            );
                            return openingQuestionIds.has(question.id) ? (
                                field
                            ) : (
                                // Its row also opens from nothing, so the
                                // questions below ease down to make room.
                                <div
                                    className="grid grid-cols-[minmax(0,1fr)] grid-rows-[1fr] transition-[grid-template-rows,opacity,translate] duration-200 ease-out starting:grid-rows-[0fr] starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none"
                                    key={question.id}
                                >
                                    <div className="min-h-0 overflow-clip [overflow-clip-margin:0.5rem]">
                                        {field}
                                    </div>
                                </div>
                            );
                        })}

                        {surveyKey === 'delivery_satisfaction' &&
                            visibleQuestions.some((q) => {
                                const value = answers[q.id];
                                return (
                                    q.type === 'opinion_scale' &&
                                    typeof value === 'number' &&
                                    value <= 6
                                );
                            }) &&
                            visibleQuestions.some(
                                (q) =>
                                    q.settings.type === 'long_text' &&
                                    !q.settings.format &&
                                    !answers[q.id],
                            ) && (
                                <p className="text-sm text-muted-foreground">
                                    Ako želiš, u komentaru nam reci što nije
                                    prošlo dobro i kako ti možemo pomoći.
                                </p>
                            )}
                        {error ? (
                            <p role="alert" className="text-destructive">
                                {error}
                            </p>
                        ) : null}

                        <Button
                            type="button"
                            disabled={submitDisabled || submitting}
                            fullWidth
                            loading={submitting}
                            onClick={onSubmit}
                        >
                            {submitLabel}
                        </Button>
                    </Stack>
                </div>
            </CardContent>
        </Card>
    );
}
