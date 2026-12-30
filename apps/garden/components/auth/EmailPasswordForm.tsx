import { GameCandyButton } from '@gredice/game/game-pieces';
import { Button } from '@gredice/ui/Button';
import { GameLockIcon, GameMailboxIcon } from '@gredice/ui/GameIcons';
import { Input } from '@gredice/ui/Input';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { cx } from '@gredice/ui/utils';
import { useActionState, useState } from 'react';
import styles from './LoginModal.module.css';
import { LoginNotice } from './LoginNotice';

interface EmailPasswordFormProps {
    onSubmit: (email: string, password: string) => Promise<string | undefined>;
    submitText: string;
    autoFocusEmail?: boolean;
    registration?: boolean;
}

export function EmailPasswordForm({
    onSubmit,
    submitText,
    autoFocusEmail = false,
    registration = false,
}: EmailPasswordFormProps) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [repeatPassword, setRepeatPassword] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const mismatch = registration && password !== repeatPassword;
    const [error, submit, isLoading] = useActionState(async () => {
        setSubmitted(true);
        if (mismatch) return null;
        try {
            return (await onSubmit(email, password)) ?? null;
        } catch {
            return registration
                ? 'Registracija nije uspjela. Pokušaj ponovno.'
                : 'Prijava nije uspjela. Pokušaj ponovno.';
        }
    }, null);

    return (
        <form
            action={submit}
            className={cx(
                styles.form,
                'ph-no-capture ph-mask flex w-full flex-col gap-5',
            )}
        >
            <Stack spacing={3}>
                <Input
                    id="email"
                    type="email"
                    label="Email"
                    autoFocus={autoFocusEmail}
                    className={styles.field}
                    fullWidth
                    startDecorator={
                        <GameMailboxIcon
                            aria-hidden
                            className={styles.fieldIcon}
                        />
                    }
                    value={email}
                    disabled={isLoading}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                />
                <Input
                    id="password"
                    type="password"
                    label="Zaporka"
                    className={styles.field}
                    fullWidth
                    startDecorator={
                        <GameLockIcon
                            aria-hidden
                            className={styles.fieldIcon}
                        />
                    }
                    value={password}
                    disabled={isLoading}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                />
                {registration && (
                    <Stack spacing={2}>
                        <Input
                            id="repeatPassword"
                            type="password"
                            label="Ponovi zaporku"
                            className={styles.field}
                            fullWidth
                            startDecorator={
                                <GameLockIcon
                                    aria-hidden
                                    className={styles.fieldIcon}
                                />
                            }
                            value={repeatPassword}
                            disabled={isLoading}
                            aria-invalid={submitted && mismatch}
                            onChange={(e) => setRepeatPassword(e.target.value)}
                            required
                        />
                        {submitted && mismatch && (
                            <LoginNotice>Zaporke se ne podudaraju</LoginNotice>
                        )}
                    </Stack>
                )}
            </Stack>
            <Stack spacing={1}>
                <GameCandyButton
                    type="submit"
                    aria-busy={isLoading ? true : undefined}
                    fullWidth
                    size="lg"
                    disabled={
                        isLoading ||
                        (registration &&
                            !(
                                Boolean(password.length) &&
                                Boolean(repeatPassword.length)
                            ))
                    }
                    startDecorator={
                        isLoading ? (
                            <Spinner
                                loadingLabel="Učitavanje"
                                className="shrink-0"
                            />
                        ) : null
                    }
                    tone="grass"
                >
                    {submitText}
                </GameCandyButton>
                {!isLoading && error && <LoginNotice>{error}</LoginNotice>}
                {!registration && (
                    <Button
                        type="button"
                        variant="link"
                        className={styles.textLink}
                        onClick={() =>
                            window.location.assign(
                                `/prijava/zaboravljena-zaporka#email=${encodeURIComponent(email)}`,
                            )
                        }
                    >
                        Zaboravljena zaporka?
                    </Button>
                )}
            </Stack>
        </form>
    );
}
