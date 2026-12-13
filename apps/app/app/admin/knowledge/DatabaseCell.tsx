'use client';
import type {
    KnowledgeColumn,
    KnowledgeRelation,
} from '@gredice/storage/knowledge';
import { SelectItems } from '@gredice/ui/SelectItems';
import { cx } from '@gredice/ui/utils';
import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import {
    computed,
    dateParts,
    dateValue,
    moveDate,
    numeric,
} from './databaseModel';

export type RelationRow = KnowledgeRelation;
export type CellProps = {
    column: KnowledgeColumn;
    label: string;
    value: string;
    editable: boolean;
    pending?: boolean;
    options?: string[];
    relations?: RelationRow[];
    onCommit: (value: string) => Promise<boolean>;
};

export function DatabaseCell({
    column,
    value,
    label,
    editable,
    pending = false,
    options = [],
    relations = [],
    onCommit,
}: CellProps) {
    const [draft, setDraft] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const active = useRef(false);
    const originalCell = useRef(value);
    const list = useId();
    const disabled = saving || pending;
    const type = column.type;
    const date = type === 'date' ? dateParts(value) : undefined;
    const original =
        type === 'date'
            ? dateValue(value)
            : type === 'number' && numeric(value) !== undefined
              ? value.replace('€', '').trim()
              : value;
    const classes =
        'min-h-9 w-full min-w-0 px-2 py-1.5 text-left text-sm rounded-sm hover:bg-muted/70 focus-visible:outline-2 focus-visible:outline-ring';
    async function commit(next: string) {
        if (disabled || active.current) return;
        if (draft !== null && value !== originalCell.current) return;
        if (next === original) {
            setDraft(null);
            return;
        }
        active.current = true;
        setSaving(true);
        try {
            if (await onCommit(type === 'date' ? moveDate(value, next) : next))
                setDraft(null);
        } finally {
            active.current = false;
            setSaving(false);
        }
    }
    const changeable = editable && !computed(column);
    if (type === 'checkbox')
        return (
            <label className={cx(classes, 'flex items-center')}>
                <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    aria-label={label}
                    checked={value === 'true'}
                    disabled={!changeable || disabled}
                    onChange={(event) =>
                        void commit(String(event.target.checked))
                    }
                />
            </label>
        );
    const parts = Array.from(
        new Set(
            value
                .split(',')
                .map((p) => p.trim())
                .filter(Boolean),
        ),
    );
    if (type === 'relation' || type === 'multi') {
        const choices = (
            type === 'relation'
                ? relations
                      .filter(
                          (r) =>
                              !column.targetDatabaseId ||
                              (r.isRecord &&
                                  r.parentId === column.targetDatabaseId),
                      )
                      .map((r) => ({ value: r.id, label: r.title }))
                : options.map((v) => ({ value: v, label: v }))
        ).filter((c) => !parts.includes(c.value));
        return (
            <div className="flex flex-wrap items-center gap-1 p-1 text-sm">
                {parts.map((part) => {
                    const target =
                        type === 'relation' &&
                        relations.find((r) => r.id === part);
                    return (
                        <span
                            key={part}
                            className="inline-flex max-w-full items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-xs"
                        >
                            {target ? (
                                <Link
                                    href={`/knowledge/${target.id}`}
                                    prefetch={false}
                                    className="truncate underline"
                                >
                                    {target.title}
                                </Link>
                            ) : (
                                <span className="truncate">
                                    {type === 'relation'
                                        ? 'Nedostupan zapis'
                                        : part}
                                </span>
                            )}
                            {changeable && (
                                <button
                                    type="button"
                                    disabled={disabled}
                                    aria-label={`Ukloni · ${target ? target.title : part}`}
                                    className="px-1 hover:bg-background"
                                    onClick={() =>
                                        void commit(
                                            parts
                                                .filter((v) => v !== part)
                                                .join(', '),
                                        )
                                    }
                                >
                                    ×
                                </button>
                            )}
                        </span>
                    );
                })}
                {changeable && choices.length > 0 ? (
                    <SelectItems
                        aria-label={label}
                        variant="plain"
                        className="min-w-24 flex-1 [&_button]:h-8"
                        disabled={disabled}
                        placeholder="+ Dodaj"
                        value=""
                        items={choices}
                        onValueChange={(v) => {
                            if (v) void commit([...parts, v].join(', '));
                        }}
                    />
                ) : (
                    !parts.length && (
                        <span className="px-1 text-muted-foreground">—</span>
                    )
                )}
            </div>
        );
    }
    if (type === 'select' && changeable)
        return (
            <select
                aria-label={label}
                className={cx(classes, 'cursor-pointer bg-transparent')}
                disabled={disabled}
                value={value}
                onChange={(e) => void commit(e.target.value)}
            >
                <option value="">Bez vrijednosti</option>
                {Array.from(new Set([...options, value]))
                    .filter(Boolean)
                    .map((v) => (
                        <option key={v} value={v}>
                            {v}
                        </option>
                    ))}
            </select>
        );
    if (draft !== null && changeable) {
        if (!saving && value !== originalCell.current) {
            return (
                <div className="space-y-1 p-2 text-sm">
                    <p role="alert">
                        Vrijednost je u međuvremenu promijenjena. Vaša promjena
                        nije spremljena.
                    </p>
                    <textarea
                        aria-label={label}
                        className="w-full rounded border p-1"
                        value={draft}
                        readOnly
                    />
                    <button
                        type="button"
                        className="underline"
                        onClick={() => setDraft(null)}
                    >
                        Prikaži novu vrijednost
                    </button>
                </div>
            );
        }
        const next = draft;
        const common = {
            'aria-label': label,
            ref: (el: HTMLInputElement | HTMLTextAreaElement | null) => {
                if (el && !disabled && document.activeElement !== el)
                    el.focus();
            },
            className:
                'block min-h-9 w-full min-w-0 rounded-sm border border-ring bg-background px-2 py-1.5 text-sm',
            disabled: saving,
            value: draft,
            onBlur: () => void commit(draft),
        };
        function key(
            event: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
        ) {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                setDraft(null);
            }
            if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
            ) {
                event.preventDefault();
                void commit(next);
            }
        }
        return type === 'text' ? (
            <textarea
                {...common}
                rows={Math.min(8, draft.split('\n').length)}
                onKeyDown={key}
                onChange={(e) => setDraft(e.target.value)}
            />
        ) : (
            <>
                <input
                    {...common}
                    type={
                        type === 'date'
                            ? 'date'
                            : type === 'url'
                              ? 'url'
                              : 'text'
                    }
                    inputMode={type === 'number' ? 'decimal' : undefined}
                    list={type === 'person' ? list : undefined}
                    onKeyDown={key}
                    onChange={(e) => setDraft(e.target.value)}
                />
                {type === 'person' && (
                    <datalist id={list}>
                        {options.map((v) => (
                            <option key={v} value={v} />
                        ))}
                    </datalist>
                )}
            </>
        );
    }
    const link =
        type === 'url' && /^https?:\/\//i.test(value) && URL.canParse(value);
    const text = (
        <span
            className={cx(
                'line-clamp-3 whitespace-pre-wrap [overflow-wrap:anywhere]',
                !value && 'text-muted-foreground',
                type === 'number' && 'tabular-nums',
            )}
        >
            {date
                ? [
                      new Date(date.day).toLocaleDateString('hr-HR', {
                          timeZone: 'UTC',
                      }),
                      date.time,
                  ]
                      .filter(Boolean)
                      .join(' ')
                : value || '—'}
        </span>
    );
    return (
        <div className="flex min-w-0 items-center gap-1">
            {changeable ? (
                <button
                    aria-label={label}
                    type="button"
                    className={classes}
                    disabled={disabled}
                    title={value}
                    onClick={() => {
                        originalCell.current = value;
                        setDraft(original);
                    }}
                >
                    {text}
                </button>
            ) : (
                <div className="min-w-0 px-2 py-1.5 text-sm" title={value}>
                    {text}
                </div>
            )}
            {link && (
                <a
                    href={value}
                    className="p-1 text-sm underline"
                    aria-label={`Otvori · ${label}`}
                    target="_blank"
                    rel="noreferrer"
                >
                    ↗
                </a>
            )}
        </div>
    );
}
