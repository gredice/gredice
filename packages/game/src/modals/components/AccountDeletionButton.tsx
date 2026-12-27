import { clientAuthenticated } from '@gredice/client';
import { GameLockIcon } from '@gredice/ui/GameIcons';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { GameModal } from '../../shared-ui/game-modal';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import {
    GameCandyButton,
    gameCandyClassName,
} from '../../shared-ui/game-pieces/GamePieces';

export function AccountDeletionButton({
    accountId,
    userId,
}: {
    accountId: string;
    userId: string;
}) {
    const [open, setOpen] = useState(false);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const preview = useQuery({
        queryKey: ['account-deletion', userId, accountId],
        enabled: open,
        gcTime: 0,
        staleTime: 0,
        refetchOnWindowFocus: false,
        retry: false,
        networkMode: 'always',
        queryFn: async ({ signal }) => {
            const response = await clientAuthenticated().api.accounts[
                'delete-request'
            ].$get(
                { query: {} },
                {
                    init: {
                        cache: 'no-store',
                        headers: { 'x-gredice-expected-account-id': accountId },
                        signal: AbortSignal.any([
                            signal,
                            AbortSignal.timeout(30_000),
                        ]),
                    },
                },
            );
            if (response.status === 409) return response.json();
            if (!response.ok)
                throw new Error('Failed to check account deletion');
            return response.json();
        },
    });
    const request = useMutation({
        retry: false,
        networkMode: 'always',
        mutationFn: async () => {
            const response = await clientAuthenticated().api.accounts[
                'delete-request'
            ].$post(
                { json: { accountId } },
                { init: { signal: AbortSignal.timeout(60_000) } },
            );
            if (response.status === 409) return response.json();
            if (!response.ok)
                throw new Error('Failed to request account deletion');
            return response.json();
        },
    });

    const blocked =
        request.data && 'code' in request.data
            ? request.data
            : preview.data && 'code' in preview.data
              ? preview.data
              : null;
    const account =
        preview.data && 'email' in preview.data ? preview.data : null;
    const sent =
        request.data && 'success' in request.data && request.data.success;

    return (
        <GameModal
            open={open}
            onOpenChange={(nextOpen) => {
                if (nextOpen) request.reset();
                setOpen(nextOpen);
            }}
            dismissible={!request.isPending}
            initialFocus={cancelRef}
            headerIcon={<GameLockIcon aria-hidden />}
            headerIconTone="ripe"
            title="Brisanje računa"
            trigger={
                <GameCandyButton className="sm:self-end" tone="ripe">
                    Zatraži brisanje računa
                </GameCandyButton>
            }
        >
            <Stack className="ph-no-capture ph-mask max-md:mt-4" spacing={4}>
                {sent && account ? (
                    <GameNotice role="status" tone="grass">
                        <strong>Provjeri email.</strong> Na adresu{' '}
                        {account.email} poslali smo poveznicu koja vrijedi 72
                        sata. Ako poruku ne vidiš, provjeri neželjenu poštu.
                        Račun će se obrisati tek kad potvrdiš brisanje na
                        stranici iz emaila.
                    </GameNotice>
                ) : preview.isFetching ? (
                    <Spinner
                        loading
                        loadingLabel="Provjeravamo može li se račun obrisati..."
                    />
                ) : preview.isError ? (
                    <>
                        <GameNotice role="alert" tone="ripe">
                            Ne možemo provjeriti može li se račun obrisati.
                        </GameNotice>
                        <GameCandyButton
                            tone="cream"
                            onClick={() => void preview.refetch()}
                        >
                            Pokušaj ponovno
                        </GameCandyButton>
                    </>
                ) : blocked ? (
                    <>
                        <GameNotice role="alert" tone="ripe">
                            {blocked.error}
                        </GameNotice>
                        {blocked.code === 'changed' ? (
                            <GameCandyButton
                                tone="cream"
                                onClick={() => window.location.reload()}
                            >
                                Osvježi stranicu
                            </GameCandyButton>
                        ) : (
                            <a
                                className={gameCandyClassName(
                                    'inline-flex min-h-11 items-center justify-center px-4 text-sm',
                                )}
                                data-tone="cream"
                                href="mailto:kontakt@gredice.com"
                            >
                                Javi se podršci
                            </a>
                        )}
                    </>
                ) : account ? (
                    <>
                        <p>
                            <strong>Račun {account.accountLabel}</strong>
                        </p>
                        <p>
                            {account.hasOtherAccounts
                                ? 'Trajno ćeš obrisati ovaj račun i izgubiti preostale suncokrete. Tvoj profil i pristup drugim računima ostaju aktivni.'
                                : 'Ovo je tvoj jedini račun. Trajno ćeš obrisati račun, profil i podatke za prijavu te izgubiti preostale suncokrete.'}
                        </p>
                        {account.gardenNames.length > 0 && (
                            <p>
                                {account.gardenNames.length === 1
                                    ? 'Obrisat će se i vrt'
                                    : 'Obrisat će se i vrtovi'}{' '}
                                <strong>
                                    {account.gardenNames
                                        .map((name) => `„${name}”`)
                                        .join(', ')}
                                </strong>
                                .
                            </p>
                        )}
                        <p>
                            Poveznicu za potvrdu poslat ćemo na{' '}
                            <strong>{account.email}</strong>. Vrijedi 72 sata.
                            Račun će se obrisati tek nakon tvoje potvrde.
                        </p>
                        {request.isError && (
                            <GameNotice role="alert" tone="ripe">
                                Nismo uspjeli potvrditi slanje emaila. Provjeri
                                svoju poštu pa pokušaj ponovno ako poruka nije
                                stigla.
                            </GameNotice>
                        )}
                        <GameCandyButton
                            tone="ripe"
                            aria-busy={request.isPending || undefined}
                            disabled={request.isPending}
                            onClick={() => request.mutate()}
                        >
                            {request.isPending
                                ? 'Šaljemo poveznicu...'
                                : 'Pošalji poveznicu'}
                        </GameCandyButton>
                    </>
                ) : null}
                <GameCandyButton
                    ref={cancelRef}
                    tone="cream"
                    disabled={request.isPending}
                    onClick={() => setOpen(false)}
                >
                    {sent || blocked ? 'U redu' : 'Odustani'}
                </GameCandyButton>
            </Stack>
        </GameModal>
    );
}
