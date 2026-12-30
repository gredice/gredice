'use client';

import { clientPublic } from '@gredice/client';
import { Button } from '@gredice/ui/Button';
import { Warning } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAccountLink } from '../../../lib/auth/accountLink';

export function VerifyEmail() {
    const router = useRouter();
    const token = useAccountLink('token');
    const [error, setError] = useState<string>();
    const queryClient = useQueryClient();
    const submitted = useRef<string | null>(null);

    useEffect(() => {
        if (token === undefined) return;
        if (!token) {
            submitted.current = null;
            setError('Nedostaje poveznica za potvrdu email adrese.');
            return;
        }
        // Strict Mode can run the effect twice while the first request is pending.
        if (submitted.current === token) return;
        submitted.current = token;
        setError(undefined);
        async function verify(value: string) {
            try {
                const response = await clientPublic().api.auth[
                    'verify-email'
                ].$post(
                    { json: { token: value } },
                    {
                        init: {
                            cache: 'no-store',
                            referrerPolicy: 'no-referrer',
                        },
                    },
                );
                if (submitted.current !== value) return;
                if (response.status === 400 || response.status === 404) {
                    setError(
                        'Poveznica više ne vrijedi. Prijavi se emailom i zaporkom pa odaberi „Pošalji ponovno”.',
                    );
                    return;
                }
                if (response.status === 200) {
                    await queryClient.invalidateQueries();
                    router.replace('/');
                    return;
                }
            } catch {
                // Let the user reopen the email if verification was interrupted.
            }
            if (submitted.current === value) {
                setError('Neuspješna potvrda email adrese. Pokušaj ponovno.');
            }
        }
        void verify(token);
    }, [router, token, queryClient]);

    if (error) {
        return (
            <Stack spacing={6}>
                <Row
                    spacing={4}
                    justifyContent="center"
                    className="text-red-500"
                >
                    <Warning className="size-6 min-w-6" />
                    <Typography>{error}</Typography>
                </Row>
                <Button href="/" fullWidth variant="soft">
                    Povratak
                </Button>
            </Stack>
        );
    }

    return (
        <Stack spacing={6}>
            <Row spacing={4} justifyContent="center">
                <Spinner
                    loading
                    className="size-5"
                    loadingLabel="Prijava u tijeku..."
                />
                <Typography level="body2">Potvrda u tijeku...</Typography>
            </Row>
            <Typography level="body3" center>
                Pričekaj da potvrdimo tvoju email adresu.
            </Typography>
        </Stack>
    );
}
