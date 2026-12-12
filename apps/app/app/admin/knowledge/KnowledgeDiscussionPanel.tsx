'use client';
import { Button } from '@gredice/ui/Button';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { discussKnowledge } from './actions';
import type { Workspace } from './knowledgeHooks';

type Command = NonNullable<Parameters<typeof discussKnowledge>[2]>;
type ThreadData = Extract<
    Awaited<ReturnType<typeof discussKnowledge>>,
    { ok: true }
>['discussion'];
type Message = ThreadData['messages'][number];
type Props = Pick<Workspace, 'canEdit' | 'sectionId' | 'people'> & {
    id: string;
    version?: number;
    target?: string;
    request: typeof discussKnowledge;
    refresh: () => void;
};
const dateFormat = new Intl.DateTimeFormat('hr-HR', {
    timeZone: 'Europe/Zagreb',
    dateStyle: 'medium',
    timeStyle: 'short',
});

export function KnowledgeDiscussionPanel({
    id,
    sectionId,
    target,
    version,
    canEdit,
    people,
    request,
    refresh,
}: Props) {
    const [open, setOpen] = useState(Boolean(target));
    const revealed = useRef<string>(undefined);
    const [live, setLive] = useState(false);
    const lastRequested = useRef(0);
    const [data, setData] = useState<ThreadData>();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const [resolved, setResolved] = useState(false);
    const [mentionFilter, setMentionFilter] = useState(false);
    const [reply, setReply] = useState<Message>();
    const [confirm, setConfirm] = useState('');
    const [text, setText] = useState('');
    const [mentions, setMentions] = useState<string[]>([]);
    const editor = useRef<HTMLTextAreaElement>(null);
    const attempt = useRef<{ id: string; payload: string } | null>(null);
    const loading = useRef(false);
    const sequence = useRef(0);
    const lastActivity = useRef(0);
    const run = useCallback(
        async (command?: Command) => {
            if (!command && loading.current) return;
            const generation = ++sequence.current;
            loading.current = true;
            if (command) setPending(true);
            setError('');
            try {
                const result = await request(sectionId, id, command);
                if (sequence.current !== generation) return;
                if (!result.ok) {
                    if (!command) setData(undefined);
                    setError(result.error);
                    return;
                }
                setData(result.discussion);
                if (command?.type === 'post') {
                    attempt.current = null;
                    setReply(undefined);
                    setMentions([]);
                    setText('');
                    setResolved(false);
                    setMentionFilter(false);
                }
                if (command) {
                    setConfirm('');
                    document.dispatchEvent(
                        new Event('knowledge-discussion-change'),
                    );
                }
            } catch {
                setError('Provjerite vezu pa pokušajte ponovno.');
            } finally {
                if (generation === sequence.current) {
                    loading.current = false;
                    setPending(false);
                }
            }
        },
        [request, id, sectionId],
    );
    useEffect(() => {
        if (!open && !live) return;
        lastActivity.current = Date.now();
        void run();
        // Refresh while the discussion is in use, never in hidden or idle tabs.
        function active() {
            lastActivity.current = Date.now();
        }
        const poll = window.setInterval(() => {
            if (
                document.visibilityState === 'visible' &&
                Date.now() - lastActivity.current < 120000
            )
                void run();
        }, 15000);
        window.addEventListener('focus', active);
        document.addEventListener('keydown', active);
        document.addEventListener('pointerdown', active);
        return () => {
            window.clearInterval(poll);
            window.removeEventListener('focus', active);
            document.removeEventListener('keydown', active);
            document.removeEventListener('pointerdown', active);
        };
    }, [open, live, run]);
    useEffect(() => {
        if (
            !live ||
            !data ||
            !version ||
            data.version <= version ||
            lastRequested.current >= data.version
        )
            return;
        // Never replace an active draft, even if a different tab saves first.
        if (
            document.querySelector(
                '[data-knowledge-draft], [data-comment-draft], [data-knowledge-database] :focus',
            )
        )
            return;
        lastRequested.current = data.version;
        refresh();
    }, [data, version, live, refresh]);
    useEffect(() => {
        if (!target || revealed.current === target) return;
        setOpen(true);
        if (!data) return;
        const message = data.messages.find((m) => m.id === target);
        if (!message) return;
        const root = message.parentId
            ? data.messages.find((m) => m.id === message.parentId)
            : message;
        setMentionFilter(false);
        setResolved(Boolean(root?.resolvedAt));
        const frame = requestAnimationFrame(() => {
            const element = document.getElementById(`komentar-${target}`);
            if (element) {
                element.scrollIntoView({ block: 'center' });
                element.focus({ preventScroll: true });
                revealed.current = target;
            }
        });
        return () => cancelAnimationFrame(frame);
    }, [target, data]);
    const draft = !!(text || mentions.length);
    useEffect(() => {
        if (!draft) return;
        const guard = (event: BeforeUnloadEvent) => event.preventDefault();
        function leave(event: MouseEvent) {
            if (
                !event.defaultPrevented &&
                event.target instanceof Element &&
                event.target.closest('a[href]') &&
                !event.ctrlKey &&
                !event.metaKey &&
                !window.confirm(
                    'Komentar nije poslan. Želite li napustiti stranicu?',
                )
            ) {
                event.preventDefault();
                event.stopPropagation();
            }
        }
        window.addEventListener('beforeunload', guard);
        document.addEventListener('click', leave, true);
        return () => {
            window.removeEventListener('beforeunload', guard);
            document.removeEventListener('click', leave, true);
        };
    }, [draft]);
    function post() {
        if (!text.trim() || pending) return;
        const input = {
            body: text.trim(),
            mentions,
            parentId: reply?.id ?? null,
        };
        const payload = JSON.stringify(input);
        if (attempt.current?.payload !== payload)
            attempt.current = { id: crypto.randomUUID(), payload };
        void run({ type: 'post', ...input, requestId: attempt.current.id });
    }
    const messages = data?.messages ?? [];
    const replies = Map.groupBy(
        messages.filter((m) => m.parentId),
        (m) => m.parentId,
    );
    const roots = messages.filter(
        (m) =>
            !m.parentId &&
            (!m.deletedAt || replies.get(m.id)?.some((m) => !m.deletedAt)),
    );
    const shown = roots.filter(
        (root) =>
            Boolean(root.resolvedAt) === resolved &&
            (!mentionFilter ||
                root.mentioned ||
                replies.get(root.id)?.some((m) => m.mentioned)),
    );
    const count = roots.filter((r) => !r.resolvedAt).length;
    function message(m: Message) {
        return (
            <div
                id={`komentar-${m.id}`}
                key={m.id}
                tabIndex={-1}
                className="min-w-0 scroll-mt-24 space-y-1 rounded py-2 target:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <strong>{m.mine ? 'Vi' : (m.author ?? 'Član')}</strong>
                    <time
                        className="text-muted-foreground"
                        dateTime={m.createdAt.toISOString()}
                    >
                        {dateFormat.format(m.createdAt)}
                    </time>
                    {m.canRemove &&
                        !m.deletedAt &&
                        (confirm === m.id ? (
                            <>
                                <Button
                                    disabled={pending}
                                    size="sm"
                                    variant="plain"
                                    onClick={() =>
                                        run({ type: 'remove', id: m.id })
                                    }
                                >
                                    Potvrdi brisanje
                                </Button>
                                <Button
                                    size="sm"
                                    variant="plain"
                                    onClick={() => setConfirm('')}
                                >
                                    Odustani
                                </Button>
                            </>
                        ) : (
                            <button
                                type="button"
                                className="ml-auto text-muted-foreground hover:underline"
                                disabled={pending}
                                onClick={() => setConfirm(m.id)}
                            >
                                Izbriši
                            </button>
                        ))}
                </div>
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {m.mentions.length > 0 && (
                        <span className="mr-1 rounded bg-accent px-1 text-accent-foreground">
                            {m.mentions.map((name) => `@${name}`).join(' ')}
                        </span>
                    )}
                    {m.deletedAt ? 'Komentar je izbrisan.' : m.body}
                </p>
            </div>
        );
    }
    return (
        <section
            aria-label="Komentari"
            data-comment-draft={draft ? 'true' : undefined}
            className="ph-no-capture min-w-0 space-y-2 border-t pt-3 text-sm"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                    type="button"
                    disabled={pending}
                    aria-expanded={open}
                    className="flex items-center gap-2 font-medium hover:underline"
                    onClick={() => setOpen(!open)}
                >
                    <span aria-hidden>{open ? '▾' : '▸'}</span> Komentari{' '}
                    {data ? `· ${count}` : ''}
                    {!open && draft ? ' · Nacrt' : ''}
                </button>
                <Button
                    size="sm"
                    variant={live ? 'soft' : 'plain'}
                    aria-pressed={live}
                    title="Dok je kartica aktivna, svakih 15 sekundi provjeri verziju stranice i komentare."
                    onClick={() => setLive(!live)}
                >
                    {live ? 'Praćenje uključeno' : 'Prati promjene'}
                </Button>
                {open && (
                    <div className="flex flex-wrap gap-1">
                        <Button
                            size="sm"
                            variant={mentionFilter ? 'soft' : 'plain'}
                            aria-pressed={mentionFilter}
                            onClick={() => setMentionFilter(!mentionFilter)}
                        >
                            Za mene
                        </Button>
                        <Button
                            size="sm"
                            variant="plain"
                            onClick={() => setResolved(!resolved)}
                        >
                            {resolved ? 'Otvoreni' : 'Riješeni'}
                        </Button>
                        <Button
                            size="sm"
                            variant="plain"
                            disabled={pending}
                            onClick={() => run()}
                        >
                            Osvježi
                        </Button>
                    </div>
                )}
            </div>
            {!open && live && error && (
                <p role="alert" className="text-red-600">
                    {error}
                </p>
            )}
            {open && (
                <>
                    {error && (
                        <p role="alert" className="text-red-600">
                            {error}
                        </p>
                    )}
                    {data &&
                        version !== undefined &&
                        data.version > version && (
                            <div role="status" className="rounded border p-2">
                                Dostupna je novija verzija stranice.{' '}
                                <Button
                                    variant="plain"
                                    size="sm"
                                    onClick={refresh}
                                >
                                    Učitaj promjene
                                </Button>
                            </div>
                        )}
                    {!data && !error && (
                        <p role="status">Učitavanje komentara…</p>
                    )}
                    {data && !shown.length && (
                        <p className="py-2 text-xs text-muted-foreground">
                            {mentionFilter
                                ? 'Nema spominjanja.'
                                : resolved
                                  ? 'Nema riješenih razgovora.'
                                  : 'Nema otvorenih razgovora.'}
                        </p>
                    )}
                    <div className="divide-y">
                        {shown.map((root) => (
                            <article key={root.id} className="space-y-1 pb-2">
                                {message(root)}
                                <div className="ml-3 border-l pl-3">
                                    {replies
                                        .get(root.id)
                                        ?.filter((m) => !m.deletedAt)
                                        .map(message)}
                                </div>
                                {canEdit && (
                                    <div className="flex gap-2">
                                        {!resolved && (
                                            <Button
                                                size="sm"
                                                variant="plain"
                                                disabled={pending}
                                                onClick={() => {
                                                    setReply(root);
                                                    editor.current?.focus();
                                                }}
                                            >
                                                Odgovori
                                            </Button>
                                        )}
                                        <Button
                                            size="sm"
                                            variant="plain"
                                            disabled={pending}
                                            onClick={() =>
                                                run({
                                                    type: 'resolve',
                                                    id: root.id,
                                                    resolved: !resolved,
                                                })
                                            }
                                        >
                                            {resolved
                                                ? 'Ponovno otvori'
                                                : 'Označi riješenim'}
                                        </Button>
                                    </div>
                                )}
                            </article>
                        ))}
                    </div>
                    {canEdit && (
                        <form
                            className="space-y-2 rounded-lg border p-2"
                            onSubmit={(e) => {
                                e.preventDefault();
                                post();
                            }}
                        >
                            {reply && (
                                <div className="flex items-center gap-2 text-xs">
                                    <span className="flex-1 truncate">
                                        Odgovor ·{' '}
                                        {reply.body || 'Izbrisani komentar'}
                                    </span>
                                    <button
                                        type="button"
                                        disabled={pending}
                                        onClick={() => setReply(undefined)}
                                    >
                                        Odustani od odgovora
                                    </button>
                                </div>
                            )}
                            {mentions.map((key) => (
                                <button
                                    type="button"
                                    disabled={pending}
                                    className="mr-1 rounded bg-accent px-2 py-1 text-xs"
                                    key={key}
                                    onClick={() =>
                                        setMentions(
                                            mentions.filter((id) => id !== key),
                                        )
                                    }
                                >
                                    @
                                    {people.find((p) => p.id === key)?.name ??
                                        'Član'}{' '}
                                    ×
                                </button>
                            ))}
                            <textarea
                                aria-label="Novi komentar"
                                ref={editor}
                                className="block min-h-16 w-full resize-y rounded bg-transparent p-1"
                                placeholder="Napišite komentar…"
                                rows={2}
                                maxLength={4000}
                                value={text}
                                disabled={pending}
                                onChange={(e) => setText(e.target.value)}
                                onKeyDown={(e) => {
                                    if (
                                        (e.metaKey || e.ctrlKey) &&
                                        e.key === 'Enter'
                                    ) {
                                        e.preventDefault();
                                        post();
                                    }
                                }}
                            />
                            <div className="flex items-center justify-end gap-2">
                                {people.length > 0 && (
                                    <select
                                        className="mr-auto max-w-[55%] rounded bg-transparent p-1 text-xs"
                                        aria-label="Spomeni člana"
                                        disabled={
                                            pending || mentions.length >= 20
                                        }
                                        value=""
                                        onChange={(e) => {
                                            if (e.target.value)
                                                setMentions([
                                                    ...mentions,
                                                    e.target.value,
                                                ]);
                                            editor.current?.focus();
                                        }}
                                    >
                                        <option value="">
                                            @ Spomeni člana
                                        </option>
                                        {people
                                            .filter(
                                                (p) => !mentions.includes(p.id),
                                            )
                                            .map((p) => (
                                                <option key={p.id} value={p.id}>
                                                    {p.name}
                                                </option>
                                            ))}
                                    </select>
                                )}
                                <Button
                                    type="submit"
                                    size="sm"
                                    disabled={pending || !text.trim()}
                                >
                                    {pending
                                        ? 'Spremanje…'
                                        : reply
                                          ? 'Pošalji odgovor'
                                          : 'Komentiraj'}
                                </Button>
                            </div>
                        </form>
                    )}
                </>
            )}
        </section>
    );
}
