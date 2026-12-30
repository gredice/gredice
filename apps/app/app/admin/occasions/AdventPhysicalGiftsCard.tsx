import type {
    getAdventGiftSurveyReplies,
    getAdventPhysicalGifts,
} from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Card } from '@gredice/ui/Card';
import { Chip } from '@gredice/ui/Chip';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { SubmitButton } from '../../../components/shared/SubmitButton';
import { KnownPages } from '../../../src/KnownPages';
import {
    markAdvent2026GiftFulfilled,
    prepareAdvent2026GiftSurvey,
} from './actions';

const dateFormat = new Intl.DateTimeFormat('hr-HR', {
    dateStyle: 'medium',
    timeZone: 'Europe/Zagreb',
});

export function AdventPhysicalGiftsCard({
    gifts,
    replies,
}: {
    replies: Awaited<ReturnType<typeof getAdventGiftSurveyReplies>>;
    gifts: Awaited<ReturnType<typeof getAdventPhysicalGifts>>;
}) {
    const byAccount = new Map(replies.map((r) => [r.accountId, r]));
    return (
        <Card>
            <Stack spacing={4}>
                <Typography level="h2" className="text-lg" semiBold>
                    Fizički pokloni za Advent 2026.
                </Typography>
                <form action={prepareAdvent2026GiftSurvey}>
                    <SubmitButton
                        pendingLabel="Otvaranje…"
                        size="sm"
                        variant="outlined"
                    >
                        Otvori anketu za preuzimanje
                    </SubmitButton>
                </form>
                {gifts.length === 0 ? (
                    <Typography level="body2">
                        Još nema računa s otvorena sva 24 polja.
                    </Typography>
                ) : (
                    <ul className="divide-y border-t">
                        {gifts.map(({ accountId, earnedAt, fulfilledAt }) => {
                            const reply = byAccount.get(accountId);
                            return (
                                <li
                                    key={accountId}
                                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                                >
                                    <Stack spacing={1}>
                                        <Link
                                            href={KnownPages.Account(accountId)}
                                            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                                        >
                                            {accountId}
                                        </Link>
                                        <Typography level="body2">
                                            Ostvareno{' '}
                                            {dateFormat.format(earnedAt)}
                                        </Typography>
                                        {!fulfilledAt &&
                                            (reply ? (
                                                <Link
                                                    className="text-sm underline"
                                                    href={KnownPages.SurveyResponse(
                                                        reply.surveyId,
                                                        reply.responseId,
                                                    )}
                                                >
                                                    {reply.method ??
                                                        'Pregledaj odgovor'}
                                                </Link>
                                            ) : (
                                                <span className="text-sm text-muted-foreground">
                                                    Čeka odgovor
                                                </span>
                                            ))}
                                    </Stack>
                                    {fulfilledAt ? (
                                        <Chip size="sm" color="success">
                                            Isporučeno{' '}
                                            {dateFormat.format(fulfilledAt)}
                                        </Chip>
                                    ) : (
                                        <ModalConfirm
                                            title="Potvrda isporuke"
                                            header="Je li adventski poklon isporučen?"
                                            confirmLabel="Označi isporučeno"
                                            onConfirm={markAdvent2026GiftFulfilled.bind(
                                                null,
                                                accountId,
                                            )}
                                            trigger={
                                                <Button
                                                    size="sm"
                                                    variant="outlined"
                                                >
                                                    Evidentiraj isporuku
                                                </Button>
                                            }
                                        >
                                            Potvrdi samo ako je račun već primio
                                            fizički poklon.
                                        </ModalConfirm>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </Stack>
        </Card>
    );
}
