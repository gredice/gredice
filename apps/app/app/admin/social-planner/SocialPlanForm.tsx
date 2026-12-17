import type {
    KnowledgeAttachment,
    KnowledgeFields,
    KnowledgeSave,
    KnowledgeSection,
} from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Checkbox } from '@gredice/ui/Checkbox';
import { Input } from '@gredice/ui/Input';
import { Modal } from '@gredice/ui/Modal';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { SelectItems } from '@gredice/ui/SelectItems';
import { useId, useState } from 'react';
import { KnownPages } from '../../../src/KnownPages';
import { supportsStories } from '../../../src/social/publishingFormats';
import { PublishingFormatPicker } from '../social-publishing/PublishingFormatPicker';
import { SocialPlanMedia } from './SocialPlanMedia';
import {
    channelLabel,
    planChannels,
    planFormat,
    plannerStatuses,
    planProviders,
    validPlanCaption,
} from './socialPlannerModel';

type SocialPlanFormProps = {
    initial: KnowledgeSave;
    sections: KnowledgeSection[];
    channels: string[];
    owners: string[];
    files: KnowledgeAttachment[];
    onClose: () => void;
    onSave: (
        draft: KnowledgeSave,
        provider?: string,
    ) => Promise<string | undefined>;
    onTrash: (id: string, version: number) => Promise<string | undefined>;
};

export function SocialPlanForm({
    initial,
    sections,
    channels,
    owners,
    files,
    onClose,
    onSave,
    onTrash,
}: SocialPlanFormProps) {
    const ownerList = useId();
    const [draft, setDraft] = useState(initial);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [confirm, setConfirm] = useState<'discard' | 'trash' | null>(null);
    const { fields } = draft;
    const selected = [...new Set(fields.channels?.map(channelLabel))];
    const media = fields.media ?? [];
    const canEdit = Boolean(
        sections.find((s) => s.id === draft.sectionId)?.canEdit,
    );
    const busy = saving || uploading;
    const disabled = busy || !canEdit;
    const heading = draft.id ? 'Plan objave' : 'Novi plan objave';
    const format = planFormat(fields);
    const providers = planProviders(selected, format);
    const skipped = planChannels(selected).filter(
        (channel) => planProviders([channel], format).length === 0,
    );
    const feedOnly = providers
        .filter(({ name }) => format === 'both' && !supportsStories(name))
        .map(({ label }) => label);
    const handoffOptions =
        providers.length > 1
            ? [
                  {
                      name: 'all',
                      label: `sve podržane kanale (${providers.length})`,
                  },
                  ...providers,
              ]
            : providers;

    function change(next: Partial<KnowledgeFields>) {
        setDraft((current) => ({
            ...current,
            fields: { ...current.fields, ...next },
        }));
    }

    function close() {
        if (busy) return;
        if (initial !== draft) setConfirm('discard');
        else onClose();
    }

    async function run(action: () => Promise<string | undefined>) {
        if (disabled) return;
        setSaving(true);
        setError('');
        try {
            const message = await action();
            if (message) setError(message);
        } catch {
            setError('Promjena nije spremljena. Pokušaj ponovno.');
        } finally {
            setSaving(false);
        }
    }

    return (
        <Modal
            title={heading}
            open
            onOpenChange={(open) => {
                if (!open) close();
            }}
            className="ph-no-capture max-md:[&_input]:text-base max-md:[&_textarea]:text-base max-md:[&_select]:text-base max-w-3xl"
            dismissible={!busy}
        >
            <form
                className="min-w-0 space-y-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    void run(() => onSave(draft));
                }}
            >
                <div className="flex flex-wrap items-center justify-between gap-2 pr-7">
                    <h2 className="text-lg font-semibold">{heading}</h2>
                    {draft.id && (
                        <Button
                            href={KnownPages.KnowledgePage(draft.id)}
                            target="_blank"
                            rel="noreferrer"
                            variant="link"
                            size="sm"
                        >
                            Dokument i povijest
                        </Button>
                    )}
                </div>
                <fieldset className="min-w-0 space-y-3" disabled={disabled}>
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                        <Input
                            label="Naziv plana"
                            required
                            maxLength={512}
                            value={draft.title}
                            onChange={(event) =>
                                setDraft({
                                    ...draft,
                                    title: event.target.value,
                                })
                            }
                            fullWidth
                        />
                        <SelectItems
                            label="Odjeljak"
                            value={draft.sectionId}
                            disabled={
                                disabled ||
                                Boolean(draft.id) ||
                                media.length > 0
                            }
                            onValueChange={(sectionId) =>
                                setDraft({ ...draft, sectionId })
                            }
                            items={sections
                                .filter(
                                    (section) =>
                                        section.canEdit ||
                                        section.id === draft.sectionId,
                                )
                                .map((section) => ({
                                    value: section.id,
                                    label: section.name,
                                }))}
                        />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                        <SelectItems
                            label="Status plana"
                            value={fields.status ?? 'idea'}
                            items={plannerStatuses}
                            disabled={disabled}
                            onValueChange={(status) => change({ status })}
                        />
                        <Input
                            label="Planirani datum"
                            type="date"
                            min="1000-01-01"
                            max="9999-12-31"
                            value={fields.plannedDate ?? ''}
                            onChange={(event) =>
                                change({ plannedDate: event.target.value })
                            }
                            fullWidth
                        />
                        <Input
                            label="Zadužena osoba"
                            maxLength={512}
                            list={ownerList}
                            value={fields.owner ?? ''}
                            onChange={(event) =>
                                change({ owner: event.target.value })
                            }
                            fullWidth
                        />
                        <datalist id={ownerList}>
                            {owners.map((name) => (
                                <option key={name} value={name} />
                            ))}
                        </datalist>
                    </div>
                    <PublishingFormatPicker
                        value={format}
                        disabled={disabled}
                        onChange={(publishingFormat) =>
                            change({
                                publishingFormat,
                                channels: planChannels(selected),
                            })
                        }
                    />
                    <fieldset>
                        <legend className="mb-2 text-sm font-medium">
                            Kanali
                        </legend>
                        <div className="flex flex-wrap gap-x-4 gap-y-3">
                            {channels.map((value) => (
                                <Checkbox
                                    key={value}
                                    label={value}
                                    disabled={disabled}
                                    checked={selected.includes(value)}
                                    onCheckedChange={(checked) =>
                                        change({
                                            channels: checked
                                                ? [...selected, value]
                                                : selected.filter(
                                                      (ch) => ch !== value,
                                                  ),
                                        })
                                    }
                                />
                            ))}
                        </div>
                        {(format !== 'feed' || skipped.length > 0) && (
                            <div
                                className="mt-2 space-y-1 text-sm text-muted-foreground wrap-anywhere"
                                aria-live="polite"
                            >
                                {format !== 'feed' && (
                                    <p>
                                        Story je dostupan za Instagram i
                                        Facebook izravno ili putem Buffera.
                                    </p>
                                )}
                                {skipped.length > 0 && (
                                    <p className="font-medium text-foreground">
                                        Preskočeni kanali · {skipped.join(', ')}
                                    </p>
                                )}
                                {feedOnly.length > 0 && (
                                    <p className="font-medium text-foreground">
                                        Samo objava · {feedOnly.join(', ')}
                                    </p>
                                )}
                            </div>
                        )}
                    </fieldset>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Input
                            label="Vrsta sadržaja"
                            maxLength={512}
                            value={fields.contentType ?? ''}
                            placeholder="Fotografija, video, infografika…"
                            onChange={(event) =>
                                change({ contentType: event.target.value })
                            }
                            fullWidth
                        />
                        <Input
                            label="Poveznica na objavu"
                            type="url"
                            maxLength={2048}
                            value={fields.postUrl ?? ''}
                            placeholder="https://"
                            onChange={(event) =>
                                change({ postUrl: event.target.value })
                            }
                            fullWidth
                        />
                    </div>
                    <label className="block space-y-1 text-sm font-medium">
                        Tekst za objavu
                        <textarea
                            className="block w-full rounded-md border bg-field p-2 text-sm font-normal"
                            rows={4}
                            maxLength={40000}
                            value={fields.caption ?? ''}
                            onChange={(event) =>
                                change({ caption: event.target.value })
                            }
                        />
                    </label>
                    <SocialPlanMedia
                        files={files}
                        sectionId={draft.sectionId}
                        media={media}
                        canEdit={canEdit}
                        onBusy={setUploading}
                        onChange={(media) => change({ media })}
                    />
                    <label className="block space-y-1 text-sm font-medium">
                        Interne bilješke (Markdown)
                        <textarea
                            className="block w-full rounded-md border bg-field p-2 text-sm font-normal"
                            rows={4}
                            maxLength={500000}
                            value={draft.body}
                            onChange={(event) =>
                                setDraft({ ...draft, body: event.target.value })
                            }
                        />
                    </label>
                    {canEdit && (
                        <Button
                            type="button"
                            variant="outlined"
                            size="sm"
                            onClick={() =>
                                setDraft({
                                    ...draft,
                                    body: [
                                        draft.body,
                                        '### Prije objave\n\n- [ ] Logo\n- [ ] Poziv na akciju\n- [ ] Poveznica',
                                    ]
                                        .filter(Boolean)
                                        .join('\n\n'),
                                })
                            }
                        >
                            Dodaj kontrolni popis
                        </Button>
                    )}
                </fieldset>
                {canEdit && fields.status === 'review' && (
                    <section className="space-y-2 rounded-md bg-muted p-3 text-sm">
                        <h3 className="font-medium">Pripremi objavu</h3>
                        <p className="text-muted-foreground">
                            Spremit će se plan i otvoriti obrazac s tekstom za
                            objavu. Prilozi, datum i bilješke ostaju privatni.
                            Slanje potvrđuješ zasebno.
                        </p>
                        {providers.length === 0 ? (
                            <p>
                                {format === 'story'
                                    ? 'Za Story odaberi Instagram ili Facebook.'
                                    : 'Odaberi podržani kanal za objavu.'}
                            </p>
                        ) : !validPlanCaption(fields.caption) ? (
                            <p>
                                Unesi tekst za objavu bez privatnih poveznica.
                            </p>
                        ) : (
                            <div className="flex flex-wrap gap-2">
                                {handoffOptions.map((option) => (
                                    <Button
                                        type="button"
                                        key={option.name}
                                        size="sm"
                                        variant={
                                            option.name === 'all'
                                                ? 'solid'
                                                : 'outlined'
                                        }
                                        disabled={disabled}
                                        onClick={(event) => {
                                            if (
                                                event.currentTarget.form?.reportValidity()
                                            )
                                                void run(() =>
                                                    onSave(draft, option.name),
                                                );
                                        }}
                                    >
                                        Pripremi za {option.label}
                                    </Button>
                                ))}
                            </div>
                        )}
                    </section>
                )}
                {error && (
                    <p role="alert" className="text-sm text-red-600">
                        {error}
                    </p>
                )}
                {uploading && (
                    <p role="status" className="text-sm">
                        Učitavanje priloga…
                    </p>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2 max-md:sticky max-md:bottom-0 max-md:bg-background max-md:py-2 max-md:[&_button]:min-h-11">
                    {canEdit && draft.id && (
                        <Button
                            type="button"
                            className="mr-auto"
                            color="danger"
                            variant="plain"
                            disabled={busy}
                            onClick={() => setConfirm('trash')}
                        >
                            U smeće
                        </Button>
                    )}
                    <Button
                        type="button"
                        variant="outlined"
                        onClick={close}
                        disabled={busy}
                    >
                        Zatvori
                    </Button>
                    {canEdit && (
                        <Button type="submit" disabled={busy} loading={saving}>
                            Spremi plan
                        </Button>
                    )}
                </div>
            </form>
            {confirm && (
                <ModalConfirm
                    open
                    title="Potvrda"
                    header={
                        confirm === 'trash'
                            ? 'Premjestiti plan u smeće?'
                            : 'Odbaciti nespremljene promjene?'
                    }
                    confirmLabel={confirm === 'trash' ? 'U smeće' : 'Odbaci'}
                    onOpenChange={(open) => {
                        if (!open) setConfirm(null);
                    }}
                    onConfirm={() => {
                        const { id, version } = initial;
                        if (confirm === 'trash' && id && version !== undefined)
                            void run(() => onTrash(id, version));
                        else onClose();
                    }}
                />
            )}
        </Modal>
    );
}
