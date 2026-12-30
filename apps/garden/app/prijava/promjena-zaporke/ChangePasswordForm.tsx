'use client';

import { clientPublic } from '@gredice/client';
import { Alert } from '@gredice/ui/Alert';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useRouter } from 'next/navigation';
import { useActionState, useState } from 'react';
import { useAccountLink } from '../../../lib/auth/accountLink';
import { errorMessages } from '../../../misc/errorMessages';

export function ChangePasswordForm() {
    const router = useRouter();
    const token = useAccountLink('token');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, changePassword, pending] = useActionState(async () => {
        if (password !== confirmPassword) {
            return errorMessages.passwordsDontMatch;
        }
        if (!token) return errorMessages.tokenInvalid;
        try {
            const response = await clientPublic().api.auth[
                'change-password'
            ].$post({ json: { password, token } });
            if (response.status === 400 || response.status === 404) {
                return errorMessages.tokenInvalid;
            }
            if (!response.ok) return errorMessages.changePassword;
        } catch {
            return errorMessages.changePassword;
        }

        router.push('/prijava/promjena-zaporke/uspijeh');
        return null;
    }, null);
    const mismatch = error === errorMessages.passwordsDontMatch;
    const showError =
        !pending && error && (!mismatch || password !== confirmPassword);

    if (token === undefined) return null;

    return (
        <form action={changePassword}>
            <Stack spacing={6}>
                {!token || error === errorMessages.tokenInvalid ? (
                    <>
                        <Alert color="danger">
                            Poveznica za promjenu zaporke više ne vrijedi.
                        </Alert>
                        <Button
                            href="/prijava/zaboravljena-zaporka"
                            fullWidth
                            variant="soft"
                        >
                            Zatraži novu poveznicu
                        </Button>
                    </>
                ) : (
                    <>
                        <Typography level="body2">
                            Unesi svoju novu zaporku
                        </Typography>
                        <Stack spacing={2}>
                            <Input
                                id="password"
                                type="password"
                                label="Nova zaporka"
                                disabled={pending}
                                autoComplete="new-password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                            <Input
                                id="confirmPassword"
                                type="password"
                                label="Potvrda nove zaporke"
                                disabled={pending}
                                autoComplete="new-password"
                                aria-invalid={Boolean(showError && mismatch)}
                                aria-describedby={
                                    showError ? 'password-error' : undefined
                                }
                                value={confirmPassword}
                                onChange={(e) =>
                                    setConfirmPassword(e.target.value)
                                }
                                required
                            />
                        </Stack>
                        {showError && (
                            <Typography
                                id="password-error"
                                role="alert"
                                level="body2"
                                color="danger"
                                semiBold
                            >
                                {error}
                            </Typography>
                        )}
                        <Button
                            type="submit"
                            loading={pending}
                            aria-busy={pending}
                            fullWidth
                            variant="soft"
                        >
                            <span aria-live="polite">
                                {pending ? 'Spremanje zaporke…' : 'Spremi'}
                            </span>
                        </Button>
                    </>
                )}
            </Stack>
        </form>
    );
}
