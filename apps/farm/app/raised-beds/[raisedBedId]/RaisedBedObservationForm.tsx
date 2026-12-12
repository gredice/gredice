'use client';

import {
    getObservationImagePathPrefix,
    MAX_OBSERVATION_IMAGE_COUNT,
    MAX_OBSERVATION_IMAGE_SIZE,
    MAX_OBSERVATION_NOTES_LENGTH,
    parseRaisedBedObservationTarget,
    type RaisedBedObservationTarget,
} from '@gredice/js/operations';
import { Alert } from '@gredice/ui/Alert';
import { Button } from '@gredice/ui/Button';
import { Edit, Send } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { upload } from '@vercel/blob/client';
import Image from 'next/image';
import { useEffect, useId, useRef, useState } from 'react';
import { TaskPhotoButtons } from '../../schedule/TaskPhotoButtons';
import {
    recoverRaisedBedObservationImageAction,
    submitRaisedBedObservationAction,
} from './observationActions';

type Photo = { id: string; file: File; preview: string; url?: string };

export function RaisedBedObservationForm({
    raisedBedId,
    userId,
    plants,
    disabled = false,
    initialTarget,
    bedLabel,
    wholeBed = false,
}: {
    raisedBedId: number;
    userId: string;
    plants: { label: string; target: RaisedBedObservationTarget }[];
    disabled?: boolean;
    initialTarget?: RaisedBedObservationTarget;
    bedLabel?: string;
    wholeBed?: boolean;
}) {
    const id = useId();
    const [open, setOpen] = useState(false);
    const defaultTarget = initialTarget ? JSON.stringify(initialTarget) : 'bed';
    const [targetValue, setTargetValue] = useState(defaultTarget);
    const cameraRef = useRef<HTMLInputElement>(null);
    const galleryRef = useRef<HTMLInputElement>(null);
    const targetUnavailable =
        targetValue !== 'bed' &&
        !plants.some((plant) => JSON.stringify(plant.target) === targetValue);
    const [notes, setNotes] = useState('');
    const [photos, setPhotos] = useState<Photo[]>([]);
    const [pending, setPending] = useState(false);
    const [submissionUncertain, setSubmissionUncertain] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const submissionId = useRef<string | null>(null);
    const retrySubmission = useRef<FormData | null>(null);
    const editingLocked = pending || submissionUncertain;
    const busy = useRef(false);
    const photosRef = useRef(photos);
    photosRef.current = photos;
    useEffect(
        () => () => {
            for (const photo of photosRef.current)
                URL.revokeObjectURL(photo.preview);
        },
        [],
    );

    const dirty = Boolean(photos.length || notes.trim());
    useEffect(() => {
        if (!dirty) return;
        function warnBeforeUnload(event: BeforeUnloadEvent) {
            event.preventDefault();
            event.returnValue = true;
        }
        function warnBeforeNavigation(event: MouseEvent) {
            const link =
                event.target instanceof Element
                    ? event.target.closest('a[href]')
                    : null;
            if (
                !(link instanceof HTMLAnchorElement) ||
                link.target === '_blank' ||
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey
            )
                return;
            if (
                !window.confirm(
                    'Opažanje još nije poslano. Želiš li napustiti stranicu?',
                )
            ) {
                event.preventDefault();
                event.stopPropagation();
            }
        }
        window.addEventListener('beforeunload', warnBeforeUnload);
        document.addEventListener('click', warnBeforeNavigation, true);
        return () => {
            window.removeEventListener('beforeunload', warnBeforeUnload);
            document.removeEventListener('click', warnBeforeNavigation, true);
        };
    }, [dirty]);

    function addPhotos(event: React.ChangeEvent<HTMLInputElement>) {
        const files = Array.from(event.target.files ?? []);
        event.target.value = '';
        if (photos.length + files.length > MAX_OBSERVATION_IMAGE_COUNT) {
            setError('Možeš dodati najviše 20 fotografija.');
            return;
        }
        if (
            files.some(
                (file) =>
                    !file.type.startsWith('image/') ||
                    file.size <= 0 ||
                    file.size > MAX_OBSERVATION_IMAGE_SIZE,
            )
        ) {
            setError('Odaberi fotografije manje od 25 MB.');
            return;
        }
        setError(null);
        setPhotos((current) => [
            ...current,
            ...files.map((file) => ({
                id: crypto.randomUUID(),
                file,
                preview: URL.createObjectURL(file),
            })),
        ]);
    }

    async function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy.current) return;
        busy.current = true;
        setPending(true);
        setError(null);
        setSuccess(null);
        submissionId.current ??= crypto.randomUUID();
        try {
            let formData = retrySubmission.current;
            if (!formData) {
                const target = parseRaisedBedObservationTarget(
                    targetValue === 'bed'
                        ? { kind: 'bed', raisedBedId }
                        : JSON.parse(targetValue),
                );
                const imageUrls: string[] = [];
                for (const photo of photos) {
                    let url = photo.url;
                    if (!url) {
                        const extension =
                            photo.file.name
                                .split('.')
                                .pop()
                                ?.replace(/[^a-z0-9]/gi, '')
                                .slice(0, 10) || 'jpg';
                        const pathname = `${getObservationImagePathPrefix(raisedBedId, userId, submissionId.current)}${photo.id}.${extension}`;
                        try {
                            const blob = await upload(pathname, photo.file, {
                                access: 'public',
                                handleUploadUrl:
                                    '/api/raised-beds/observations/images/upload',
                                clientPayload: JSON.stringify({
                                    target,
                                    submissionId: submissionId.current,
                                }),
                            });
                            url = blob.url;
                        } catch (uploadError) {
                            url =
                                (await recoverRaisedBedObservationImageAction({
                                    target,
                                    submissionId: submissionId.current,
                                    pathname,
                                })) ?? undefined;
                            if (!url) throw uploadError;
                        }
                        setPhotos((current) =>
                            current.map((item) =>
                                item.id === photo.id ? { ...item, url } : item,
                            ),
                        );
                    }
                    imageUrls.push(url);
                }
                formData = new FormData();
                formData.set('target', JSON.stringify(target));
                formData.set('submissionId', submissionId.current);
                formData.set('notes', notes);
                formData.set('imageUrls', JSON.stringify(imageUrls));
            }
            retrySubmission.current = formData;
            const result = await submitRaisedBedObservationAction(formData);
            if (!result.success) {
                if (result.submissionUncertain || submissionUncertain) {
                    setSubmissionUncertain(true);
                    setError(
                        'Slanje nije potvrđeno. Pokušaj ponovno s istim opažanjem.',
                    );
                } else {
                    retrySubmission.current = null;
                    setError(result.message);
                }
                return;
            }
            for (const photo of photos) URL.revokeObjectURL(photo.preview);
            setPhotos([]);
            setNotes('');
            setTargetValue(defaultTarget);
            submissionId.current = null;
            retrySubmission.current = null;
            setSubmissionUncertain(false);
            setSuccess(result.message);
            setOpen(false);
        } catch {
            if (retrySubmission.current) {
                setSubmissionUncertain(true);
                setError(
                    'Slanje nije potvrđeno. Pokušaj ponovno s istim opažanjem.',
                );
            } else {
                setError(
                    'Opažanje nije poslano. Provjeri vezu i pokušaj ponovno.',
                );
            }
        } finally {
            busy.current = false;
            setPending(false);
        }
    }

    return (
        <div className="space-y-2">
            <Modal
                title="Novo opažanje"
                dismissible={!pending}
                open={open}
                onOpenChange={(next) => {
                    if (!busy.current) setOpen(next);
                }}
                trigger={
                    <Button
                        disabled={disabled && !submissionUncertain}
                        variant={initialTarget ? 'solid' : 'outlined'}
                        size="lg"
                        className={
                            initialTarget
                                ? 'w-full rounded-xl text-sm'
                                : 'h-auto min-h-11 w-full whitespace-normal rounded-xl bg-card px-2 text-sm'
                        }
                        startDecorator={<Edit className="size-4" aria-hidden />}
                    >
                        {wholeBed
                            ? 'Opažanje za cijelu gredicu'
                            : 'Zabilježi opažanje'}
                    </Button>
                }
            >
                <form onSubmit={submit} className="min-w-0 space-y-4">
                    <div className="pr-6">
                        <h2 className="farm-dialog-title">Novo opažanje</h2>
                        {bedLabel && (
                            <p className="text-xs text-muted-foreground">
                                {bedLabel}
                            </p>
                        )}
                    </div>
                    <div className="space-y-1">
                        <label
                            htmlFor={`${id}-target`}
                            className="text-sm font-medium"
                        >
                            Opažanje za
                        </label>
                        <select
                            id={`${id}-target`}
                            value={targetValue}
                            onChange={(event) =>
                                setTargetValue(event.target.value)
                            }
                            disabled={editingLocked}
                            className="farm-field"
                        >
                            <option value="bed">Cijela gredica</option>
                            {targetUnavailable && (
                                <option value={targetValue} disabled>
                                    {submissionUncertain
                                        ? 'Odabrana biljka više nije na popisu'
                                        : 'Biljka više nije dostupna — ponovno odaberi'}
                                </option>
                            )}
                            {plants.map((plant) => (
                                <option
                                    key={JSON.stringify(plant.target)}
                                    value={JSON.stringify(plant.target)}
                                >
                                    {plant.label}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="space-y-1">
                        <label
                            htmlFor={`${id}-notes`}
                            className="text-sm font-medium"
                        >
                            Tekst opažanja ili fotografija
                        </label>
                        <textarea
                            id={`${id}-notes`}
                            value={notes}
                            onChange={(event) => setNotes(event.target.value)}
                            disabled={editingLocked}
                            maxLength={MAX_OBSERVATION_NOTES_LENGTH}
                            rows={4}
                            className="farm-field"
                        />
                    </div>
                    <div className="space-y-2">
                        <p className="text-sm font-medium">
                            Fotografije po želji
                        </p>
                        <TaskPhotoButtons
                            disabled={editingLocked}
                            onCamera={() => cameraRef.current?.click()}
                            onGallery={() => galleryRef.current?.click()}
                        />
                        <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            ref={cameraRef}
                            aria-label="Kamera"
                            hidden
                            onChange={addPhotos}
                            disabled={editingLocked}
                        />
                        <input
                            type="file"
                            accept="image/*"
                            multiple
                            ref={galleryRef}
                            aria-label="Fotografije iz galerije"
                            hidden
                            onChange={addPhotos}
                            disabled={editingLocked}
                        />
                        <p className="text-xs text-muted-foreground">
                            Do 20 fotografija · 25 MB po fotografiji
                        </p>
                        {photos.map((photo, index) => (
                            <div
                                key={photo.id}
                                className="flex items-center gap-2"
                            >
                                <Image
                                    src={photo.preview}
                                    alt={`Odabrana fotografija ${index + 1}`}
                                    unoptimized
                                    width={64}
                                    height={64}
                                    className="size-16 rounded-xl object-cover"
                                />
                                <span className="min-w-0 flex-1 break-all text-sm">
                                    {photo.file.name}
                                </span>
                                <Button
                                    type="button"
                                    variant="plain"
                                    size="lg"
                                    className="rounded-xl px-2 text-sm"
                                    disabled={editingLocked}
                                    aria-label={`Ukloni fotografiju ${index + 1}`}
                                    onClick={() => {
                                        URL.revokeObjectURL(photo.preview);
                                        setPhotos((current) =>
                                            current.filter(
                                                (item) => item.id !== photo.id,
                                            ),
                                        );
                                    }}
                                >
                                    Ukloni
                                </Button>
                            </div>
                        ))}
                    </div>
                    {error && (
                        <Alert color="danger" role="alert">
                            {error}
                        </Alert>
                    )}
                    <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t bg-background pt-2 pb-1">
                        <Button
                            type="button"
                            variant="outlined"
                            size="lg"
                            className="grow rounded-xl bg-card px-3 text-sm sm:grow-0"
                            onClick={() => setOpen(false)}
                            disabled={pending}
                        >
                            Odustani
                        </Button>
                        <Button
                            type="submit"
                            size="lg"
                            className="grow rounded-xl px-3 text-sm"
                            startDecorator={
                                <Send className="size-4" aria-hidden />
                            }
                            loading={pending}
                            aria-busy={pending}
                            disabled={
                                pending ||
                                (!submissionUncertain &&
                                    (targetUnavailable || disabled)) ||
                                (!notes.trim() && photos.length === 0)
                            }
                        >
                            Pošalji na odobrenje
                        </Button>
                    </div>
                </form>
            </Modal>
            {dirty && !open && (
                <p
                    role="status"
                    className="text-xs text-amber-900 dark:text-amber-200"
                >
                    Opažanje nije poslano
                </p>
            )}
            {success && (
                <p
                    role="status"
                    className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900 dark:bg-blue-950 dark:text-blue-100"
                >
                    {success}
                </p>
            )}
        </div>
    );
}
