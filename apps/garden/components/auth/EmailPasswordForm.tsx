import { GameCandyButton } from '@gredice/game/game-pieces';
import { Button } from '@gredice/ui/Button';
import { GameLockIcon, GameMailboxIcon } from '@gredice/ui/GameIcons';
import { Input } from '@gredice/ui/Input';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { cx } from '@gredice/ui/utils';
import { type FormEvent, useEffect, useState } from 'react';
import styles from './LoginModal.module.css';
import { LoginNotice } from './LoginNotice';

interface EmailPasswordFormProps {
    onSubmit: (email: string, password: string) => Promise<void>;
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
    const [passwordsMatch, setPasswordsMatch] = useState<boolean | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        if (registration && typeof passwordsMatch === 'boolean') {
            setPasswordsMatch(password === repeatPassword);
        }
    }, [password, repeatPassword, registration, passwordsMatch]);

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();

        const doPasswordsMarch = password === repeatPassword;
        setPasswordsMatch(doPasswordsMarch);

        if (!registration || doPasswordsMarch) {
            setIsLoading(true);
            onSubmit(email, password).then(() => setIsLoading(false));
        }
    };

    return (
        <form
            onSubmit={handleSubmit}
            className={cx(styles.form, 'flex w-full flex-col gap-5')}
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
                            onChange={(e) => setRepeatPassword(e.target.value)}
                            required
                        />
                        {passwordsMatch === false && (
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
                {!registration && (
                    <Button
                        type="button"
                        variant="link"
                        className={styles.textLink}
                        href={`/prijava/zaboravljena-zaporka?email=${encodeURIComponent(email)}`}
                    >
                        Zaboravljena zaporka?
                    </Button>
                )}
            </Stack>
        </form>
    );
}
