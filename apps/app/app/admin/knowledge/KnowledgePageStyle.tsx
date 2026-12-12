import type {
    KnowledgeAttachment,
    KnowledgeFields,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Camera, FullWidth, SmileHappy } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { useState } from 'react';
import { fileUrl, imageSource, inlineImage } from './knowledgeModel';

const covers = [
    {
        token: 'sage',
        title: 'Kadulja',
        color: 'bg-emerald-100 dark:bg-emerald-900',
    },
    { token: 'sky', title: 'Nebo', color: 'bg-sky-100 dark:bg-sky-900' },
    {
        token: 'sand',
        title: 'Pijesak',
        color: 'bg-amber-100 dark:bg-amber-900',
    },
    { token: 'rose', title: 'Ruža', color: 'bg-rose-100 dark:bg-rose-900' },
    {
        token: 'violet',
        title: 'Ljubičica',
        color: 'bg-violet-100 dark:bg-violet-900',
    },
];
const icons = [
    '🌱',
    '🌿',
    '🌳',
    '🌻',
    '🍀',
    '🪴',
    '🍅',
    '🥕',
    '🍓',
    '🐝',
    '☀️',
    '💧',
    '🌍',
    '🚜',
    '🏡',
    '📚',
    '🗂️',
    '📋',
    '📆',
    '✏️',
    '💡',
    '🎯',
    '📣',
    '📌',
    '🛠️',
    '📦',
    '📊',
    '🔍',
    '✅',
    '⭐',
];
const trigger =
    'inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground';
export function KnowledgePageStyle({
    fields,
    files,
    update,
    upload,
}: {
    fields: KnowledgeFields;
    files: KnowledgeAttachment[];
    update?: (
        changes: Pick<KnowledgeFields, 'cover' | 'icon' | 'fullWidth'>,
    ) => void;
    upload: (file: File) => Promise<string>;
}) {
    const [picker, setPicker] = useState<'cover' | 'icon'>();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const cover = covers.find((c) => c.token === fields.cover);
    const src = fields.cover && imageSource(fileUrl(fields.cover));
    const image = files.filter((f) => inlineImage(f.mime));
    const icon = picker === 'icon';
    function select(value?: string) {
        if (picker) update?.({ [picker]: value });
        setPicker(undefined);
    }
    if (!update && !cover && !src && !fields.icon) return null;
    return (
        <div>
            {(cover || src) && (
                <div
                    className={cx(
                        'relative h-32 overflow-hidden rounded-md @2xl/wiki:h-44',
                        cover?.color,
                    )}
                >
                    {src && (
                        <Image
                            fill
                            unoptimized
                            className="object-cover"
                            src={src}
                            alt=""
                        />
                    )}
                </div>
            )}
            <div
                className={cx(
                    'relative flex flex-wrap items-end gap-1',
                    fields.icon && (cover || src) && '-mt-7 pl-3',
                )}
            >
                {fields.icon &&
                    (update ? (
                        <button
                            type="button"
                            className="rounded-lg p-1 text-5xl hover:bg-accent/70"
                            aria-label="Promijeni ikonu"
                            onClick={() => setPicker('icon')}
                        >
                            {fields.icon}
                        </button>
                    ) : (
                        <span className="text-5xl">{fields.icon}</span>
                    ))}
                {update && (
                    <div className="flex flex-wrap gap-1 pt-1 transition-opacity focus-within:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/document:opacity-100 [@media(hover:hover)]:focus-within:opacity-100">
                        {!fields.icon && (
                            <button
                                className={trigger}
                                type="button"
                                onClick={() => setPicker('icon')}
                            >
                                <SmileHappy className="size-3.5" />
                                Dodaj ikonu
                            </button>
                        )}
                        <button
                            className={trigger}
                            type="button"
                            onClick={() => {
                                setPicker('cover');
                                setError('');
                            }}
                        >
                            <Camera className="size-3.5" />
                            {fields.cover
                                ? 'Promijeni naslovnicu'
                                : 'Dodaj naslovnicu'}
                        </button>
                        <button
                            className={cx(
                                trigger,
                                fields.fullWidth && 'bg-accent text-foreground',
                            )}
                            type="button"
                            aria-pressed={!!fields.fullWidth}
                            onClick={() =>
                                update({ fullWidth: !fields.fullWidth })
                            }
                        >
                            <FullWidth className="size-3.5" />
                            Puna širina
                        </button>
                    </div>
                )}
            </div>
            {picker && (
                <Modal
                    open
                    onOpenChange={(open) => {
                        if (!open) setPicker(undefined);
                    }}
                    dismissible={!pending}
                    title={icon ? 'Ikona stranice' : 'Naslovnica'}
                    className="ph-no-capture max-w-md"
                >
                    <div className="space-y-4">
                        <h2 className="font-semibold">
                            {icon ? 'Ikona stranice' : 'Naslovnica'}
                        </h2>
                        {icon ? (
                            <div className="grid grid-cols-6 gap-1">
                                {icons.map((value) => (
                                    <button
                                        type="button"
                                        key={value}
                                        aria-pressed={fields.icon === value}
                                        className="rounded-md py-2 text-xl hover:bg-accent aria-pressed:bg-accent"
                                        onClick={() => select(value)}
                                    >
                                        {value}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <fieldset disabled={pending} className="space-y-3">
                                <div className="grid grid-cols-5 gap-2">
                                    {covers.map((c) => (
                                        <button
                                            type="button"
                                            key={c.token}
                                            className={cx(
                                                c.color,
                                                'h-12 rounded-md hover:ring-2 hover:ring-primary aria-pressed:ring-2',
                                            )}
                                            title={c.title}
                                            aria-label={c.title}
                                            aria-pressed={
                                                fields.cover === c.token
                                            }
                                            onClick={() => select(c.token)}
                                        />
                                    ))}
                                </div>
                                <label className="grid gap-1 text-sm">
                                    {pending
                                        ? 'Prijenos slike…'
                                        : 'Prenesi privatnu sliku do 4 MB'}
                                    <input
                                        type="file"
                                        className="max-w-full"
                                        accept="image/png,image/jpeg,image/gif,image/webp,image/avif"
                                        onChange={async (event) => {
                                            const file =
                                                event.target.files?.[0];
                                            event.target.value = '';
                                            if (!file) return;
                                            if (!inlineImage(file.type))
                                                return setError(
                                                    'Odaberite podržanu slikovnu datoteku.',
                                                );
                                            setPending(true);
                                            setError('');
                                            try {
                                                const path = await upload(file);
                                                if (!imageSource(path))
                                                    throw new Error(
                                                        'Slika nije dostupna.',
                                                    );
                                                select(path.split('/').at(-1));
                                            } catch (error) {
                                                setError(
                                                    error instanceof Error
                                                        ? error.message
                                                        : 'Prijenos nije uspio.',
                                                );
                                            } finally {
                                                setPending(false);
                                            }
                                        }}
                                    />
                                </label>
                                {!!image.length && (
                                    <div className="max-h-44 overflow-y-auto">
                                        {image.map((f) => (
                                            <button
                                                key={f.id}
                                                type="button"
                                                className="block w-full truncate rounded p-2 text-left text-sm hover:bg-accent"
                                                onClick={() => select(f.id)}
                                            >
                                                {f.name}
                                            </button>
                                        ))}
                                    </div>
                                )}
                                {error && (
                                    <p
                                        role="alert"
                                        className="text-sm text-red-600"
                                    >
                                        {error}
                                    </p>
                                )}
                            </fieldset>
                        )}
                        {fields[picker] && (
                            <Button
                                variant="plain"
                                size="sm"
                                disabled={pending}
                                onClick={() => select()}
                            >
                                {icon ? 'Ukloni ikonu' : 'Ukloni naslovnicu'}
                            </Button>
                        )}
                    </div>
                </Modal>
            )}
        </div>
    );
}
