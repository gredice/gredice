'use client';

import { gameRiseClassName } from '@gredice/game/game-motion';
import { Button } from '@gredice/ui/Button';
import { Card } from '@gredice/ui/Card';
import { Delete, Success, Warning } from '@gredice/ui/icons';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { consumeAccountLink } from '../../../lib/auth/accountLink';
import { sessionQueries } from '../../../lib/auth/sessionQueries';
import {
    confirmDeletion,
    type DeletionState,
    previewDeletion,
} from './accountDeletion';

const titles = {
    checking: 'Provjera poveznice',
    missing: 'Nedostaje poveznica za brisanje',
    invalid: 'Poveznica više ne vrijedi',
    failed: 'Provjera nije uspjela',
    uncertain: 'Ne možemo potvrditi brisanje',
    blocked: 'Brisanje trenutačno nije moguće',
    changed: 'Podaci o računu su se promijenili',
    ready: 'Potvrdi brisanje računa',
    deleting: 'Brisanje računa',
    deleted: 'Račun je obrisan',
};

function description(state: DeletionState) {
    switch (state.step) {
        case 'checking':
            return 'Provjeravamo zahtjev za brisanje računa.';
        case 'missing':
            return 'Otvori cijelu poveznicu iz emaila za potvrdu brisanja računa.';
        case 'invalid':
            return 'Poveznica je istekla, već je iskorištena ili nije ispravna. Ako je račun još aktivan, u postavkama pod Sigurnost možeš zatražiti novu poveznicu.';
        case 'blocked':
        case 'changed':
            return state.message;
        case 'failed':
            return 'Provjeri internetsku vezu i pokušaj ponovno.';
        case 'uncertain':
            return 'Nismo primili potvrdu. Provjeri status zahtjeva prije ponovnog pokušaja ili se javi podršci.';
        case 'deleted':
            return state.deletedUser
                ? 'Obrisani su tvoj profil i podaci za prijavu.'
                : 'Tvoj profil i pristup drugim računima ostaju aktivni.';
        case 'ready':
        case 'deleting':
            return state.hasOtherAccounts
                ? 'Trajno ćeš obrisati ovaj račun i njegove vrtove te izgubiti preostale suncokrete. Tvoj profil i pristup drugim računima ostaju aktivni.'
                : 'Ovo je tvoj jedini račun. Trajno ćeš obrisati račun, vrtove, profil i podatke za prijavu. Izgubit ćeš i preostale suncokrete.';
    }
}

export function DeleteAccountCard() {
    const queryClient = useQueryClient();
    const [state, setState] = useState<DeletionState>({ step: 'checking' });
    const link = useRef<{ token: string; preview?: DeletionState } | null>(
        null,
    );

    const check = useCallback(async () => {
        const current = link.current;
        if (!current) {
            setState({ step: 'missing' });
            return;
        }
        setState({ step: 'checking' });
        const next = await previewDeletion(current.token);
        if (link.current === current) {
            current.preview = next;
            setState(next);
        }
    }, []);

    useEffect(() => {
        function openLink(event?: HashChangeEvent) {
            const token = consumeAccountLink('token');
            // The first setup already consumed the fragment in Strict Mode.
            if (!event && token === undefined && link.current) return;
            link.current = token ? { token } : null;
            void check();
        }
        openLink();
        window.addEventListener('hashchange', openLink);
        return () => window.removeEventListener('hashchange', openLink);
    }, [check]);

    async function handleDelete() {
        const current = link.current;
        // Only submit once, and only for the link the visible preview belongs to.
        if (!current || state.step !== 'ready' || current.preview !== state)
            return;
        current.preview = undefined;
        setState({ ...state, step: 'deleting' });
        const next = await confirmDeletion(
            current.token,
            state.hasOtherAccounts,
            state.gardenVersion,
        );
        if (next.step === 'deleted' || next.step === 'uncertain') {
            // The link may be opened signed out or in someone else's browser.
            // Re-read this browser's session without signing out another user.
            void queryClient.resetQueries(sessionQueries);
        }
        if (link.current === current) setState(next);
    }

    const confirming = state.step === 'ready' || state.step === 'deleting';
    const retry =
        state.step === 'failed' ||
        state.step === 'uncertain' ||
        state.step === 'changed';
    const help =
        state.step === 'blocked' ||
        state.step === 'uncertain' ||
        state.step === 'invalid';

    return (
        <Card
            className={`w-full max-w-md p-6 text-center [overflow-wrap:anywhere] sm:p-9 ${gameRiseClassName}`}
        >
            <Stack spacing={6}>
                <Stack spacing={4} aria-live="polite" aria-atomic>
                    {state.step === 'checking' ? (
                        <Spinner
                            className="mx-auto size-8"
                            loadingLabel="Provjera poveznice"
                        />
                    ) : state.step === 'deleted' ? (
                        <Success
                            aria-hidden
                            className="mx-auto size-9 text-green-700 dark:text-green-400"
                        />
                    ) : confirming ? (
                        <Delete
                            aria-hidden
                            className="mx-auto size-9 text-red-700 dark:text-red-400"
                        />
                    ) : (
                        <Warning
                            aria-hidden
                            className="mx-auto size-9 text-amber-700 dark:text-amber-400"
                        />
                    )}
                    <Typography component="h1" level="h4" bold>
                        {titles[state.step]}
                    </Typography>
                    {confirming && (
                        <Typography level="body2">
                            Račun {state.accountLabel}
                        </Typography>
                    )}
                    {confirming && state.gardenNames.length > 0 && (
                        <Typography semiBold>
                            {state.gardenNames.length === 1 ? 'Vrt' : 'Vrtovi'}{' '}
                            {state.gardenNames
                                .map((name) => `„${name}”`)
                                .join(', ')}
                        </Typography>
                    )}
                    <Typography>{description(state)}</Typography>
                </Stack>
                <Stack spacing={3}>
                    {confirming && (
                        <Button
                            color="danger"
                            fullWidth
                            size="lg"
                            onClick={handleDelete}
                            loading={state.step === 'deleting'}
                            aria-busy={state.step === 'deleting'}
                        >
                            {state.step === 'deleting'
                                ? 'Brisanje…'
                                : 'Obriši račun'}
                        </Button>
                    )}
                    {retry && (
                        <Button fullWidth size="lg" onClick={check}>
                            {state.step === 'uncertain'
                                ? 'Provjeri status'
                                : 'Provjeri ponovno'}
                        </Button>
                    )}
                    {help && (
                        <Button
                            href="mailto:kontakt@gredice.com"
                            navigation="document"
                            fullWidth
                            size="lg"
                            variant="outlined"
                        >
                            Kontaktiraj podršku
                        </Button>
                    )}
                    {state.step !== 'deleting' && (
                        <Button
                            href="/"
                            navigation="document"
                            fullWidth
                            size="lg"
                            variant="soft"
                        >
                            {confirming ? 'Odustani' : 'Povratak na početnu'}
                        </Button>
                    )}
                </Stack>
            </Stack>
        </Card>
    );
}
