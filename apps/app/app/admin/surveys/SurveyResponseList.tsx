import type { getSurveyResponsePageAdmin } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Chip } from '@gredice/ui/Chip';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { NoDataPlaceholder } from '../../../components/shared/placeholders/NoDataPlaceholder';
import { SubmitButton } from '../../../components/shared/SubmitButton';
import { KnownPages } from '../../../src/KnownPages';
import { followUpSurveyAction } from './actions';
import {
    surveyResponseAnswerValue,
    surveyResponseContextLabel,
    surveyResponseSourceLabel,
} from './surveyResponsePresentation';
import {
    type SurveyResponseQuery,
    surveyResponseHref,
} from './surveyResponseQuery';

type SurveyResults = NonNullable<
    Awaited<ReturnType<typeof getSurveyResponsePageAdmin>>
>;

export function SurveyResponseList({
    query,
    results,
}: {
    query: SurveyResponseQuery;
    results: SurveyResults;
}) {
    if (results.responses.length === 0) {
        return (
            <div className="p-4">
                <NoDataPlaceholder>
                    Nema odgovora za odabrane filtre
                </NoDataPlaceholder>
            </div>
        );
    }

    return (
        <ul className="divide-y">
            {results.responses.map((item) => {
                const context = surveyResponseContextLabel(
                    item.assignment?.contextKey,
                    item.assignment?.context.monthKey,
                );
                const detailHref = surveyResponseHref(
                    KnownPages.SurveyResponse(
                        results.survey.id,
                        item.response.id,
                    ),
                    query,
                );
                const previewAnswers = item.answers
                    .filter(
                        ({ answer, question }) =>
                            !answer.skipped &&
                            (question.type === 'opinion_scale' ||
                                (question.settings.type === 'long_text' &&
                                    (question.settings.format ===
                                        'single_choice' ||
                                        question.settings.format ===
                                            'multiple_choice' ||
                                        (!question.settings.format &&
                                            question.key !== 'fulfillment')))),
                    )
                    .sort(
                        (a, b) =>
                            Number(Boolean(b.answer.textValue)) -
                            Number(Boolean(a.answer.textValue)),
                    )
                    .slice(0, 3);
                const followUp = item.response.metadata.adminFollowUp;
                const requestIds = item.assignment?.context.deliveryRequestIds;
                const lowScores = item.answers.filter(
                    ({ answer, question }) =>
                        question.settings.type === 'opinion_scale' &&
                        question.settings.min === 0 &&
                        question.settings.max === 10 &&
                        !answer.skipped &&
                        answer.numericValue !== null &&
                        answer.numericValue <= 6,
                );

                return (
                    <li
                        key={item.response.id}
                        className="px-3 py-4 transition-colors hover:bg-muted/40 sm:px-4"
                    >
                        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(14rem,0.85fr)_minmax(0,1.15fr)_auto] lg:items-start">
                            <Stack spacing={2} className="min-w-0">
                                <div className="flex flex-wrap gap-2">
                                    <Chip>v{item.version.versionNumber}</Chip>
                                    {lowScores.length > 0 && (
                                        <Chip color="warning">
                                            Niska ocjena ·{' '}
                                            {Math.min(
                                                ...lowScores.map(
                                                    (item) =>
                                                        item.answer
                                                            .numericValue ?? 10,
                                                ),
                                            )}
                                            /10
                                        </Chip>
                                    )}
                                    <Chip>
                                        {surveyResponseSourceLabel(
                                            item.response.source,
                                        )}
                                    </Chip>
                                </div>
                                <Typography semiBold>
                                    <LocalDateTime>
                                        {item.response.submittedAt}
                                    </LocalDateTime>
                                </Typography>
                                <Typography
                                    level="body3"
                                    className="min-w-0 break-all text-muted-foreground"
                                >
                                    {context}
                                </Typography>
                                {Array.isArray(requestIds) && (
                                    <div className="flex flex-wrap gap-2 text-sm">
                                        {requestIds
                                            .filter(
                                                (id) =>
                                                    typeof id === 'string' &&
                                                    id.length > 0,
                                            )
                                            .map((id) => (
                                                <Link
                                                    className="underline"
                                                    key={id}
                                                    href={{
                                                        pathname:
                                                            KnownPages.DeliveryRequests,
                                                        query: {
                                                            from: 'all',
                                                            status: 'all',
                                                            q: id,
                                                        },
                                                    }}
                                                >
                                                    Dostava #{id.slice(0, 8)}
                                                </Link>
                                            ))}
                                    </div>
                                )}
                            </Stack>

                            <Stack spacing={2} className="min-w-0">
                                <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
                                    <div className="min-w-0">
                                        <dt className="text-xs font-medium uppercase text-muted-foreground">
                                            Račun
                                        </dt>
                                        <dd className="min-w-0 break-all">
                                            {item.accountId ? (
                                                <Link
                                                    className="font-medium text-primary hover:underline"
                                                    href={KnownPages.Account(
                                                        item.accountId,
                                                    )}
                                                >
                                                    {item.accountId}
                                                </Link>
                                            ) : (
                                                '-'
                                            )}
                                        </dd>
                                    </div>
                                    <div className="min-w-0">
                                        <dt className="text-xs font-medium uppercase text-muted-foreground">
                                            Korisnik
                                        </dt>
                                        <dd className="min-w-0 break-words">
                                            {item.user ? (
                                                <Link
                                                    className="font-medium text-primary hover:underline"
                                                    href={KnownPages.User(
                                                        item.user.id,
                                                    )}
                                                >
                                                    {item.user.displayName ??
                                                        item.user.userName}
                                                </Link>
                                            ) : (
                                                '-'
                                            )}
                                        </dd>
                                    </div>
                                </dl>

                                <Stack spacing={1} className="min-w-0">
                                    {previewAnswers.map((detail) => (
                                        <Typography
                                            key={detail.answer.id}
                                            level="body3"
                                            className="line-clamp-2 min-w-0 break-words"
                                        >
                                            <strong>
                                                {detail.question.title}:
                                            </strong>{' '}
                                            {surveyResponseAnswerValue(detail)}
                                        </Typography>
                                    ))}
                                    {item.answers.length >
                                    previewAnswers.length ? (
                                        <Typography
                                            level="body3"
                                            className="text-muted-foreground"
                                        >
                                            +
                                            {item.answers.length -
                                                previewAnswers.length}{' '}
                                            odgovora
                                        </Typography>
                                    ) : null}
                                </Stack>
                            </Stack>

                            <Stack spacing={2}>
                                <Button
                                    href={detailHref}
                                    size="sm"
                                    variant="outlined"
                                >
                                    Detalji
                                </Button>
                                <form
                                    action={followUpSurveyAction.bind(
                                        null,
                                        results.survey.id,
                                        item.response.id,
                                    )}
                                    className="flex flex-col gap-1"
                                >
                                    {followUp === 'open' ? (
                                        <Chip color="warning">Za provjeru</Chip>
                                    ) : followUp === 'done' ? (
                                        <Chip color="success">Riješeno</Chip>
                                    ) : null}
                                    <SubmitButton
                                        pendingLabel="Spremanje…"
                                        size="xs"
                                        variant="plain"
                                        name="state"
                                        value={
                                            followUp === 'open'
                                                ? 'done'
                                                : 'open'
                                        }
                                    >
                                        {followUp === 'open'
                                            ? 'Označi riješenim'
                                            : 'Prati odgovor'}
                                    </SubmitButton>
                                    {Boolean(followUp) && (
                                        <SubmitButton
                                            pendingLabel="Spremanje…"
                                            size="xs"
                                            variant="plain"
                                            name="state"
                                            value="none"
                                        >
                                            Ukloni oznaku
                                        </SubmitButton>
                                    )}
                                </form>
                            </Stack>
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}
