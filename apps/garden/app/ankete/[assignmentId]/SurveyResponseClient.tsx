'use client';

import { clientAuthenticated } from '@gredice/client';
import { gameRiseInClassName } from '@gredice/game/game-motion';
import { formatDeliveryCount } from '@gredice/js/i18n';
import { visibleSurveyQuestions } from '@gredice/js/surveys';
import { Button } from '@gredice/ui/Button';
import { Row } from '@gredice/ui/Row';
import { Spinner } from '@gredice/ui/Spinner';
import {
    hasSurveyContactValue,
    type SurveyAnswerState,
    type SurveyAnswerValue,
    SurveyQuestionnaire,
    type SurveyQuestionnaireQuestion,
    SurveyStateCard,
} from '@gredice/ui/SurveyQuestionnaire';
import { Typography } from '@gredice/ui/Typography';
import { useEffect, useRef, useState } from 'react';

type SurveyRuntime = {
    assignment: {
        shared?: boolean;
        context?: { monthKey?: string; deliveryCount?: number };
        expiresAt: string | null;
        id: string;
        status: 'pending' | 'started' | 'submitted' | 'expired' | 'canceled';
    };
    questions: SurveyQuestionnaireQuestion[];
    response: { id: string } | null;
    survey: {
        key: string;
        title: string;
    };
    version: {
        introDescription: string | null;
        introTitle: string | null;
        thankYouDescription: string | null;
        thankYouTitle: string | null;
        title: string;
    };
};

function assignmentUrl(assignmentId: string) {
    return `/api/gredice/api/surveys/assignments/${encodeURIComponent(
        assignmentId,
    )}`;
}

async function readJson<T>(response: Response) {
    return (await response.json()) as T;
}

function assignmentLabel({ assignment }: SurveyRuntime) {
    const { monthKey, deliveryCount } = assignment.context ?? {};
    const month =
        monthKey && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey)
            ? new Date(`${monthKey}-01T12:00:00Z`).toLocaleDateString('hr-HR', {
                  year: 'numeric',
                  month: 'long',
              })
            : null;
    return [
        month || 'Gredice anketa',
        deliveryCount ? formatDeliveryCount(deliveryCount) : null,
        assignment.shared ? 'Jedan odgovor po računu' : null,
        assignment.expiresAt
            ? `Do ${new Date(assignment.expiresAt).toLocaleString('hr-HR')}`
            : null,
    ]
        .filter(Boolean)
        .join(' · ');
}

export function SurveyResponseClient({
    assignmentId,
}: {
    assignmentId: string;
}) {
    const [runtime, setRuntime] = useState<SurveyRuntime | null>(null);
    const [answers, setAnswers] = useState<SurveyAnswerState>({});
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [error, setError] = useState<string | null>(null);
    const started = useRef(false);
    const [wrongAccount, setWrongAccount] = useState(false);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    // The form that had focus is gone once an answer is sent: focus moves to
    // the thanks, so keyboard and screen reader users land on it.
    const thanksTitle = useRef<HTMLHeadingElement>(null);
    useEffect(() => {
        if (submitted) thanksTitle.current?.focus();
    }, [submitted]);

    useEffect(() => {
        let canceled = false;

        async function loadSurvey() {
            setLoading(true);
            setError(null);
            try {
                const response = await fetch(assignmentUrl(assignmentId), {
                    cache: 'no-store',
                    credentials: 'include',
                });
                if (!response.ok) {
                    if (!canceled) setWrongAccount(response.status === 404);
                    if (!canceled)
                        setError(
                            response.status === 404
                                ? 'Provjeri poveznicu i je li odabran račun na koji je poslana anketa.'
                                : response.status === 401
                                  ? 'Prijavi se ponovno kako bi otvorio anketu.'
                                  : 'Učitavanje nije uspjelo. Provjeri vezu i pokušaj ponovno.',
                        );
                    return;
                }
                const nextRuntime = await readJson<SurveyRuntime>(response);
                if (canceled) return;
                setRuntime(nextRuntime);
            } catch {
                if (!canceled)
                    setError(
                        'Učitavanje nije uspjelo. Provjeri vezu i pokušaj ponovno.',
                    );
            } finally {
                if (!canceled) {
                    setLoading(false);
                }
            }
        }

        void loadSurvey();

        return () => {
            canceled = true;
        };
    }, [assignmentId]);

    function setAnswer(questionId: string, value: SurveyAnswerValue) {
        if (!runtime || submitting) return;
        if (!started.current && runtime.assignment.status === 'pending') {
            started.current = true;
            void fetch(`${assignmentUrl(assignmentId)}/start`, {
                credentials: 'include',
                method: 'POST',
            })
                .then((response) => {
                    if (!response.ok) started.current = false;
                })
                .catch(() => {
                    started.current = false;
                });
        }
        setError(null);
        const updated = { ...answers, [questionId]: value };
        const visible = visibleSurveyQuestions(
            runtime.questions,
            runtime.survey.key,
            updated,
        );
        setAnswers(
            Object.fromEntries(visible.map((q) => [q.id, updated[q.id]])),
        );
        setFieldErrors((current) => {
            const next = { ...current };
            for (const q of runtime.questions) {
                if (q.id === questionId || !visible.includes(q)) {
                    delete next[q.id];
                    delete next[q.key];
                }
            }
            return next;
        });
    }

    async function handleSubmit() {
        if (!runtime || submitting) return;
        const questions = visibleSurveyQuestions(
            runtime.questions,
            runtime.survey.key,
            answers,
        );
        setSubmitting(true);
        setError(null);
        setFieldErrors({});
        try {
            const payload = {
                answers: questions.map((question) => ({
                    questionId: question.id,
                    questionKey: question.key,
                    value:
                        question.type === 'contact_info' &&
                        !hasSurveyContactValue(answers[question.id])
                            ? null
                            : (answers[question.id] ?? null),
                })),
                metadata: {
                    submittedFrom: 'garden_survey_route',
                },
            };
            const response = await fetch(
                `${assignmentUrl(assignmentId)}/submit`,
                {
                    body: JSON.stringify(payload),
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    method: 'POST',
                },
            );
            const result = await readJson<{
                fieldErrors?: Record<string, string>;
                message?: string;
                ok?: boolean;
                status?: string;
            }>(response);
            if (!response.ok || result.ok === false) {
                if (
                    result.status === 'already_submitted' ||
                    result.status === 'expired'
                ) {
                    setRuntime({
                        ...runtime,
                        assignment: {
                            ...runtime.assignment,
                            status:
                                result.status === 'expired'
                                    ? 'expired'
                                    : 'submitted',
                        },
                    });
                    return;
                }
                setFieldErrors(result.fieldErrors ?? {});
                setError(
                    result.status === 'invalid'
                        ? (result.message ?? 'Provjeri odgovore.')
                        : response.status === 401
                          ? 'Prijava je istekla. Prijavi se ponovno.'
                          : 'Odgovor nije poslan. Pokušaj ponovno.',
                );
                return;
            }
            setSubmitted(true);
        } catch {
            setError('Slanje nije potvrđeno. Provjeri vezu i pokušaj ponovno.');
        } finally {
            setSubmitting(false);
        }
    }

    if (loading) {
        return (
            <div className="mx-auto flex min-h-[calc(100dvh-3rem)] max-w-lg items-center justify-center">
                <Row spacing={3} className="items-center">
                    <Spinner loading loadingLabel="Učitavanje ankete" />
                    <Typography>Učitavanje ankete...</Typography>
                </Row>
            </div>
        );
    }

    if (error && !runtime) {
        return (
            <div className="mx-auto max-w-lg space-y-3">
                <SurveyStateCard
                    backHref="/"
                    backLabel="Natrag u vrt"
                    title="Anketa nije dostupna"
                    description={error}
                />
                <Button fullWidth onClick={() => window.location.reload()}>
                    Pokušaj ponovno
                </Button>
                {wrongAccount && (
                    <Button
                        fullWidth
                        variant="outlined"
                        disabled={submitting}
                        onClick={async () => {
                            setSubmitting(true);
                            try {
                                const logout =
                                    await clientAuthenticated().api.auth.logout.$post();
                                if (logout.ok) {
                                    window.location.reload();
                                    return;
                                }
                            } catch {}
                            setSubmitting(false);
                            setError('Odjava nije uspjela. Pokušaj ponovno.');
                        }}
                    >
                        Odjavi se i prijavi drugim računom
                    </Button>
                )}
            </div>
        );
    }

    if (!runtime) {
        return null;
    }

    if (
        submitted ||
        runtime.response ||
        runtime.assignment.status === 'submitted'
    ) {
        // Thanks for an answer just sent rises in where the form stood; a
        // survey answered before simply shows.
        return (
            <SurveyStateCard
                className={submitted ? gameRiseInClassName : undefined}
                titleRef={submitted ? thanksTitle : undefined}
                backHref="/"
                backLabel="Natrag u vrt"
                title={
                    !submitted
                        ? 'Anketa je već ispunjena'
                        : (runtime.version.thankYouTitle ?? 'Hvala ti!')
                }
                description={
                    !submitted
                        ? 'Odgovor je već spremljen za ovaj račun.'
                        : (runtime.version.thankYouDescription ??
                          'Tvoj odgovor je spremljen.')
                }
            />
        );
    }

    if (
        runtime.assignment.status === 'expired' ||
        runtime.assignment.status === 'canceled'
    ) {
        return (
            <SurveyStateCard
                backHref="/"
                backLabel="Natrag u vrt"
                title="Anketa više nije aktivna"
                description="Ova poveznica je istekla ili više nije dostupna."
            />
        );
    }

    return (
        <SurveyQuestionnaire
            answers={answers}
            contextLabel={assignmentLabel(runtime)}
            error={error}
            fieldErrors={fieldErrors}
            introDescription={runtime.version.introDescription}
            introTitle={runtime.version.introTitle}
            questions={runtime.questions}
            submitting={submitting}
            surveyKey={runtime.survey.key}
            title={runtime.version.title}
            onAnswerChange={setAnswer}
            onSubmit={handleSubmit}
        />
    );
}
