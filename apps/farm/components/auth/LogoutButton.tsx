'use client';

import { authCurrentUserQueryKeys } from '@gredice/ui/auth';
import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { LogOut } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { endUierReviewSession } from '@gredice/ui/UierReview';
import { usePostHog } from '@posthog/next';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { FarmLoggedOutSession } from '../../lib/auth/logoutSessions';
import { purgeOperationCompletionDraftsForUser } from '../../lib/offline/operationCompletionDraftStore';
import { countLocalWorkBeforeLogout } from '../../lib/offline/operationCompletionReview';
import { queryClient } from '../providers/ClientAppProvider';

function parseLoggedOutSessions(value: unknown) {
    if (
        typeof value !== 'object' ||
        value === null ||
        !('loggedOutSessions' in value) ||
        !Array.isArray(value.loggedOutSessions)
    ) {
        return [];
    }

    const sessions: FarmLoggedOutSession[] = [];
    for (const candidate of value.loggedOutSessions.slice(0, 3)) {
        if (
            typeof candidate !== 'object' ||
            candidate === null ||
            !('sessionIncarnation' in candidate) ||
            !('userId' in candidate)
        ) {
            continue;
        }
        const { sessionIncarnation, userId } = candidate;
        if (
            typeof sessionIncarnation !== 'string' ||
            sessionIncarnation.length === 0 ||
            typeof userId !== 'string' ||
            userId.length === 0 ||
            sessions.some(
                (session) =>
                    session.sessionIncarnation === sessionIncarnation &&
                    session.userId === userId,
            )
        ) {
            continue;
        }
        sessions.push({ sessionIncarnation, userId });
    }
    return sessions;
}

export function LogoutButton({
    variant,
    displayName,
    sessionIncarnation,
    size = 'md',
    userId,
}: {
    sessionIncarnation: string;
    variant?: 'row' | 'icon';
    displayName?: string;
    size?: 'xs' | 'sm' | 'md' | 'lg';
    userId: string;
}) {
    const posthog = usePostHog();
    const router = useRouter();
    const [loading, setLoading] = useState(false);

    const [error, setError] = useState(false);
    const [open, setOpen] = useState(false);
    const [count, setCount] = useState<number | null>();
    const handleOpen = async () => {
        setCount(undefined);
        setError(false);
        setOpen(true);
        setCount(await countLocalWorkBeforeLogout(userId));
    };

    const handleLogout = async () => {
        setLoading(true);
        setError(false);
        try {
            const response = await fetch('/api/logout', { method: 'POST' });
            if (!response.ok) {
                setError(true);
                console.error('Logout failed with status', response.status);
                return;
            }

            const responseBody: unknown = await response
                .json()
                .catch(() => null);
            const loggedOutSessions = parseLoggedOutSessions(responseBody);
            const sessionsToPurge = [...loggedOutSessions];
            if (
                !sessionsToPurge.some(
                    (session) =>
                        session.sessionIncarnation === sessionIncarnation &&
                        session.userId === userId,
                )
            ) {
                sessionsToPurge.push({ sessionIncarnation, userId });
            }
            for (const loggedOutSession of sessionsToPurge) {
                const purgeResult = await purgeOperationCompletionDraftsForUser(
                    loggedOutSession.userId,
                    loggedOutSession.sessionIncarnation,
                );
                if (purgeResult.status === 'unavailable') {
                    console.error(
                        'Local completion drafts could not be cleared after logout.',
                    );
                }
            }
            await queryClient.invalidateQueries({
                queryKey: authCurrentUserQueryKeys,
            });
            queryClient.removeQueries({
                queryKey: ['farm', 'notifications'],
            });
            setOpen(false);
            posthog?.reset();
            if (!endUierReviewSession('farm')) router.refresh();
        } catch (cause) {
            setError(true);
            console.error('Logout request failed', cause);
        } finally {
            setLoading(false);
        }
    };

    return (
        <>
            {variant === 'row' ? (
                <button
                    title="Odjavi se"
                    type="button"
                    disabled={loading}
                    onClick={handleOpen}
                    className="farm-panel flex min-h-16 w-full items-center gap-3 p-3 text-left hover:bg-muted"
                >
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                        <LogOut className="size-[1.125rem]" />
                    </span>
                    <span className="min-w-0 text-sm font-semibold">
                        Odjava
                        {displayName && (
                            <span className="block truncate text-xs font-normal text-muted-foreground">
                                {displayName}
                            </span>
                        )}
                    </span>
                </button>
            ) : (
                <IconButton
                    title="Odjavi se"
                    variant="plain"
                    size={size}
                    loading={loading}
                    onClick={handleOpen}
                    className="whitespace-nowrap"
                >
                    <LogOut className="size-4 shrink-0" />
                </IconButton>
            )}
            <Modal
                open={open}
                onOpenChange={setOpen}
                dismissible={!loading}
                title="Odjava"
            >
                <div className="space-y-4">
                    <h2 className="farm-dialog-title pr-10">Odjava</h2>
                    {count === undefined ? (
                        <p role="status">Provjera lokalnih unosa…</p>
                    ) : count === 0 ? (
                        <p>Želiš li se odjaviti?</p>
                    ) : (
                        <>
                            <p
                                className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/50 dark:text-amber-100"
                                role="status"
                            >
                                {count === null
                                    ? 'Provjera lokalnih unosa nije uspjela.'
                                    : `Neposlani unosi na ovom uređaju · ${count}`}{' '}
                                Odjavom se brišu lokalne skice, napomene i
                                fotografije.
                            </p>
                            <Button
                                disabled={loading}
                                size="lg"
                                className="rounded-xl w-full"
                                href="/sync"
                            >
                                Pregledaj prije odjave
                            </Button>
                        </>
                    )}
                    {error && (
                        <p
                            role="alert"
                            className="text-sm text-red-700 dark:text-red-300"
                        >
                            Odjava nije uspjela. Provjeri vezu i pokušaj
                            ponovno.
                        </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                        <Button
                            size="lg"
                            className="rounded-xl grow"
                            disabled={loading}
                            variant="outlined"
                            onClick={() => setOpen(false)}
                        >
                            Odustani
                        </Button>
                        <Button
                            size="lg"
                            className="rounded-xl grow"
                            variant="outlined"
                            color="danger"
                            loading={loading}
                            disabled={loading || count === undefined}
                            onClick={handleLogout}
                        >
                            Potvrdi odjavu
                        </Button>
                    </div>
                </div>
            </Modal>
        </>
    );
}
