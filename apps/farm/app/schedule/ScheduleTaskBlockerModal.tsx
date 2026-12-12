'use client';

import { Alert } from '@gredice/ui/Alert';
import { Button } from '@gredice/ui/Button';
import { Warning } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { upload } from '@vercel/blob/client';
import { useId, useRef, useState } from 'react';
import {
    blockFarmScheduleTask,
    refreshFarmScheduleAfterSubmission,
    validateFarmScheduleBlockerUploadTarget,
} from './actions';
import { type FarmTaskSummary, useCloseFarmTask } from './FarmTaskDetail';
import { FarmTaskResultActions } from './FarmTaskResultActions';
import { FarmTaskSummaryCard } from './FarmTaskSummaryCard';
import { ScheduleDialogFooter } from './ScheduleDialogFooter';
import {
    getScheduleTaskBlockerTargetKey,
    getScheduleTaskBlockerTargetLabel,
    type ScheduleTaskBlockerReasonCode,
    type ScheduleTaskBlockerTarget,
    scheduleTaskBlockerReasonRequiresNote,
    scheduleTaskBlockerReasons,
} from './scheduleTaskBlocker';
import {
    getScheduleTaskBlockerImageFileError,
    getScheduleTaskBlockerImagePathPrefix,
    MAX_SCHEDULE_TASK_BLOCKER_IMAGE_COUNT,
} from './scheduleTaskBlockerProof';
import type { ScheduleTaskSubmissionFailure } from './scheduleTaskSubmissionResult';
import { TaskPhotoButtons } from './TaskPhotoButtons';
import { useSubmissionOffline } from './useSubmissionOffline';

type BlockerPhotoStatus = 'pending' | 'uploading' | 'uploaded' | 'failed';

type BlockerPhoto = {
    attempts: number;
    errorMessage?: string;
    file: File;
    id: string;
    progress: number;
    status: BlockerPhotoStatus;
    uploadedUrl?: string;
};

type BlockerPhotoUploadResult =
    | { failure: ScheduleTaskSubmissionFailure; url: null }
    | { failure: null; url: string | null };

const MAX_UPLOAD_ATTEMPTS = 3;
const MULTIPART_UPLOAD_THRESHOLD_BYTES = 5 * 1024 * 1024;
const MAX_BLOCKER_NOTE_LENGTH = 2000;
const MISSING_BLOCKER_NOTE_MESSAGE =
    'Za odabrani razlog napiši kratko objašnjenje.';

function createBlockerPhoto(file: File): BlockerPhoto {
    return {
        attempts: 0,
        file,
        id: crypto.randomUUID(),
        progress: 0,
        status: 'pending',
    };
}

function clampProgress(progress: number) {
    return Math.max(0, Math.min(100, Math.round(progress)));
}

function photoStatusLabel(photo: BlockerPhoto) {
    switch (photo.status) {
        case 'uploaded':
            return 'Učitano';
        case 'uploading':
            return `Učitavanje ${clampProgress(photo.progress)}%`;
        case 'failed':
            return photo.errorMessage
                ? `Neuspjelo: ${photo.errorMessage}`
                : 'Učitavanje nije uspjelo';
        default:
            return 'Spremno za učitavanje';
    }
}

interface ScheduleTaskBlockerModalProps {
    defaultOpen?: boolean;
    label: string;
    summary?: FarmTaskSummary;
    target: ScheduleTaskBlockerTarget;
}

export function ScheduleTaskBlockerModal({
    defaultOpen = false,
    label,
    summary,
    target,
}: ScheduleTaskBlockerModalProps) {
    const [open, setOpen] = useState(defaultOpen);
    const [reasonCode, setReasonCode] =
        useState<ScheduleTaskBlockerReasonCode>();
    const noteRef = useRef<HTMLTextAreaElement>(null);
    const [note, setNote] = useState('');
    const [photos, setPhotos] = useState<BlockerPhoto[]>([]);
    const [selectionMessage, setSelectionMessage] = useState<string>();
    const [errorMessage, setErrorMessage] = useState<string>();
    const [requiresRefresh, setRequiresRefresh] = useState(false);
    const [successMessage, setSuccessMessage] = useState<string>();
    const closeTask = useCloseFarmTask();
    const offline = useSubmissionOffline(open);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const submissionInFlightRef = useRef(false);
    const selectedCommandIdRef = useRef(crypto.randomUUID());
    const galleryInputRef = useRef<HTMLInputElement>(null);
    const cameraInputRef = useRef<HTMLInputElement>(null);
    const errorRef = useRef<HTMLDivElement>(null);
    const noteHelpId = useId();

    const targetLabel = getScheduleTaskBlockerTargetLabel(target);
    const noteRequired = reasonCode
        ? scheduleTaskBlockerReasonRequiresNote(reasonCode)
        : false;
    const trimmedNote = note.trim();
    const noteMissing = noteRequired && trimmedNote.length === 0;
    const imageLimitReached =
        photos.length >= MAX_SCHEDULE_TASK_BLOCKER_IMAGE_COUNT;

    const focusError = () => {
        requestAnimationFrame(() => errorRef.current?.focus());
    };

    const clearError = () => {
        if (requiresRefresh) {
            return;
        }
        setErrorMessage(undefined);
    };

    const updatePhoto = (
        photoId: string,
        updater: (photo: BlockerPhoto) => BlockerPhoto,
    ) => {
        setPhotos((currentPhotos) =>
            currentPhotos.map((photo) =>
                photo.id === photoId ? updater(photo) : photo,
            ),
        );
    };

    const markUploadTargetFailure = (
        photoId: string,
        failure: ScheduleTaskSubmissionFailure,
    ) => {
        updatePhoto(photoId, (currentPhoto) => ({
            ...currentPhoto,
            errorMessage: failure.message,
            progress: 0,
            status: 'failed',
            uploadedUrl: undefined,
        }));
    };

    const markStoredPhotosForRetry = (imageUrls: string[] | undefined) => {
        if (!imageUrls || imageUrls.length === 0) {
            return;
        }
        const retryUrls = new Set(imageUrls);
        setPhotos((currentPhotos) =>
            currentPhotos.map((photo) =>
                photo.uploadedUrl && retryUrls.has(photo.uploadedUrl)
                    ? {
                          ...photo,
                          attempts: 0,
                          errorMessage:
                              'Fotografiju treba ponovno učitati. Pokušaj ponovno.',
                          progress: 0,
                          status: 'failed',
                          uploadedUrl: undefined,
                      }
                    : photo,
            ),
        );
    };

    const handleFilesSelected = (
        event: React.ChangeEvent<HTMLInputElement>,
    ) => {
        const selectedFiles = Array.from(event.target.files ?? []);
        const acceptedFiles = selectedFiles.filter(
            (file) => getScheduleTaskBlockerImageFileError(file) === null,
        );
        const rejectedFileErrors = selectedFiles
            .map(getScheduleTaskBlockerImageFileError)
            .filter((message) => message !== null);
        const availableSlots = Math.max(
            0,
            MAX_SCHEDULE_TASK_BLOCKER_IMAGE_COUNT - photos.length,
        );
        const selectionMessages = [
            rejectedFileErrors[0]
                ? `${rejectedFileErrors[0]} Odaberi drugu fotografiju.`
                : null,
            acceptedFiles.length > availableSlots
                ? `Možeš dodati najviše ${MAX_SCHEDULE_TASK_BLOCKER_IMAGE_COUNT} fotografija. Višak nije dodan.`
                : null,
        ].filter((message): message is string => Boolean(message));
        setSelectionMessage(selectionMessages.join(' ') || undefined);
        setPhotos((currentPhotos) => {
            const currentAvailableSlots = Math.max(
                0,
                MAX_SCHEDULE_TASK_BLOCKER_IMAGE_COUNT - currentPhotos.length,
            );
            return [
                ...currentPhotos,
                ...acceptedFiles
                    .slice(0, currentAvailableSlots)
                    .map(createBlockerPhoto),
            ];
        });
        clearError();
        if (galleryInputRef.current) galleryInputRef.current.value = '';
        if (cameraInputRef.current) cameraInputRef.current.value = '';
    };

    const removePhoto = (photoId: string) => {
        setPhotos((currentPhotos) =>
            currentPhotos.filter((photo) => photo.id !== photoId),
        );
        setSelectionMessage(undefined);
        clearError();
    };

    const uploadPhoto = async (
        photo: BlockerPhoto,
    ): Promise<BlockerPhotoUploadResult> => {
        const extension = photo.file.name.includes('.')
            ? photo.file.name.slice(photo.file.name.lastIndexOf('.'))
            : '';
        let lastErrorMessage = 'Spremanje fotografije nije uspjelo.';

        const initialTargetValidation =
            await validateFarmScheduleBlockerUploadTarget(target);
        if (!initialTargetValidation.success) {
            markUploadTargetFailure(photo.id, initialTargetValidation);
            return { failure: initialTargetValidation, url: null };
        }

        for (let attempt = 1; attempt <= MAX_UPLOAD_ATTEMPTS; attempt++) {
            updatePhoto(photo.id, (currentPhoto) => ({
                ...currentPhoto,
                attempts: attempt,
                errorMessage: undefined,
                progress: 0,
                status: 'uploading',
            }));

            try {
                const pathname = `${getScheduleTaskBlockerImagePathPrefix(target)}${photo.id}-${attempt}${extension}`;
                const uploadedPhoto = await upload(pathname, photo.file, {
                    access: 'public',
                    clientPayload: JSON.stringify(target),
                    contentType: photo.file.type || undefined,
                    handleUploadUrl: '/api/schedule/blocker-images/upload',
                    multipart:
                        photo.file.size > MULTIPART_UPLOAD_THRESHOLD_BYTES,
                    onUploadProgress: ({ percentage }) => {
                        updatePhoto(photo.id, (current) =>
                            current.status === 'uploading' &&
                            current.attempts === attempt
                                ? {
                                      ...current,
                                      progress: clampProgress(percentage),
                                  }
                                : current,
                        );
                    },
                });

                updatePhoto(photo.id, (currentPhoto) => ({
                    ...currentPhoto,
                    attempts: attempt,
                    errorMessage: undefined,
                    progress: 100,
                    status: 'uploaded',
                    uploadedUrl: uploadedPhoto.url,
                }));
                return { failure: null, url: uploadedPhoto.url };
            } catch (error) {
                console.error(
                    'Error uploading schedule blocker photo:',
                    photo.file.name,
                    error,
                );
                lastErrorMessage =
                    'Spremanje fotografije nije uspjelo. Pokušaj ponovno.';
                const currentTargetValidation =
                    await validateFarmScheduleBlockerUploadTarget(target);
                if (!currentTargetValidation.success) {
                    markUploadTargetFailure(photo.id, currentTargetValidation);
                    return { failure: currentTargetValidation, url: null };
                }
            }
        }

        updatePhoto(photo.id, (currentPhoto) => ({
            ...currentPhoto,
            attempts: MAX_UPLOAD_ATTEMPTS,
            errorMessage: lastErrorMessage,
            progress: 0,
            status: 'failed',
            uploadedUrl: undefined,
        }));
        return { failure: null, url: null };
    };

    const handleSubmit = async () => {
        if (submissionInFlightRef.current) {
            return;
        }
        if (!reasonCode) {
            setErrorMessage('Odaberi razlog zbog kojeg zadatak nije dovršen.');
            focusError();
            return;
        }
        if (noteMissing) {
            setErrorMessage(MISSING_BLOCKER_NOTE_MESSAGE);
            focusError();
            return;
        }

        submissionInFlightRef.current = true;
        setIsSubmitting(true);
        setRequiresRefresh(false);
        clearError();

        try {
            const imageUrls: string[] = [];
            for (const photo of photos) {
                if (photo.status === 'uploaded' && photo.uploadedUrl) {
                    imageUrls.push(photo.uploadedUrl);
                    continue;
                }

                const uploadResult = await uploadPhoto(photo);
                if (uploadResult.failure) {
                    setErrorMessage(uploadResult.failure.message);
                    setRequiresRefresh(!uploadResult.failure.canRetry);
                    focusError();
                    return;
                }
                if (!uploadResult.url) {
                    setErrorMessage(
                        'Fotografija nije učitana. Pokušaj ponovno bez ponovnog odabira.',
                    );
                    focusError();
                    return;
                }
                imageUrls.push(uploadResult.url);
            }

            const result = await blockFarmScheduleTask(
                target,
                reasonCode,
                trimmedNote || undefined,
                imageUrls.length > 0 ? imageUrls : undefined,
                target.kind === 'selected'
                    ? selectedCommandIdRef.current
                    : undefined,
            );
            if (!result.success) {
                markStoredPhotosForRetry(result.retryImageUrls);
                setErrorMessage(result.message);
                setRequiresRefresh(!result.canRetry);
                focusError();
                return;
            }
            setSuccessMessage(
                `Prepreka za ${targetLabel} „${label}” prijavljena je administratorima. Status: Blokirano.`,
            );
        } catch (error) {
            console.error('Error blocking farm schedule task:', error);
            setErrorMessage(
                'Nije spremljeno. Provjeri vezu i pokušaj ponovno.',
            );
            setRequiresRefresh(false);
            focusError();
        } finally {
            submissionInFlightRef.current = false;
            setIsSubmitting(false);
        }
    };

    const resetDraft = () => {
        setReasonCode(undefined);
        setNote('');
        setPhotos([]);
        setSelectionMessage(undefined);
        setErrorMessage(undefined);
        setRequiresRefresh(false);
        setSuccessMessage(undefined);
        selectedCommandIdRef.current = crypto.randomUUID();
    };

    const finishSuccess = () => {
        closeTask?.();
        resetDraft();
        setOpen(false);
        void refreshFarmScheduleAfterSubmission().catch((error) => {
            console.error('Error refreshing blocked task:', error);
            window.location.reload();
        });
    };

    const refreshTasks = () => {
        resetDraft();
        setOpen(false);
        window.location.reload();
    };

    const handleOpenChange = (nextOpen: boolean) => {
        if (!nextOpen && submissionInFlightRef.current) {
            return;
        }
        if (!nextOpen && successMessage) {
            finishSuccess();
            return;
        }
        if (!nextOpen && !requiresRefresh) {
            setErrorMessage(undefined);
        }
        setOpen(nextOpen);
    };

    return (
        <Modal
            className="md:rounded-2xl"
            dismissible={!isSubmitting}
            open={open}
            onOpenChange={handleOpenChange}
            title="Prijavi prepreku"
            trigger={
                <Button
                    aria-label={`Prepreka – Ne mogu dovršiti ${targetLabel}: ${label}`}
                    className="h-auto min-h-11 whitespace-normal rounded-xl px-2 py-2 text-sm [overflow-wrap:anywhere]"
                    startDecorator={<Warning className="size-4" aria-hidden />}
                    fullWidth
                    size="lg"
                    type="button"
                    variant="outlined"
                >
                    Prepreka
                </Button>
            }
        >
            {successMessage ? (
                <Stack spacing={4}>
                    <h2 className="farm-dialog-title">Prepreka spremljena</h2>
                    {summary && (
                        <FarmTaskSummaryCard label={label} summary={summary} />
                    )}
                    <Alert color="info" role="status">
                        {successMessage}
                    </Alert>
                    <FarmTaskResultActions
                        taskId={summary?.taskId}
                        onFinish={finishSuccess}
                    />
                </Stack>
            ) : (
                <Stack spacing={4}>
                    <div>
                        <h2 className="farm-dialog-title">Prijavi prepreku</h2>
                        <div className="mt-4">
                            <FarmTaskSummaryCard
                                label={label}
                                summary={summary}
                            />
                        </div>
                    </div>

                    <fieldset disabled={isSubmitting} className="min-w-0">
                        <legend className="mb-2 text-sm font-semibold">
                            Zašto ne možeš dovršiti zadatak?
                        </legend>
                        {scheduleTaskBlockerReasons.map((reason) => (
                            <label
                                className="flex min-h-11 cursor-pointer items-center gap-3 border border-b-0 bg-card px-3 py-2 text-sm first-of-type:rounded-t-xl last:rounded-b-xl last:border-b has-[:checked]:bg-primary/5"
                                key={reason.code}
                            >
                                <input
                                    checked={reasonCode === reason.code}
                                    className="size-5 shrink-0 accent-primary"
                                    name={`blocker-reason-${getScheduleTaskBlockerTargetKey(target)}`}
                                    onChange={() => {
                                        setReasonCode(reason.code);
                                        if (
                                            scheduleTaskBlockerReasonRequiresNote(
                                                reason.code,
                                            )
                                        ) {
                                            requestAnimationFrame(() =>
                                                noteRef.current?.scrollIntoView(
                                                    {
                                                        block: 'center',
                                                        behavior: 'instant',
                                                    },
                                                ),
                                            );
                                        }
                                        clearError();
                                    }}
                                    type="radio"
                                    value={reason.code}
                                />
                                <span className="min-w-0 [overflow-wrap:anywhere]">
                                    {reason.label}
                                </span>
                            </label>
                        ))}
                    </fieldset>

                    <label className="space-y-1 text-sm font-semibold">
                        {noteRequired
                            ? 'Napomena obavezna'
                            : 'Napomena po želji'}
                        <textarea
                            ref={noteRef}
                            aria-describedby={
                                noteMissing ? noteHelpId : undefined
                            }
                            aria-invalid={noteMissing || undefined}
                            className="farm-field min-h-20 resize-y font-normal"
                            disabled={isSubmitting}
                            maxLength={MAX_BLOCKER_NOTE_LENGTH}
                            onChange={(event) => {
                                setNote(event.target.value);
                                clearError();
                            }}
                            placeholder="Dodaj kratko objašnjenje za administratora..."
                            required={noteRequired}
                            value={note}
                        />
                        {noteMissing ? (
                            <span
                                className="block text-xs font-normal text-red-700 dark:text-red-300"
                                id={noteHelpId}
                                role="status"
                            >
                                {MISSING_BLOCKER_NOTE_MESSAGE}
                            </span>
                        ) : null}
                        <span className="block text-xs font-normal text-muted-foreground">
                            {note.length}/{MAX_BLOCKER_NOTE_LENGTH}
                        </span>
                    </label>

                    <Stack spacing={2}>
                        <Typography level="body2" semiBold>
                            Fotografija po želji
                        </Typography>
                        <input
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={handleFilesSelected}
                            ref={cameraInputRef}
                            type="file"
                        />
                        <input
                            accept="image/*"
                            className="hidden"
                            multiple
                            onChange={handleFilesSelected}
                            ref={galleryInputRef}
                            type="file"
                        />
                        <TaskPhotoButtons
                            disabled={isSubmitting || imageLimitReached}
                            onCamera={() => cameraInputRef.current?.click()}
                            onGallery={() => galleryInputRef.current?.click()}
                        />
                        {selectionMessage ? (
                            <Alert color="warning" role="alert">
                                {selectionMessage}
                            </Alert>
                        ) : null}
                        {photos.map((photo, index) => {
                            const ordinal = index + 1;
                            const progress =
                                photo.status === 'uploaded'
                                    ? 100
                                    : clampProgress(photo.progress);
                            return (
                                <div
                                    className="farm-panel px-3 py-2"
                                    data-blocker-photo
                                    key={photo.id}
                                >
                                    <Typography level="body2" semiBold>
                                        Fotografija {ordinal}
                                    </Typography>
                                    <Typography
                                        className="truncate"
                                        level="body2"
                                        title={photo.file.name}
                                    >
                                        {photo.file.name}
                                    </Typography>
                                    <Typography
                                        aria-live={
                                            photo.status === 'failed'
                                                ? 'assertive'
                                                : 'polite'
                                        }
                                        className={
                                            photo.status === 'failed'
                                                ? 'text-red-700 dark:text-red-300'
                                                : 'text-muted-foreground'
                                        }
                                        level="body3"
                                    >
                                        {photoStatusLabel(photo)}
                                    </Typography>
                                    <div
                                        aria-label={`Učitavanje fotografije ${ordinal}`}
                                        aria-valuemax={100}
                                        aria-valuemin={0}
                                        aria-valuenow={progress}
                                        className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
                                        role="progressbar"
                                    >
                                        <div
                                            className="h-full bg-primary transition-[width]"
                                            style={{ width: `${progress}%` }}
                                        />
                                    </div>
                                    {!isSubmitting ? (
                                        <Button
                                            aria-label={`Ukloni fotografiju ${ordinal}: ${photo.file.name}`}
                                            className="mt-2 rounded-xl"
                                            onClick={() =>
                                                removePhoto(photo.id)
                                            }
                                            size="lg"
                                            type="button"
                                            variant="plain"
                                        >
                                            Ukloni
                                        </Button>
                                    ) : null}
                                </div>
                            );
                        })}
                    </Stack>

                    {errorMessage ? (
                        <div
                            data-schedule-submission-error
                            ref={errorRef}
                            tabIndex={-1}
                        >
                            <Alert color="danger" role="alert">
                                {errorMessage}
                            </Alert>
                        </div>
                    ) : null}

                    <ScheduleDialogFooter className="space-y-3">
                        {offline && (
                            <Alert color="warning" role="status">
                                Za prijavu prepreke potrebna je internetska
                                veza.
                            </Alert>
                        )}
                        <div className="grid grid-cols-[auto_1fr] gap-2 [&>button]:min-h-11 [&>button]:rounded-xl [&>button]:px-2 [&>button]:text-sm">
                            <Button
                                disabled={isSubmitting}
                                onClick={() => handleOpenChange(false)}
                                size="lg"
                                type="button"
                                variant="outlined"
                            >
                                Odustani
                            </Button>
                            <Button
                                aria-busy={isSubmitting}
                                disabled={
                                    offline ||
                                    isSubmitting ||
                                    !reasonCode ||
                                    noteMissing
                                }
                                loading={isSubmitting}
                                onClick={
                                    requiresRefresh
                                        ? refreshTasks
                                        : handleSubmit
                                }
                                size="lg"
                                type="button"
                                variant="solid"
                            >
                                {errorMessage
                                    ? requiresRefresh
                                        ? 'Osvježi zadatke'
                                        : 'Pokušaj ponovno'
                                    : 'Prijavi prepreku'}
                            </Button>
                        </div>
                    </ScheduleDialogFooter>
                </Stack>
            )}
        </Modal>
    );
}
