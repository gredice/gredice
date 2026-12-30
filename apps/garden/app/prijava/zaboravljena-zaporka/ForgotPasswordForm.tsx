'use client';

import { clientPublic } from '@gredice/client';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useRouter } from 'next/navigation';
import { useActionState, useState } from 'react';
import { useAccountLink } from '../../../lib/auth/accountLink';
import { errorMessages } from '../../../misc/errorMessages';

export function ForgotPasswordForm() {
    const router = useRouter();
    const initialEmail = useAccountLink('email');
    const [draftEmail, setEmail] = useState<string>();
    const email = draftEmail ?? initialEmail ?? '';
    const [error, sendEmail, pending] = useActionState(async () => {
        try {
            const response = await clientPublic().api.auth[
                'send-change-password-email'
            ].$post({
                json: { email },
            });
            if (!response.ok) return errorMessages.forgotPasswordEmail;
        } catch {
            return errorMessages.forgotPasswordEmail;
        }
        router.push('/prijava/zaboravljena-zaporka/poslano');
        return null;
    }, null);
    const showError = !pending && error;

    return (
        <form action={sendEmail}>
            <Stack spacing={6}>
                <Typography level="body2" center>
                    Unesi svoj email za promjenu zaporke
                </Typography>
                <Input
                    id="email"
                    type="email"
                    label="Email"
                    value={email}
                    disabled={pending}
                    aria-describedby={showError ? 'email-error' : undefined}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    className="h-11"
                    fullWidth
                    inputMode="email"
                    required
                    style={{ fontSize: '16px' }}
                />
                {showError && (
                    <Typography
                        id="email-error"
                        level="body2"
                        color="danger"
                        role="alert"
                        semiBold
                    >
                        {error}
                    </Typography>
                )}
                <Button
                    type="submit"
                    variant="soft"
                    fullWidth
                    loading={pending}
                    aria-busy={pending}
                    size="lg"
                >
                    <span aria-live="polite">
                        {pending ? 'Slanje emaila…' : 'Pošalji email'}
                    </span>
                </Button>
            </Stack>
        </form>
    );
}
