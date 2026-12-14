import type { getSurveyWorkspaceAdminDetails } from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import {
    Card,
    CardContent,
    CardHeader,
    CardOverflow,
    CardTitle,
} from '@gredice/ui/Card';
import { Chip } from '@gredice/ui/Chip';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { NoDataPlaceholder } from '../../../components/shared/placeholders/NoDataPlaceholder';
import { KnownPages } from '../../../src/KnownPages';
import { SurveyDeliveryActions } from './SurveyDeliveryActions';
import { SurveySendPanel } from './SurveySendPanel';
import { SurveyWorkspaceShell } from './SurveyWorkspaceShell';
import { surveyStatusColor, surveyStatusLabel } from './surveyPresentation';

type SurveyDetails = NonNullable<
    Awaited<ReturnType<typeof getSurveyWorkspaceAdminDetails>>
>;

export function SurveySendsView({ details }: { details: SurveyDetails }) {
    const { survey } = details;

    return (
        <SurveyWorkspaceShell survey={survey} view="sends">
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
                <Card>
                    <CardHeader>
                        <CardTitle>
                            Povijest slanja ({details.sendCount})
                        </CardTitle>
                        <div className="flex gap-2">
                            {details.sendPage > 1 && (
                                <Button
                                    size="xs"
                                    variant="outlined"
                                    href={
                                        KnownPages.SurveySends(survey.id) +
                                        '?page=' +
                                        (details.sendPage - 1)
                                    }
                                >
                                    Prethodna
                                </Button>
                            )}
                            {details.sendCount > details.sendPage * 50 && (
                                <Button
                                    size="xs"
                                    variant="outlined"
                                    href={
                                        KnownPages.SurveySends(survey.id) +
                                        '?page=' +
                                        (details.sendPage + 1)
                                    }
                                >
                                    Sljedeća
                                </Button>
                            )}
                        </div>
                    </CardHeader>
                    <CardOverflow>
                        {details.sends.length === 0 ? (
                            <div className="p-4">
                                <NoDataPlaceholder>
                                    Nema slanja
                                </NoDataPlaceholder>
                            </div>
                        ) : (
                            <ul className="divide-y">
                                {details.sends.map((send) => {
                                    const counts = details.deliveryCounts.find(
                                        (row) => row.sendId === send.id,
                                    );
                                    const failed = counts?.failed ?? 0;
                                    const success =
                                        (counts?.emails ?? 0) +
                                        (counts?.notifications ?? 0);
                                    const ready = counts?.ready ?? 0;
                                    const queued = counts?.queued ?? 0;
                                    const version = details.versions.find(
                                        (v) => v.id === send.versionId,
                                    );
                                    return (
                                        <li
                                            key={send.id}
                                            className="px-3 py-3 transition-colors hover:bg-muted/40 sm:px-4"
                                        >
                                            <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                                                <Typography
                                                    semiBold
                                                    className="min-w-0 break-words"
                                                >
                                                    {send.name}
                                                </Typography>

                                                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 lg:max-w-[24rem] lg:justify-end lg:text-right">
                                                    <Chip
                                                        color={surveyStatusColor(
                                                            failed ||
                                                                queued ||
                                                                ready
                                                                ? 'pending'
                                                                : success
                                                                  ? 'sent'
                                                                  : 'draft',
                                                        )}
                                                        size="sm"
                                                        variant="soft"
                                                    >
                                                        {ready
                                                            ? 'Čeka slanje'
                                                            : queued
                                                              ? 'Čeka potvrdu'
                                                              : failed
                                                                ? success
                                                                    ? 'Djelomično poslano'
                                                                    : 'Neuspjelo'
                                                                : success
                                                                  ? 'Poslano'
                                                                  : send.status ===
                                                                          'scheduled' ||
                                                                      send.status ===
                                                                          'canceled'
                                                                    ? surveyStatusLabel(
                                                                          send.status,
                                                                      )
                                                                    : 'Bez potvrde slanja'}
                                                    </Chip>
                                                    <Typography
                                                        component="span"
                                                        level="body3"
                                                        className="whitespace-nowrap text-muted-foreground"
                                                    >
                                                        Dodjele:{' '}
                                                        {send.assignedCount}
                                                    </Typography>
                                                    <Typography
                                                        component="span"
                                                        level="body3"
                                                        className="whitespace-nowrap text-muted-foreground"
                                                    >
                                                        Duplikati:{' '}
                                                        {
                                                            send.skippedDuplicateCount
                                                        }
                                                    </Typography>
                                                    <Typography
                                                        component="span"
                                                        level="body3"
                                                        className="whitespace-nowrap text-muted-foreground"
                                                    >
                                                        Kreirano:{' '}
                                                        <LocalDateTime>
                                                            {send.createdAt}
                                                        </LocalDateTime>
                                                    </Typography>
                                                </div>
                                            </div>
                                            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                                                <span>
                                                    v{version?.versionNumber} ·
                                                    Obavijesti{' '}
                                                    {counts?.notifications ?? 0}{' '}
                                                    · E-pošta{' '}
                                                    {counts?.emails ?? 0} ·
                                                    Neuspjelo {failed} · Čeka
                                                    slanje {ready} · Nepotvrđeno{' '}
                                                    {queued} · Preskočeno{' '}
                                                    {counts?.skipped ?? 0}
                                                </span>
                                                <Link
                                                    className="underline"
                                                    href={{
                                                        pathname:
                                                            KnownPages.SurveyResponses(
                                                                survey.id,
                                                            ),
                                                        query: {
                                                            sendId: send.id,
                                                        },
                                                    }}
                                                >
                                                    Odgovori
                                                </Link>
                                                {survey.status ===
                                                    'published' &&
                                                    survey.metadata.paused !==
                                                        true && (
                                                        <SurveyDeliveryActions
                                                            surveyId={survey.id}
                                                            sendId={send.id}
                                                            retry={
                                                                (counts?.retryable ??
                                                                    0) +
                                                                    ready >
                                                                0
                                                            }
                                                            remind={Boolean(
                                                                counts?.reminders,
                                                            )}
                                                        />
                                                    )}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </CardOverflow>
                </Card>

                <Stack spacing={4}>
                    <Card>
                        <CardHeader>
                            <CardTitle>Ručno slanje</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {survey.status === 'archived' ? (
                                <Typography>Anketa je arhivirana.</Typography>
                            ) : survey.metadata.paused === true ? (
                                <Typography>
                                    Slanje je pauzirano. Nastavi slanje na
                                    pregledu ankete.
                                </Typography>
                            ) : (
                                <SurveySendPanel
                                    survey={{
                                        activeVersionId: survey.activeVersionId,
                                        id: survey.id,
                                        key: survey.key,
                                        title: survey.title,
                                    }}
                                    key={survey.activeVersionId}
                                />
                            )}
                        </CardContent>
                    </Card>
                </Stack>
            </div>
        </SurveyWorkspaceShell>
    );
}
