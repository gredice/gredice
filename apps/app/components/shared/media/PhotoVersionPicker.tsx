'use client';

import { Button } from '@gredice/ui/Button';
import { Row } from '@gredice/ui/Row';
import { useState } from 'react';
import { ImageUploadPreview } from './ImageUploadPreview';
import type { PhotoEdit, PhotoEditOptions } from './photoEdits';

export function PhotoVersionPicker({
    options,
    onApply,
    onCancel,
}: {
    options: PhotoEditOptions;
    onApply: (edits: Map<string, PhotoEdit>) => void;
    onCancel: () => void;
}) {
    const [selected, setSelected] = useState(
        () =>
            new Map(
                Array.from(options, ([id, versions]) => [
                    id,
                    versions[versions.length - 1],
                ]),
            ),
    );

    return (
        <div className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col gap-4 p-5">
            <h2 className="text-xl font-semibold">
                Odaberite verziju za svaku fotografiju
            </h2>
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto">
                {Array.from(
                    options,
                    ([id, versions], group) =>
                        versions.length > 1 && (
                            <fieldset key={id} className="min-w-0">
                                <legend className="mb-2 break-all text-sm font-medium">
                                    {versions[0].file.name}
                                </legend>
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                                    {versions.map((version, index) => (
                                        <label
                                            key={version.versionId}
                                            className="cursor-pointer overflow-hidden rounded-lg border has-checked:border-primary"
                                        >
                                            <ImageUploadPreview
                                                file={version.file}
                                            />
                                            <span className="flex items-center gap-2 p-2 text-sm">
                                                <input
                                                    type="radio"
                                                    name={`photo-${group}`}
                                                    checked={
                                                        selected.get(id) ===
                                                        version
                                                    }
                                                    onChange={() =>
                                                        setSelected((current) =>
                                                            new Map(
                                                                current,
                                                            ).set(id, version),
                                                        )
                                                    }
                                                />
                                                {index === 0
                                                    ? 'S pozadinom'
                                                    : 'Bez pozadine'}
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                        ),
                )}
            </div>
            <Row spacing={2} className="justify-end">
                <Button type="button" variant="plain" onClick={onCancel}>
                    Odustani
                </Button>
                <Button type="button" onClick={() => onApply(selected)}>
                    Primijeni odabir
                </Button>
            </Row>
        </div>
    );
}
