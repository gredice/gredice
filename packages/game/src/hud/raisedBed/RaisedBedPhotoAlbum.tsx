import { ImageViewer } from '@gredice/ui/ImageViewer';
import { PaperNote } from '@gredice/ui/PaperNote';
import { type ReactNode, useState } from 'react';
import styles from './RaisedBedPhotosModal.module.css';

/** One completed task with photos, as the album shows it. */
export type RaisedBedPhotoAlbumEntry = {
    key: string;
    /** The task's name; left out for plain photo tasks. */
    name?: string;
    /** "11. svibnja 2026." */
    dateLabel: string;
    /** "11. svi" for the tag of a thumbnail. */
    shortDateLabel: string;
    imageUrls: string[];
    /** Start of the alternative text of the entry's photos. */
    imageAlt: string;
    notes?: string;
    noteKey: string | number;
    /** Actions on the entry's photos, such as asking Suncokret. */
    action?: ReactNode;
};

/**
 * The photos of a plant or raised bed as an album: the selected photo in a
 * large polaroid with its date, note and actions, and every photo as a
 * small polaroid to pick from. The large polaroid opens the full-screen
 * viewer. `aside` holds what follows the thumbnails: tags and buttons.
 */
export function RaisedBedPhotoAlbum({
    aside,
    entries,
}: {
    aside?: ReactNode;
    entries: RaisedBedPhotoAlbumEntry[];
}) {
    const [selectedKey, setSelectedKey] = useState<string | null>(null);
    const [zoomed, setZoomed] = useState(false);
    // The photo on the mat, and the one it replaced. The replaced photo
    // fades out as the new one fades in, so the mat never shows bare.
    const [loadedImageUrl, setLoadedImageUrl] = useState<string | null>(null);
    const [replacedImageUrl, setReplacedImageUrl] = useState<string | null>(
        null,
    );
    const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
    const photos = entries.flatMap((entry) =>
        entry.imageUrls.map((imageUrl, imageIndex) => ({
            key: `${entry.key}-${imageIndex}`,
            entry,
            imageIndex,
            imageUrl,
        })),
    );
    const selected =
        photos.find((photo) => photo.key === selectedKey) ?? photos[0];

    if (!selected) {
        return null;
    }

    const { entry } = selected;
    const selectedAlt = `${entry.imageAlt} ${selected.imageIndex + 1}`;
    const selectedLoaded = loadedImageUrl === selected.imageUrl;
    const behindImageUrl = selectedLoaded ? replacedImageUrl : loadedImageUrl;

    function showSelected(failed: boolean) {
        if (selectedLoaded) return;
        // A photo that failed to load is not kept as the one behind.
        setReplacedImageUrl(
            loadedImageUrl === failedImageUrl ? null : loadedImageUrl,
        );
        setLoadedImageUrl(selected.imageUrl);
        if (failed) setFailedImageUrl(selected.imageUrl);
    }

    return (
        <div className={styles.album}>
            <section
                aria-label="Odabrana fotografija"
                className={styles.viewer}
                data-raised-bed-photo-viewer
            >
                <button
                    type="button"
                    className={styles.polaroid}
                    aria-label={`Otvori sliku u punoj veličini: ${selectedAlt}`}
                    title="Otvori u punoj veličini"
                    onClick={() => setZoomed(true)}
                >
                    <span className={styles.polaroidPhoto}>
                        {behindImageUrl &&
                        behindImageUrl !== selected.imageUrl &&
                        behindImageUrl !== failedImageUrl ? (
                            // The last photo: it waits until the chosen one
                            // loads, then fades out under it.
                            // biome-ignore lint/performance/noImgElement: Operation photos come from runtime data and can use external blob hosts.
                            <img
                                alt=""
                                aria-hidden
                                className={`${styles.polaroidImage} ${styles.polaroidImageBehind}`}
                                data-leaving={selectedLoaded ? 'true' : 'false'}
                                key={behindImageUrl}
                                src={behindImageUrl}
                            />
                        ) : null}
                        {/** biome-ignore lint/performance/noImgElement: Operation photos come from runtime data and can use external blob hosts. */}
                        <img
                            key={selected.imageUrl}
                            src={selected.imageUrl}
                            alt={selectedAlt}
                            className={styles.polaroidImage}
                            data-loaded={selectedLoaded ? 'true' : 'false'}
                            onError={() => showSelected(true)}
                            onLoad={() => showSelected(false)}
                        />
                    </span>
                    <span className={styles.polaroidCaption}>
                        <span className={styles.polaroidDate}>
                            {entry.dateLabel}
                        </span>
                        {entry.imageUrls.length > 1 && (
                            <span className={styles.polaroidCounter}>
                                {`${selected.imageIndex + 1} / ${entry.imageUrls.length}`}
                            </span>
                        )}
                    </span>
                </button>
                <div className={styles.details}>
                    {entry.name && (
                        <h3 className={styles.entryName}>{entry.name}</h3>
                    )}
                    {entry.notes && (
                        <PaperNote
                            noteKey={entry.noteKey}
                            className={styles.note}
                        >
                            {entry.notes}
                        </PaperNote>
                    )}
                    {entry.action}
                </div>
                <ImageViewer
                    src={selected.imageUrl}
                    alt={selectedAlt}
                    open={zoomed}
                    onOpenChange={setZoomed}
                    showPreview={false}
                />
            </section>
            <div className={styles.rail}>
                <ul
                    className={styles.thumbs}
                    aria-label="Sve fotografije"
                    // More photos than the phone strip, or the three rows
                    // of the desktop rail, show at once.
                    data-strip-overflow={photos.length > 3 ? 'true' : undefined}
                    data-grid-overflow={photos.length > 6 ? 'true' : undefined}
                >
                    {entries.map((item) => (
                        <li
                            key={item.key}
                            className={styles.thumbGroup}
                            data-raised-bed-photo-entry
                        >
                            {item.imageUrls.map((imageUrl, imageIndex) => {
                                const key = `${item.key}-${imageIndex}`;
                                const isSelected = key === selected.key;
                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        className={styles.thumb}
                                        aria-pressed={isSelected}
                                        aria-label={
                                            item.imageUrls.length > 1
                                                ? `Fotografija ${imageIndex + 1} od ${item.imageUrls.length}, ${item.dateLabel}`
                                                : `Fotografija, ${item.dateLabel}`
                                        }
                                        onClick={() => setSelectedKey(key)}
                                    >
                                        <span className={styles.thumbPhoto}>
                                            {/** biome-ignore lint/performance/noImgElement: Operation photos come from runtime data and can use external blob hosts. */}
                                            <img
                                                src={imageUrl}
                                                alt=""
                                                className={styles.thumbImage}
                                                loading="lazy"
                                            />
                                        </span>
                                        <span className={styles.thumbDate}>
                                            {item.shortDateLabel}
                                        </span>
                                    </button>
                                );
                            })}
                        </li>
                    ))}
                </ul>
                {aside}
            </div>
        </div>
    );
}
