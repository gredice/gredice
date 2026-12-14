'use client';

import { Button } from '@gredice/ui/Button';
import { Modal } from '@gredice/ui/Modal';
import { mountRetusha } from '@retusha/embed';
import { useEffect, useEffectEvent, useState } from 'react';
import { PhotoVersionPicker } from './PhotoVersionPicker';
import {
    editorImage,
    type PendingPhoto,
    type PhotoEdit,
    type PhotoEditOptions,
    photoEditOptions,
} from './photoEdits';

export function PendingPhotoEditor({
    photo,
    pending,
    title,
    maxFileBytes,
    onApply,
    onCancel,
}: {
    photo: PendingPhoto;
    pending: PendingPhoto[];
    title: string;
    maxFileBytes?: number;
    onApply: (edits: Map<string, PhotoEdit>) => void;
    onCancel: () => void;
}) {
    // The parent rebuilds its pending array on every render. Mount one frame
    // per editing session so those renders never discard in-progress edits.
    const [batch, setBatch] = useState(pending);
    const [container, setContainer] = useState<HTMLDivElement | null>(null);
    const [failed, setFailed] = useState(false);
    const [options, setOptions] = useState<PhotoEditOptions>();
    const apply = useEffectEvent(onApply);
    const cancel = useEffectEvent(onCancel);

    useEffect(() => {
        if (!container || failed || options) return;
        let active = true;
        const dispose = mountRetusha(container, {
            locale: 'hr',
            activeId: photo.id,
            images: batch.map(editorImage),
            async onApply(results) {
                // Commit only after every output meets the upload limit.
                const versions = await photoEditOptions(
                    batch,
                    results,
                    maxFileBytes,
                );
                if (!active) return;
                if (
                    Array.from(versions.values()).some(
                        (items) => items.length > 1,
                    )
                ) {
                    setOptions(versions);
                } else if (versions.size) {
                    apply(
                        new Map(
                            Array.from(versions, ([id, items]) => [
                                id,
                                items[0],
                            ]),
                        ),
                    );
                } else {
                    cancel();
                }
            },
            onCancel: () => cancel(),
            onError: () => setFailed(true),
        });
        return () => {
            active = false;
            dispose();
        };
    }, [container, batch, photo.id, failed, options, maxFileBytes]);

    return (
        <Modal
            open
            disableMobile
            disablePointerDismissal
            hideClose
            title={title}
            className="h-dvh max-h-dvh w-screen max-w-none grid-rows-[minmax(0,1fr)] gap-0 overflow-hidden border-0 p-0 sm:rounded-none"
            onOpenChange={(open) => {
                if (!open) onCancel();
            }}
        >
            {failed ? (
                <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
                    <p role="alert">
                        Uređivač nije moguće otvoriti. Provjerite vezu i format
                        fotografija.
                    </p>
                    <Button type="button" onClick={() => setFailed(false)}>
                        Pokušaj ponovno
                    </Button>
                    {batch.length > 1 && (
                        <Button
                            type="button"
                            variant="outlined"
                            onClick={() => {
                                setBatch([photo]);
                                setFailed(false);
                            }}
                        >
                            Uredi samo odabranu sliku
                        </Button>
                    )}
                    <Button type="button" variant="plain" onClick={onCancel}>
                        Odustani
                    </Button>
                </div>
            ) : options ? (
                <PhotoVersionPicker
                    options={options}
                    onApply={onApply}
                    onCancel={onCancel}
                />
            ) : (
                <div
                    ref={setContainer}
                    className="min-h-0 min-w-0 bg-neutral-950"
                />
            )}
        </Modal>
    );
}
