'use client';

import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { Clear, Link, Paperclip } from '@gredice/ui/icons';
import { Progress } from '@gredice/ui/Progress';
import { upload } from '@vercel/blob/client';
import { type ChangeEvent, useId, useRef, useState } from 'react';

type UploadItemStatus = 'pending' | 'uploading' | 'uploaded' | 'failed';

type UploadItem = {
    id: string;
    file: File;
    progress: number;
    status: UploadItemStatus;
    uploadedUrl?: string;
    errorMessage?: string;
    attempts: number;
};

type SocialMediaUploadFieldProps = {
    name?: string;
    provider: string;
    providerAccountKey: string;
    isUploading: boolean;
    onUploadingChange: (uploading: boolean) => void;
};

const MAX_UPLOAD_ATTEMPTS = 3;
const MAX_SOCIAL_MEDIA_SIZE_BYTES = 100 * 1024 * 1024;
const MULTIPART_UPLOAD_THRESHOLD_BYTES = 8 * 1024 * 1024;
const SUPPORTED_MEDIA_EXTENSION_PATTERN =
    /\.(avif|gif|jpe?g|m4v|mov|mp4|png|webm|webp)$/i;

function createUploadItem(file: File): UploadItem {
    return {
        id: crypto.randomUUID(),
        file,
        progress: 0,
        status: 'pending',
        attempts: 0,
    };
}

function isSupportedMediaFile(file: File) {
    return (
        file.type.startsWith('image/') ||
        file.type.startsWith('video/') ||
        SUPPORTED_MEDIA_EXTENSION_PATTERN.test(file.name)
    );
}

function toPathSegment(value: string) {
    const normalized = value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80);

    return normalized || 'default';
}

function getFileExtension(fileName: string) {
    const match = fileName.toLowerCase().match(/\.[a-z0-9]{1,8}$/);
    return match?.[0] ?? '';
}

function getFileBaseName(fileName: string) {
    const extension = getFileExtension(fileName);
    const baseName = extension
        ? fileName.slice(0, Math.max(0, fileName.length - extension.length))
        : fileName;

    return toPathSegment(baseName).slice(0, 48) || 'media';
}

function getUploadPathname(
    uploadItem: UploadItem,
    provider: string,
    providerAccountKey: string,
    attempt: number,
) {
    const extension = getFileExtension(uploadItem.file.name);
    const fileName = `${Date.now()}-${uploadItem.id}-${attempt}-${getFileBaseName(uploadItem.file.name)}${extension}`;

    return `social/${toPathSegment(provider)}/${toPathSegment(providerAccountKey)}/${fileName}`;
}

function clampUploadProgress(progress: number) {
    return Math.max(0, Math.min(100, Math.round(progress)));
}

function parseMediaUrlLines(value: string) {
    return value
        .split(/\r?\n/)
        .map((entry) => entry.trim())
        .filter(Boolean);
}

function appendMediaUrl(value: string, url: string) {
    const urls = parseMediaUrlLines(value);
    if (!urls.includes(url)) urls.push(url);
    return urls.join('\n');
}

function removeMediaUrl(value: string, url: string) {
    return parseMediaUrlLines(value)
        .filter((entry) => entry !== url)
        .join('\n');
}

function formatFileSize(sizeBytes: number) {
    const megabytes = sizeBytes / 1024 / 1024;
    return `${megabytes.toFixed(megabytes >= 10 ? 0 : 1)} MB`;
}

function getUploadItemStatusLabel(uploadItem: UploadItem) {
    switch (uploadItem.status) {
        case 'uploaded':
            return 'Učitano';
        case 'uploading':
            return uploadItem.attempts > 1
                ? `Učitavanje, pokušaj ${uploadItem.attempts}/${MAX_UPLOAD_ATTEMPTS}`
                : 'Učitavanje';
        case 'failed':
            return uploadItem.errorMessage
                ? `Neuspjelo: ${uploadItem.errorMessage}`
                : 'Neuspjelo';
        default:
            return 'Čeka učitavanje';
    }
}

function getUploadItemStatusClassName(uploadItem: UploadItem) {
    switch (uploadItem.status) {
        case 'uploaded':
            return 'text-green-700 dark:text-green-400';
        case 'failed':
            return 'text-red-700 dark:text-red-400';
        default:
            return 'text-muted-foreground';
    }
}

export function SocialMediaUploadField({
    name = 'mediaUrls',
    provider,
    providerAccountKey,
    isUploading,
    onUploadingChange,
}: SocialMediaUploadFieldProps) {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const textareaId = useId();
    const [mediaUrlsText, setMediaUrlsText] = useState('');
    const [uploadItems, setUploadItems] = useState<UploadItem[]>([]);
    const [showLinks, setShowLinks] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const mediaUrlCount = parseMediaUrlLines(mediaUrlsText).length;

    function updateUploadItem(
        uploadItemId: string,
        updater: (uploadItem: UploadItem) => UploadItem,
    ) {
        setUploadItems((currentUploadItems) =>
            currentUploadItems.map((uploadItem) =>
                uploadItem.id === uploadItemId
                    ? updater(uploadItem)
                    : uploadItem,
            ),
        );
    }

    async function uploadMediaItem(uploadItem: UploadItem) {
        const uploadProvider = provider;
        const uploadProviderAccountKey = providerAccountKey || 'default';
        let lastErrorMessage = 'Spremanje medija nije uspjelo.';

        for (let attempt = 1; attempt <= MAX_UPLOAD_ATTEMPTS; attempt++) {
            updateUploadItem(uploadItem.id, (currentUploadItem) => ({
                ...currentUploadItem,
                progress: 0,
                status: 'uploading',
                errorMessage: undefined,
                attempts: attempt,
            }));

            try {
                const uploadedMedia = await upload(
                    getUploadPathname(
                        uploadItem,
                        uploadProvider,
                        uploadProviderAccountKey,
                        attempt,
                    ),
                    uploadItem.file,
                    {
                        access: 'public',
                        contentType: uploadItem.file.type || undefined,
                        handleUploadUrl: '/api/social-publishing/media/upload',
                        clientPayload: JSON.stringify({
                            provider: uploadProvider,
                            providerAccountKey: uploadProviderAccountKey,
                        }),
                        multipart:
                            uploadItem.file.size >
                            MULTIPART_UPLOAD_THRESHOLD_BYTES,
                        onUploadProgress: ({ percentage }) => {
                            updateUploadItem(
                                uploadItem.id,
                                (currentUploadItem) => ({
                                    ...currentUploadItem,
                                    progress: clampUploadProgress(percentage),
                                    status: 'uploading',
                                    attempts: attempt,
                                }),
                            );
                        },
                    },
                );

                updateUploadItem(uploadItem.id, (currentUploadItem) => ({
                    ...currentUploadItem,
                    progress: 100,
                    status: 'uploaded',
                    uploadedUrl: uploadedMedia.url,
                    errorMessage: undefined,
                    attempts: attempt,
                }));
                setMediaUrlsText((currentValue) =>
                    appendMediaUrl(currentValue, uploadedMedia.url),
                );

                return uploadedMedia.url;
            } catch (error) {
                console.error(
                    'Error uploading social media:',
                    uploadItem.file.name,
                    error,
                );
                lastErrorMessage =
                    error instanceof Error && error.message
                        ? error.message
                        : 'Spremanje medija nije uspjelo.';
            }
        }

        updateUploadItem(uploadItem.id, (currentUploadItem) => ({
            ...currentUploadItem,
            progress: 0,
            status: 'failed',
            uploadedUrl: undefined,
            errorMessage: lastErrorMessage,
            attempts: MAX_UPLOAD_ATTEMPTS,
        }));

        return null;
    }

    async function uploadMediaItems(nextUploadItems: UploadItem[]) {
        if (nextUploadItems.length === 0) return;

        onUploadingChange(true);
        try {
            for (const uploadItem of nextUploadItems) {
                await uploadMediaItem(uploadItem);
            }
        } finally {
            onUploadingChange(false);
        }
    }

    function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
        const files = Array.from(event.target.files ?? []);
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (files.length === 0) return;

        const rejectedFiles = files.filter(
            (file) =>
                !isSupportedMediaFile(file) ||
                file.size > MAX_SOCIAL_MEDIA_SIZE_BYTES,
        );
        const acceptedFiles = files.filter(
            (file) =>
                isSupportedMediaFile(file) &&
                file.size <= MAX_SOCIAL_MEDIA_SIZE_BYTES,
        );
        if (rejectedFiles.length > 0) {
            setErrorMessage(
                `Neki mediji nisu dodani. Podržane su slike i video do ${formatFileSize(MAX_SOCIAL_MEDIA_SIZE_BYTES)}.`,
            );
        } else {
            setErrorMessage(null);
        }

        const nextUploadItems = acceptedFiles.map(createUploadItem);
        setUploadItems((currentUploadItems) => [
            ...currentUploadItems,
            ...nextUploadItems,
        ]);
        void uploadMediaItems(nextUploadItems);
    }

    function removeUploadItem(uploadItemId: string) {
        const uploadItem = uploadItems.find(
            (currentUploadItem) => currentUploadItem.id === uploadItemId,
        );
        setUploadItems((currentUploadItems) =>
            currentUploadItems.filter(
                (currentUploadItem) => currentUploadItem.id !== uploadItemId,
            ),
        );
        if (uploadItem?.uploadedUrl) {
            setMediaUrlsText((currentValue) =>
                removeMediaUrl(currentValue, uploadItem.uploadedUrl ?? ''),
            );
        }
    }

    function retryUploadItem(uploadItem: UploadItem) {
        setErrorMessage(null);
        updateUploadItem(uploadItem.id, (currentUploadItem) => ({
            ...currentUploadItem,
            progress: 0,
            status: 'pending',
            errorMessage: undefined,
            uploadedUrl: undefined,
            attempts: 0,
        }));
        void uploadMediaItems([uploadItem]);
    }

    return (
        <div className="space-y-2 border-t p-2 text-sm">
            <div className="flex flex-wrap items-center gap-1">
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    hidden
                    disabled={isUploading}
                    onChange={handleFileChange}
                />
                <Button
                    type="button"
                    size="sm"
                    variant="plain"
                    className="px-2"
                    startDecorator={
                        <Paperclip className="size-4" aria-hidden />
                    }
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                >
                    {isUploading ? 'Učitavanje…' : 'Dodaj medije'}
                </Button>
                <Button
                    type="button"
                    size="sm"
                    variant={showLinks ? 'soft' : 'plain'}
                    className="px-2"
                    startDecorator={<Link className="size-4" aria-hidden />}
                    aria-expanded={showLinks}
                    aria-controls={textareaId}
                    onClick={() => setShowLinks((open) => !open)}
                >
                    Poveznice
                    {mediaUrlCount > 0 && (
                        <span className="rounded-full bg-muted px-1.5 tabular-nums">
                            {mediaUrlCount}
                        </span>
                    )}
                </Button>
            </div>
            <div hidden={!showLinks} className="space-y-1 px-1">
                <label htmlFor={textareaId} className="text-xs font-medium">
                    Poveznice na medije
                </label>
                <textarea
                    id={textareaId}
                    name={name}
                    rows={2}
                    placeholder="Jedna poveznica po retku"
                    className="block w-full resize-y rounded-md border bg-field p-2 text-sm focus-visible:ring-2 focus-visible:ring-ring"
                    value={mediaUrlsText}
                    onChange={(event) => {
                        const text = event.target.value;
                        const links = parseMediaUrlLines(text);
                        setMediaUrlsText(text);
                        setUploadItems((items) =>
                            items.filter(
                                (item) =>
                                    !item.uploadedUrl ||
                                    links.includes(item.uploadedUrl),
                            ),
                        );
                        setErrorMessage(null);
                    }}
                />
            </div>
            {uploadItems.length > 0 && (
                <ul className="divide-y px-1">
                    {uploadItems.map((item) => (
                        <li
                            key={item.id}
                            className="flex items-center gap-2 py-1"
                        >
                            <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-medium">
                                    {item.file.name}
                                </div>
                                <div
                                    className={`text-xs wrap-anywhere ${getUploadItemStatusClassName(item)}`}
                                >
                                    {getUploadItemStatusLabel(item)}
                                </div>
                                {item.status === 'uploading' && (
                                    <Progress
                                        aria-label={`Učitavanje ${item.file.name}`}
                                        value={item.progress}
                                        className="mt-1 h-1"
                                    />
                                )}
                            </div>
                            {item.status === 'failed' && (
                                <Button
                                    type="button"
                                    size="xs"
                                    variant="outlined"
                                    onClick={() => retryUploadItem(item)}
                                    disabled={isUploading}
                                >
                                    Pokušaj ponovno
                                </Button>
                            )}
                            <IconButton
                                title={`Ukloni medij ${item.file.name}`}
                                type="button"
                                variant="plain"
                                size="sm"
                                onClick={() => removeUploadItem(item.id)}
                                disabled={
                                    item.status === 'uploading' ||
                                    item.status === 'pending'
                                }
                            >
                                <Clear className="size-4" aria-hidden />
                            </IconButton>
                        </li>
                    ))}
                </ul>
            )}
            {errorMessage && (
                <p
                    role="alert"
                    className="px-1 text-xs text-red-700 dark:text-red-400"
                >
                    {errorMessage}
                </p>
            )}
        </div>
    );
}
