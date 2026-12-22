'use client';

import { useActionState, useId, useMemo, useState } from 'react';

export type McpConsoleRequest = {
    key: string;
    label: string;
    description: string;
    requiresAuth: boolean;
    payload: Record<string, unknown>;
};

type ConsoleResult = {
    status: number;
    statusText: string;
    authenticateHeader: string | null;
    body: unknown;
    elapsedMs: number;
};

function isJsonObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function formatJson(value: unknown) {
    return JSON.stringify(value, null, 2);
}

export function McpTestConsole({
    requests,
}: {
    requests: McpConsoleRequest[];
}) {
    const initialRequest = requests[0] ?? null;
    const [selectedKey, setSelectedKey] = useState(initialRequest?.key ?? '');
    const [requestBody, setRequestBody] = useState(
        initialRequest ? formatJson(initialRequest.payload) : '{}',
    );
    const [bearerToken, setBearerToken] = useState('');
    const [accountId, setAccountId] = useState('');
    const errorId = useId();
    const [edited, setEdited] = useState(false);
    const [outcome, run, isRunning] = useActionState(runRequest, null);
    const current = isRunning || edited ? null : outcome;
    const result = current?.result;
    const error = current?.error;

    const selectedRequest = useMemo(
        () =>
            requests.find((request) => request.key === selectedKey) ??
            initialRequest,
        [initialRequest, requests, selectedKey],
    );

    function selectRequest(request: McpConsoleRequest) {
        setSelectedKey(request.key);
        setRequestBody(formatJson(request.payload));
        setEdited(true);
    }

    async function runRequest() {
        let parsed: unknown;
        try {
            parsed = JSON.parse(requestBody);
        } catch {
            return { error: 'Enter valid JSON.', invalidBody: true };
        }
        if (!isJsonObject(parsed)) {
            return {
                error: 'Request body must be a JSON object.',
                invalidBody: true,
            };
        }

        try {
            const headers = new Headers();
            headers.set('content-type', 'application/json');

            const token = bearerToken.trim();
            if (token) {
                headers.set('authorization', `Bearer ${token}`);
            }

            const selectedAccountId = accountId.trim();
            if (selectedAccountId) {
                headers.set('x-gredice-account-id', selectedAccountId);
            }

            const startedAt = performance.now();
            const response = await fetch('/api/mcp', {
                method: 'POST',
                headers,
                body: JSON.stringify(parsed),
            });
            const elapsedMs = Math.round(performance.now() - startedAt);
            const text = await response.text();

            let body: unknown = text;
            if (text) {
                try {
                    body = JSON.parse(text);
                } catch {
                    body = text;
                }
            }

            const result: ConsoleResult = {
                status: response.status,
                statusText: response.statusText,
                authenticateHeader: response.headers.get('www-authenticate'),
                body,
                elapsedMs,
            };
            return {
                result,
                error: response.ok
                    ? null
                    : `Request failed (HTTP ${response.status}).`,
            };
        } catch {
            return {
                error: 'No response received. Check your connection and retry.',
            };
        }
    }

    return (
        <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
            <div className="rounded-md border border-border bg-card p-3">
                <div className="space-y-2">
                    {requests.map((request) => (
                        <button
                            className={`w-full rounded-md border px-3 py-2 text-left transition ${
                                request.key === selectedKey
                                    ? 'border-primary bg-secondary text-foreground'
                                    : 'border-border bg-background hover:bg-secondary'
                            }`}
                            key={request.key}
                            disabled={isRunning}
                            onClick={() => selectRequest(request)}
                            type="button"
                        >
                            <span className="block text-sm font-medium">
                                {request.label}
                            </span>
                            <span className="mt-1 block text-xs text-muted-foreground">
                                {request.description}
                            </span>
                            <span className="mt-2 inline-flex rounded-full border border-border px-2 py-0.5 text-[11px] uppercase tracking-wide">
                                {request.requiresAuth
                                    ? 'Bearer token'
                                    : 'No token'}
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            <div className="rounded-md border border-border bg-card p-4">
                <div
                    className="grid gap-3 md:grid-cols-2"
                    onChange={() => setEdited(true)}
                >
                    <label className="grid gap-1 text-sm font-medium">
                        Bearer token
                        <input
                            autoComplete="off"
                            disabled={isRunning}
                            className="rounded-md border border-input bg-background px-3 py-2 font-mono text-sm font-normal outline-hidden focus:ring-2 focus:ring-ring"
                            onChange={(event) =>
                                setBearerToken(event.currentTarget.value)
                            }
                            placeholder="Paste a gredice_session value or API JWT"
                            type="password"
                            value={bearerToken}
                        />
                    </label>
                    <label className="grid gap-1 text-sm font-medium">
                        Account ID
                        <input
                            autoComplete="off"
                            disabled={isRunning}
                            className="rounded-md border border-input bg-background px-3 py-2 font-mono text-sm font-normal outline-hidden focus:ring-2 focus:ring-ring"
                            onChange={(event) =>
                                setAccountId(event.currentTarget.value)
                            }
                            placeholder="Optional x-gredice-account-id"
                            type="text"
                            value={accountId}
                        />
                    </label>
                </div>

                <form
                    action={run}
                    aria-busy={isRunning}
                    aria-label="Run MCP request"
                    className="mt-4 grid gap-2"
                    onSubmit={(event) => {
                        if (isRunning) event.preventDefault();
                        else setEdited(false);
                    }}
                >
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <h2 className="text-base font-semibold">
                                {selectedRequest?.label ?? 'Request'}
                            </h2>
                            {selectedRequest ? (
                                <p className="text-sm text-muted-foreground">
                                    {selectedRequest.description}
                                </p>
                            ) : null}
                        </div>
                        <button
                            className="rounded-md bg-primary px-3 py-2 text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
                            disabled={isRunning}
                            type="submit"
                        >
                            {isRunning ? 'Running' : error ? 'Retry' : 'Run'}
                        </button>
                    </div>
                    <textarea
                        aria-label="JSON request body"
                        aria-invalid={current?.invalidBody || undefined}
                        aria-describedby={
                            current?.invalidBody ? errorId : undefined
                        }
                        disabled={isRunning}
                        className="min-h-[260px] resize-y rounded-md border border-input bg-background p-3 font-mono text-sm outline-hidden focus:ring-2 focus:ring-ring"
                        onChange={(event) => {
                            setEdited(true);
                            setRequestBody(event.currentTarget.value);
                        }}
                        spellCheck={false}
                        value={requestBody}
                    />
                </form>
                <span className="sr-only" role="status">
                    {isRunning
                        ? 'Running request'
                        : result && !error
                          ? `Received HTTP ${result.status}`
                          : null}
                </span>
                {error ? (
                    <div
                        id={errorId}
                        role="alert"
                        className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100"
                    >
                        {error}
                    </div>
                ) : null}

                {result ? (
                    <div className="mt-4">
                        <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                            <span className="rounded-full border border-border px-2 py-0.5 font-mono">
                                HTTP {result.status} {result.statusText}
                            </span>
                            <span className="rounded-full border border-border px-2 py-0.5 font-mono">
                                {result.elapsedMs}ms
                            </span>
                        </div>
                        <pre className="max-h-[420px] overflow-auto rounded-md border border-border bg-slate-950 p-3 text-xs leading-relaxed text-slate-50">
                            {formatJson({
                                wwwAuthenticate: result.authenticateHeader,
                                body: result.body,
                            })}
                        </pre>
                    </div>
                ) : null}
            </div>
        </div>
    );
}
