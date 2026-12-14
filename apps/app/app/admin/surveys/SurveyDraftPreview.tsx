import { Button } from '@gredice/ui/Button';
import { Modal } from '@gredice/ui/Modal';
import {
    type SurveyAnswerState,
    SurveyQuestionnaire,
    SurveyStateCard,
} from '@gredice/ui/SurveyQuestionnaire';
import { useState } from 'react';
import {
    type SurveyDefinitionFormValues,
    surveyQuestionFromFormState,
} from './surveyDefinitionFormModel';

export function SurveyDraftPreview({
    values,
}: {
    values: SurveyDefinitionFormValues;
}) {
    const [answers, setAnswers] = useState<SurveyAnswerState>({});
    const [mobile, setMobile] = useState(true);
    const [thanks, setThanks] = useState(false);
    const questions = values.questions.map((q, i) => ({
        ...surveyQuestionFromFormState(q),
        id: q.id,
        sortOrder: i + 1,
        description: q.description ?? null,
        required: q.required,
    }));
    return (
        <Modal
            title="Pregled nespremljenih promjena"
            className="max-h-[90dvh] w-full max-w-3xl overflow-y-auto"
            trigger={
                <Button type="button" variant="outlined">
                    Pregledaj promjene
                </Button>
            }
            onOpenChange={() => {
                setAnswers({});
                setThanks(false);
            }}
        >
            <div className="mb-4 flex flex-wrap gap-2">
                <Button
                    size="sm"
                    type="button"
                    variant={mobile ? 'solid' : 'outlined'}
                    onClick={() => setMobile(true)}
                >
                    Mobitel
                </Button>
                <Button
                    size="sm"
                    type="button"
                    variant={mobile ? 'outlined' : 'solid'}
                    onClick={() => setMobile(false)}
                >
                    Računalo
                </Button>
                <Button
                    size="sm"
                    type="button"
                    variant="outlined"
                    onClick={() => setThanks(!thanks)}
                >
                    {thanks ? 'Obrazac' : 'Zahvala'}
                </Button>
            </div>
            <div className={mobile ? 'mx-auto w-full max-w-[343px]' : 'w-full'}>
                {thanks ? (
                    <SurveyStateCard
                        title={values.thankYouTitle || 'Hvala ti!'}
                        description={
                            values.thankYouDescription ||
                            'Tvoj odgovor je spremljen.'
                        }
                    />
                ) : (
                    <SurveyQuestionnaire
                        answers={answers}
                        questions={questions}
                        surveyKey={values.key}
                        title={values.title || 'Nova anketa'}
                        introDescription={values.introDescription || null}
                        introTitle={values.introTitle || null}
                        submitDisabled
                        submitLabel="Pregled — slanje isključeno"
                        onAnswerChange={(id, v) =>
                            setAnswers((prev) => ({ ...prev, [id]: v }))
                        }
                    />
                )}
            </div>
        </Modal>
    );
}
