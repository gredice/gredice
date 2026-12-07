'use client';

import { Button } from '@gredice/ui/Button';
import { Copy } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { InlineLoginDialog } from '../../components/auth/InlineLoginDialog';
import {
    currentUserQueryKey,
    useCurrentUser,
} from '../../hooks/useCurrentUser';
import { KnownPages } from '../../src/KnownPages';

type Access = { expiresAt: number; token: string; userId: string };

const tokenTimeFormat = new Intl.DateTimeFormat('hr-HR', {
    hour: '2-digit',
    minute: '2-digit',
});

function readToken(payload: unknown, userId: string): Access | null {
    if (
        !payload ||
        typeof payload !== 'object' ||
        !('token' in payload) ||
        typeof payload.token !== 'string' ||
        !payload.token ||
        !('expiresAt' in payload) ||
        typeof payload.expiresAt !== 'string' ||
        !('scope' in payload) ||
        payload.scope !== 'mcp:read'
    ) {
        return null;
    }

    const expiresAt = Date.parse(payload.expiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
        return null;
    }
    return { expiresAt, token: payload.token, userId };
}

export function McpTokenPanel() {
    const { data: currentUser, isLoading } = useCurrentUser();
    const queryClient = useQueryClient();
    const [access, setAccess] = useState<Access | null>(null);
    const [isIssuing, setIsIssuing] = useState(false);
    const [loginOpen, setLoginOpen] = useState(false);
    const [notice, setNotice] = useState('');
    const userId = currentUser?.isTemporary ? undefined : currentUser?.id;
    const activeAccess = access?.userId === userId ? access : null;

    useEffect(() => {
        if (!access) return;

        if (access.userId !== userId) {
            setAccess(null);
            setNotice('');
            return;
        }

        const timeout = window.setTimeout(() => {
            setAccess(null);
            setNotice('Token je istekao. Izradi novi za nastavak.');
        }, access.expiresAt - Date.now());
        return () => window.clearTimeout(timeout);
    }, [access, userId]);

    async function issueToken() {
        if (!userId || isIssuing) return;

        setNotice('');
        setIsIssuing(true);
        try {
            const response = await fetch('/api/gredice/api/mcp/tokens', {
                method: 'POST',
                cache: 'no-store',
                headers: { 'Content-Type': 'application/json' },
                body: '{}',
                redirect: 'error',
                signal: AbortSignal.timeout(10_000),
            });
            if (response.status === 401) {
                void queryClient.invalidateQueries({
                    queryKey: currentUserQueryKey,
                });
                setNotice('Prijavi se ponovno za izradu tokena.');
                setLoginOpen(true);
                return;
            }
            if (response.status === 403) {
                setNotice(
                    'Token nije dostupan za ovaj račun. Provjeri prijavu i odabrani račun.',
                );
                return;
            }
            if (response.status === 201) {
                const nextAccess = readToken(await response.json(), userId);
                if (nextAccess) {
                    setAccess(nextAccess);
                    return;
                }
            }
            setNotice('Izrada tokena nije uspjela. Pokušaj ponovno.');
        } catch {
            setNotice('Izrada tokena nije uspjela. Pokušaj ponovno.');
        } finally {
            setIsIssuing(false);
        }
    }

    async function copyToken() {
        if (!activeAccess) return;
        if (activeAccess.expiresAt <= Date.now()) {
            setAccess(null);
            setNotice('Token je istekao. Izradi novi za nastavak.');
            return;
        }
        try {
            await navigator.clipboard.writeText(activeAccess.token);
            setNotice('Token je kopiran. Zalijepi ga u postavke MCP klijenta.');
        } catch {
            setNotice(
                'Kopiranje nije uspjelo. Dopusti pristup međuspremniku pa pokušaj ponovno.',
            );
        }
    }

    return (
        <Stack spacing={4}>
            <div className="flex flex-wrap items-center gap-3">
                {activeAccess ? (
                    <Button type="button" onClick={copyToken}>
                        <Copy aria-hidden className="size-4" />
                        Kopiraj token
                    </Button>
                ) : userId ? (
                    <Button
                        type="button"
                        disabled={isIssuing}
                        onClick={issueToken}
                    >
                        {isIssuing ? 'Izrada tokena…' : 'Izradi MCP token'}
                    </Button>
                ) : (
                    <Button
                        type="button"
                        disabled={isLoading}
                        onClick={() => setLoginOpen(true)}
                    >
                        Prijavi se za MCP token
                    </Button>
                )}
                {activeAccess ? (
                    <Typography level="body2" secondary>
                        Token vrijedi do{' '}
                        <time
                            dateTime={new Date(
                                activeAccess.expiresAt,
                            ).toISOString()}
                        >
                            {tokenTimeFormat.format(activeAccess.expiresAt)}
                        </time>
                        .
                    </Typography>
                ) : null}
            </div>
            <div role="status" className="text-sm text-secondary-foreground">
                {notice}
            </div>
            <InlineLoginDialog
                description="Prijavi se da izradiš MCP token za svoj račun."
                onAuthenticated={() => setNotice('')}
                onOpenChange={setLoginOpen}
                open={loginOpen}
                returnTo={KnownPages.MCP}
            />
        </Stack>
    );
}
