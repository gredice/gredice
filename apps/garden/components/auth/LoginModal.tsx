'use client';

import { clientPublic, getBrowserGrediceAppOrigin } from '@gredice/client';
import { GameModal } from '@gredice/game/game-modal';
import { useStepFrameHeight } from '@gredice/game/game-motion';
import {
    GameCandyButton,
    gameCardRuleClassName,
    gameChipTabClassName,
} from '@gredice/game/game-pieces';
import { useLastLoginProvider } from '@gredice/ui/auth';
import {
    GameMailboxIcon,
    GameSeedlingIcon,
    loginGardenHeroArtwork,
} from '@gredice/ui/GameIcons';
import { ArrowLeft } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@gredice/ui/Tabs';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { usePostHog } from '@posthog/next';
import { useQueryClient } from '@tanstack/react-query';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { gardenAcquisition } from '../../lib/analytics/firstTouch';
import {
    type GardenOAuthProvider,
    getGardenOAuthStartUrl,
} from '../../lib/auth/gardenAuthContinuation';
import { sessionQueries } from '../../lib/auth/sessionQueries';
import { EmailPasswordForm } from './EmailPasswordForm';
import LoginBanner from './LoginBanner';
import styles from './LoginModal.module.css';
import { LoginNotice } from './LoginNotice';
import {
    FacebookLogo,
    GoogleLogo,
    LoginProviderButton,
    providerArtClassName,
} from './LoginProviderButton';

const fetchLastLogin = () =>
    clientPublic().api.auth['last-login'].$get(
        {},
        { init: { cache: 'no-store' } },
    );

type AuthTab = 'login' | 'register';
type RegistrationSuccessHref =
    | '/prijava/registracija-uspijesna'
    | '/prijava/registracija-uspijesna?upgrade=1';

export type LoginModalProps = {
    continueWithoutLoginLabel?: string;
    defaultTab?: AuthTab;
    description?: ReactNode;
    dismissible?: boolean;
    onAuthenticated?: () => void;
    onContinueWithoutLogin?: () => void;
    onOpenChange?: (open: boolean) => void;
    open?: boolean;
    registrationSuccessHref?: RegistrationSuccessHref;
    returnTo?: string;
    showBanner?: boolean;
    title?: string;
};

const defaultTitle = 'Prijava';

const authContentTransitionClassName =
    'w-full animate-in fade-in-0 duration-200 ease-out motion-reduce:duration-[120ms]';
// Prijava and Registracija swap with the same rise.
const authTabTransitionClassName = `${authContentTransitionClassName} motion-safe:slide-in-from-bottom-2`;

export default function LoginModal({
    continueWithoutLoginLabel = 'Nastavi kao gost',
    defaultTab = 'login',
    description,
    dismissible = false,
    onAuthenticated,
    onContinueWithoutLogin,
    onOpenChange,
    open = true,
    registrationSuccessHref = '/prijava/registracija-uspijesna',
    returnTo,
    showBanner = true,
    title,
}: LoginModalProps = {}) {
    const posthog = usePostHog();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [error, setError] = useState<string>();
    const [activeTab, setActiveTab] = useState<AuthTab>(defaultTab);
    const [emailExpanded, setEmailExpanded] = useState(false);
    const [shouldAnimateAuthContent, setShouldAnimateAuthContent] =
        useState(false);
    // Remounts the hero when the providers come back, so it pops in again.
    const [heroReturns, setHeroReturns] = useState(0);
    // The form only rises in after a tab was switched, not when the email
    // view opens (that view rises as a whole).
    const [tabSwitched, setTabSwitched] = useState(false);
    const emailTriggerId = useId();
    const restoreEmailTriggerFocusRef = useRef(false);
    const lastLoginProvider = useLastLoginProvider(
        fetchLastLogin,
        undefined,
        open,
    );

    useEffect(() => {
        if (!open) {
            return;
        }

        setActiveTab(defaultTab);
        setEmailExpanded(false);
        setError(undefined);
        setShouldAnimateAuthContent(false);
    }, [defaultTab, open]);

    useEffect(() => {
        if (!emailExpanded && restoreEmailTriggerFocusRef.current) {
            restoreEmailTriggerFocusRef.current = false;
            document.getElementById(emailTriggerId)?.focus();
        }
    }, [emailExpanded, emailTriggerId]);

    const handleLogin = async (email: string, password: string) => {
        setError(undefined);
        posthog?.capture('user_login_started', {
            provider: 'password',
            surface: 'garden',
        });
        const response = await clientPublic().api.auth.login.$post({
            json: {
                email,
                password,
            },
        });

        if (response.status === 200) {
            await response.json();
            await queryClient.resetQueries(sessionQueries);
            router.refresh();
            handleOpenChange(false);
            onAuthenticated?.();
            return;
        } else {
            const json = await response.json();
            if ('errorCode' in json) {
                if (json.errorCode === 'verify_email') {
                    posthog?.capture('user_login_failed', {
                        provider: 'password',
                        reason: 'verify_email',
                        status: response.status,
                        surface: 'garden',
                    });
                    console.debug('User email not verified', email);
                    router.push(
                        `/prijava/potvrda-emaila/posalji?email=${email}`,
                    );
                    return;
                }
                if (
                    json.errorCode === 'user_blocked' &&
                    'blockedUntil' in json &&
                    json.blockedUntil &&
                    typeof json.blockedUntil === 'string'
                ) {
                    posthog?.capture('user_login_failed', {
                        provider: 'password',
                        reason: 'user_blocked',
                        status: response.status,
                        surface: 'garden',
                    });
                    console.debug('User is blocked until', json.blockedUntil);
                    setError(
                        `Korisnik je blokiran do ${new Date(json.blockedUntil).toLocaleString('hr-HR')}. Pokušaj ponovno kasnije.`,
                    );
                    return;
                }
                if ('leftAttempts' in json) {
                    posthog?.capture('user_login_failed', {
                        left_attempts: json.leftAttempts,
                        provider: 'password',
                        reason: 'invalid_credentials',
                        status: response.status,
                        surface: 'garden',
                    });
                    console.debug(
                        'Login failed with left attempts',
                        json.leftAttempts,
                    );
                    setError(
                        `Prijava nije uspjela. Preostalo pokušaja: ${json.leftAttempts}.`,
                    );
                    return;
                }
            }

            posthog?.capture('user_login_failed', {
                provider: 'password',
                reason: 'unknown',
                status: response.status,
                surface: 'garden',
            });
            console.error('Login failed with status', response.status);
            setError('Prijava nije uspjela. Pokušaj ponovno.');
            return;
        }
    };

    const handleRegister = async (email: string, password: string) => {
        setError(undefined);
        posthog?.capture('user_signup_started', {
            provider: 'password',
            surface: 'garden',
        });
        const touch = gardenAcquisition(posthog);
        const response = await clientPublic().api.auth.register.$post({
            json: {
                ...(touch ? { touch } : {}),
                email,
                password,
            },
        });

        if (response.status !== 201) {
            console.error('Registration failed with status', response.status);
            setError('Registracija nije uspjela. Pokušaj ponovno.');
            return;
        }

        router.push(registrationSuccessHref);
    };

    const handleOAuthLogin = (provider: GardenOAuthProvider) => {
        const currentUrl = new URL(window.location.href);
        currentUrl.searchParams.delete('prijava');
        posthog?.capture('user_oauth_started', {
            provider,
            surface: 'garden',
        });
        window.location.href = getGardenOAuthStartUrl({
            apiOrigin: getBrowserGrediceAppOrigin('api'),
            gardenOrigin: window.location.origin,
            provider,
            returnTo: returnTo ?? `${currentUrl.pathname}${currentUrl.search}`,
        });
    };

    // The dialog keeps the view it shows while it closes, and starts over
    // when it opens again, before it is painted.
    const [wasOpen, setWasOpen] = useState(open);
    if (wasOpen !== open) {
        setWasOpen(open);
        if (open) {
            setActiveTab(defaultTab);
            setEmailExpanded(false);
            setError(undefined);
            setShouldAnimateAuthContent(false);
            setTabSwitched(false);
        }
    }

    function handleOpenChange(nextOpen: boolean) {
        onOpenChange?.(nextOpen);
    }

    const handleTabChange = (value: string) => {
        if (value === 'login' || value === 'register') {
            setTabSwitched(true);
            setActiveTab(value);
            setError(undefined);
        }
    };

    const handleEmailExpand = () => {
        setTabSwitched(false);
        setShouldAnimateAuthContent(true);
        setEmailExpanded(true);
    };

    const handleProvidersBack = () => {
        restoreEmailTriggerFocusRef.current = true;
        setShouldAnimateAuthContent(true);
        setHeroReturns((count) => count + 1);
        setEmailExpanded(false);
        setError(undefined);
    };

    const authContent = emailExpanded ? 'email' : 'providers';
    // The step eases to its next height while the hero folds, so the card
    // changes height in one ease. The form is taller than the providers,
    // and a centred card that grew at once would jump up.
    const stepFrame = useStepFrameHeight(authContent);
    // With a guest button this is the start of the game, so it greets the
    // player. A caller's own title always shows as it is.
    const isStartScreen = Boolean(onContinueWithoutLogin);
    const heading =
        title ?? (isStartScreen ? 'Tvoj vrt te čeka' : defaultTitle);
    // The greeting line offers the guest button, so it goes with it: it
    // folds away for the email form, like the hero.
    const intro =
        description ??
        (isStartScreen
            ? 'Kreni odmah kao gost ili se prijavi u svoj vrt.'
            : undefined);
    const introFolded = !description && emailExpanded;
    const bannerShown = open && showBanner;

    return (
        <>
            {bannerShown ? <LoginBanner /> : null}
            <GameModal
                open={open}
                title={title ?? defaultTitle}
                className={cx(
                    'md:max-w-[27rem]',
                    bannerShown && styles.belowBanner,
                    // A sheet that cannot be swiped away shows no handle.
                    !dismissible && '[&>[data-modal-drawer-handle]]:hidden',
                )}
                dismissible={dismissible}
                onOpenChange={handleOpenChange}
                overlayClassName={
                    isStartScreen ? styles.startBackdrop : undefined
                }
            >
                <Tabs
                    value={activeTab}
                    onValueChange={handleTabChange}
                    className="w-full"
                >
                    <Stack spacing={5}>
                        {/* The hero greets on the first view; the email form
                            keeps only the title, so it fits short screens. */}
                        <Stack
                            spacing={3}
                            alignItems="center"
                            className="pt-1 text-center"
                        >
                            {/* The hero folds away for the email form and
                                pops back with the providers. */}
                            <div
                                aria-hidden
                                className={styles.heroFrame}
                                data-collapsed={emailExpanded || undefined}
                                inert={emailExpanded || undefined}
                            >
                                <div className={styles.heroFold}>
                                    <Image
                                        alt=""
                                        className={styles.hero}
                                        height={336}
                                        key={heroReturns}
                                        src={loginGardenHeroArtwork}
                                        unoptimized
                                        width={496}
                                    />
                                </div>
                            </div>
                            <Stack spacing={1} alignItems="center">
                                <Typography
                                    level="h3"
                                    component="h2"
                                    className="text-balance text-2xl font-extrabold"
                                >
                                    {heading}
                                </Typography>
                                {intro ? (
                                    <div
                                        className={styles.introFrame}
                                        data-collapsed={
                                            introFolded || undefined
                                        }
                                    >
                                        <div className={styles.introFold}>
                                            <Typography
                                                level="body2"
                                                className={cx(
                                                    styles.soft,
                                                    'max-w-[22rem] text-pretty font-semibold',
                                                )}
                                            >
                                                {intro}
                                            </Typography>
                                        </div>
                                    </div>
                                ) : null}
                            </Stack>
                        </Stack>
                        <div
                            ref={stepFrame.ref}
                            className={cx(
                                'w-full',
                                styles.stepFrame,
                                stepFrame.className,
                            )}
                            style={stepFrame.style}
                        >
                            <div
                                key={authContent}
                                className={
                                    shouldAnimateAuthContent
                                        ? styles.authStep
                                        : 'w-full'
                                }
                                data-auth-content={authContent}
                                data-testid="auth-content-transition"
                            >
                                {!emailExpanded ? (
                                    <Stack spacing={4}>
                                        {onContinueWithoutLogin ? (
                                            <>
                                                <GameCandyButton
                                                    className="min-h-14 text-lg"
                                                    fullWidth
                                                    onClick={
                                                        onContinueWithoutLogin
                                                    }
                                                    size="lg"
                                                    startDecorator={
                                                        <GameSeedlingIcon
                                                            aria-hidden
                                                            className={cx(
                                                                providerArtClassName,
                                                                'size-8 shrink-0',
                                                            )}
                                                        />
                                                    }
                                                    tone="grass"
                                                >
                                                    {continueWithoutLoginLabel}
                                                </GameCandyButton>
                                                <div
                                                    aria-hidden
                                                    className="flex items-center gap-3"
                                                >
                                                    <span
                                                        className={cx(
                                                            gameCardRuleClassName,
                                                            'h-0.5 flex-1',
                                                        )}
                                                    />
                                                    <span
                                                        className={cx(
                                                            styles.soft,
                                                            styles.dividerLabel,
                                                        )}
                                                    >
                                                        ili se prijavi
                                                    </span>
                                                    <span
                                                        className={cx(
                                                            gameCardRuleClassName,
                                                            'h-0.5 flex-1',
                                                        )}
                                                    />
                                                </div>
                                            </>
                                        ) : null}
                                        <Stack spacing={2.5}>
                                            <LoginProviderButton
                                                icon={<GoogleLogo />}
                                                lastUsed={
                                                    lastLoginProvider ===
                                                    'google'
                                                }
                                                onClick={() =>
                                                    handleOAuthLogin('google')
                                                }
                                            >
                                                Nastavi sa Google
                                            </LoginProviderButton>
                                            <LoginProviderButton
                                                icon={<FacebookLogo />}
                                                lastUsed={
                                                    lastLoginProvider ===
                                                    'facebook'
                                                }
                                                onClick={() =>
                                                    handleOAuthLogin('facebook')
                                                }
                                            >
                                                Nastavi sa Facebook
                                            </LoginProviderButton>
                                            <LoginProviderButton
                                                icon={
                                                    <GameMailboxIcon
                                                        aria-hidden
                                                        className={
                                                            providerArtClassName
                                                        }
                                                    />
                                                }
                                                id={emailTriggerId}
                                                onClick={handleEmailExpand}
                                            >
                                                Nastavi s emailom
                                            </LoginProviderButton>
                                        </Stack>
                                    </Stack>
                                ) : (
                                    <Stack spacing={4}>
                                        <TabsList className={styles.tabs}>
                                            <TabsTrigger
                                                className={gameChipTabClassName}
                                                value="login"
                                            >
                                                Prijava
                                            </TabsTrigger>
                                            <TabsTrigger
                                                className={gameChipTabClassName}
                                                value="register"
                                            >
                                                Registracija
                                            </TabsTrigger>
                                        </TabsList>
                                        <TabsContent
                                            value="login"
                                            className={cx(
                                                'mt-0',
                                                // Only the tab coming in:
                                                // the one going out would
                                                // stay beside it to finish.
                                                tabSwitched &&
                                                    activeTab === 'login' &&
                                                    authTabTransitionClassName,
                                            )}
                                        >
                                            <Stack spacing={3}>
                                                <EmailPasswordForm
                                                    autoFocusEmail
                                                    onSubmit={handleLogin}
                                                    submitText="Prijava"
                                                />
                                                {error && (
                                                    <LoginNotice key={error}>
                                                        {error}
                                                    </LoginNotice>
                                                )}
                                            </Stack>
                                        </TabsContent>
                                        <TabsContent
                                            value="register"
                                            className={cx(
                                                'mt-0',
                                                // Only the tab coming in:
                                                // the one going out would
                                                // stay beside it to finish.
                                                tabSwitched &&
                                                    activeTab === 'register' &&
                                                    authTabTransitionClassName,
                                            )}
                                        >
                                            <Stack spacing={3}>
                                                <EmailPasswordForm
                                                    autoFocusEmail
                                                    onSubmit={handleRegister}
                                                    submitText="Registriraj se"
                                                    registration
                                                />
                                                {error && (
                                                    <LoginNotice key={error}>
                                                        {error}
                                                    </LoginNotice>
                                                )}
                                            </Stack>
                                        </TabsContent>
                                        <GameCandyButton
                                            className="mx-auto"
                                            onClick={handleProvidersBack}
                                            startDecorator={
                                                <ArrowLeft
                                                    aria-hidden="true"
                                                    className="size-4 shrink-0"
                                                    strokeWidth={3}
                                                />
                                            }
                                            tone="cream"
                                        >
                                            Natrag na druge načine prijave
                                        </GameCandyButton>
                                    </Stack>
                                )}
                            </div>
                        </div>
                    </Stack>
                </Tabs>
            </GameModal>
        </>
    );
}
