import { Spinner } from '@gredice/ui/Spinner';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import type { ChangeEventHandler, ReactNode } from 'react';
import { blockOptionsArtSrc } from '../blockOptions/blockOptionsArtwork';
import { GameMedallionButton } from '../shared-ui/game-pieces/GamePieces';
import styles from './WoodenSign.module.css';

const textClassName = cx(
    'relative z-10 block h-28 w-full rounded-md border border-[#98683e]/70 bg-[#e2bf8e]/90 sm:h-32',
    styles.text,
);

const nailClassName =
    'pointer-events-none absolute z-20 size-2 rounded-full bg-[#5d402d] shadow-inner';

function ActionArtwork({ art }: { art: 'cancel' | 'confirm' }) {
    return (
        <Image
            alt=""
            draggable={false}
            height={44}
            loading="eager"
            src={blockOptionsArtSrc[art]}
            unoptimized
            width={44}
        />
    );
}

/**
 * The wooden sign with its two actions beside the post: cancel, and save,
 * which submits the form around the sign. `saveState` is `unavailable`
 * until there is an inscription to save.
 */
function WoodenSign({
    children,
    onCancel,
    saveState,
}: {
    children: ReactNode;
    onCancel: () => void;
    saveState: 'ready' | 'saving' | 'unavailable';
}) {
    const saving = saveState === 'saving';

    return (
        <div className={styles.sign}>
            <div
                className={cx(
                    styles.board,
                    'rounded-[0.9rem] border-[0.55rem] border-[#8b572f] bg-[#d2a56f] p-2 shadow-[inset_0_0_0_2px_rgba(255,255,255,0.15),0_6px_12px_rgba(42,27,15,0.22)]',
                    "before:pointer-events-none before:absolute before:inset-0 before:rounded-[0.3rem] before:bg-[repeating-linear-gradient(7deg,transparent_0,transparent_18px,rgba(102,61,30,0.08)_19px,transparent_21px)] before:content-['']",
                )}
            >
                <span className={cx(nailClassName, 'left-1.5 top-1.5')} />
                <span className={cx(nailClassName, 'right-1.5 top-1.5')} />
                {children}
                <span className={cx(nailClassName, 'bottom-1.5 left-1.5')} />
                <span className={cx(nailClassName, 'bottom-1.5 right-1.5')} />
            </div>
            <GameMedallionButton
                className={styles.cancel}
                disabled={saving}
                icon={<ActionArtwork art="cancel" />}
                label="Odustani"
                onClick={onCancel}
                size="lg"
            />
            <div aria-hidden className={styles.post} />
            {/* Not `disabled` while saving, so focus stays in the dialog. */}
            <GameMedallionButton
                aria-busy={saving || undefined}
                aria-disabled={saving || undefined}
                className={styles.save}
                disabled={saveState === 'unavailable'}
                icon={
                    saving ? (
                        <Spinner
                            className="size-6 motion-reduce:animate-none"
                            loadingLabel="Spremanje"
                        />
                    ) : (
                        <ActionArtwork art="confirm" />
                    )
                }
                label="Spremi natpis"
                size="lg"
                tone="grass"
                type="submit"
            />
            <span className="sr-only" role="status">
                {saving ? 'Spremanje natpisa…' : null}
            </span>
        </div>
    );
}

export function WoodenSignPreview({
    onCancel,
    onChange,
    saving,
    value,
}: {
    onCancel: () => void;
    onChange: ChangeEventHandler<HTMLTextAreaElement>;
    saving: boolean;
    value: string;
}) {
    return (
        <WoodenSign onCancel={onCancel} saveState={saving ? 'saving' : 'ready'}>
            <label htmlFor="wooden-sign-message" className="sr-only">
                Tekst na drvenom natpisu
            </label>
            <textarea
                id="wooden-sign-message"
                name="woodenSignMessage"
                autoComplete="off"
                className={cx(
                    textClassName,
                    'resize-none overflow-hidden px-1.5 py-3 text-center font-bold text-2xl leading-10 text-[#3f2a1d] caret-[#3f2a1d] outline-hidden placeholder:text-[#7f6045]/55 focus:border-[#6d4527] focus:ring-2 focus:ring-[#6d4527]/35 sm:px-3 sm:py-5 sm:text-3xl sm:leading-10',
                )}
                onChange={onChange}
                placeholder="MOJ VRT"
                readOnly={saving}
                rows={2}
                spellCheck={false}
                value={value}
            />
        </WoodenSign>
    );
}

/** The sign with an empty board, while the garden is loading. */
export function WoodenSignPlaceholder({ onCancel }: { onCancel: () => void }) {
    return (
        <WoodenSign onCancel={onCancel} saveState="unavailable">
            <div
                className={cx(
                    textClassName,
                    'animate-pulse motion-reduce:animate-none',
                )}
            />
            <span className="sr-only" role="status">
                Učitavanje natpisa…
            </span>
        </WoodenSign>
    );
}
