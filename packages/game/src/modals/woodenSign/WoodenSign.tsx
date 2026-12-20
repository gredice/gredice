import { Spinner } from '@gredice/ui/Spinner';
import { cx } from '@gredice/ui/utils';
import type { CSSProperties, ReactNode } from 'react';
import { woodenSignColors } from '../../data/woodenSignColors';
import {
    gameFadeInClassName,
    gameMotionIndex,
    gamePopClassName,
} from '../../shared-ui/game-motion';
import { GameMedallionButton } from '../../shared-ui/game-pieces/GamePieces';
import styles from './WoodenSign.module.css';
import { WoodenSignActionArtwork } from './WoodenSignActionArtwork';

const signStyle: CSSProperties & Record<`--sign-${string}`, string> = {
    '--sign-board': woodenSignColors.board,
    '--sign-face': woodenSignColors.face,
    '--sign-face-rim': woodenSignColors.faceRim,
    '--sign-focus': woodenSignColors.focus,
    '--sign-frame': woodenSignColors.frame,
    '--sign-grain': woodenSignColors.grain,
    '--sign-ink': woodenSignColors.ink,
    '--sign-nail': woodenSignColors.nail,
    '--sign-placeholder': woodenSignColors.placeholder,
    '--sign-post': woodenSignColors.post,
    '--sign-post-shine': woodenSignColors.postShine,
};

/**
 * The wooden sign with its two actions beside the post: cancel, and save,
 * which submits the form around the sign. `saveState` is `unavailable`
 * until there is an inscription to save.
 */
export function WoodenSign({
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
        <div className={styles.sign} style={signStyle}>
            <div className={styles.board}>
                <span className={cx(styles.nail, 'left-1.5 top-1.5')} />
                <span className={cx(styles.nail, 'right-1.5 top-1.5')} />
                {children}
                <span className={cx(styles.nail, 'bottom-1.5 left-1.5')} />
                <span className={cx(styles.nail, 'bottom-1.5 right-1.5')} />
            </div>
            {/* The two medallions pop in beside the sign, one after the
                other, as it opens. */}
            <GameMedallionButton
                className={cx(styles.cancel, gamePopClassName)}
                disabled={saving}
                icon={<WoodenSignActionArtwork art="cancel" />}
                label="Odustani"
                onClick={onCancel}
                size="lg"
                style={gameMotionIndex(2)}
            />
            <div aria-hidden className={styles.post} />
            {/* Not `disabled` while saving, so focus stays in the dialog. */}
            <GameMedallionButton
                aria-busy={saving || undefined}
                aria-disabled={saving || undefined}
                className={cx(styles.save, gamePopClassName)}
                disabled={saveState === 'unavailable'}
                icon={
                    // The checkmark shrinks and fades away as the spinner
                    // fades in where it stood.
                    <span
                        className={styles.saveIcon}
                        data-saving={saving || undefined}
                    >
                        <WoodenSignActionArtwork
                            art="confirm"
                            className={styles.saveArt}
                        />
                        {saving ? (
                            <span className={gameFadeInClassName}>
                                <Spinner
                                    className="size-6 motion-reduce:animate-none"
                                    loadingLabel="Spremanje"
                                />
                            </span>
                        ) : null}
                    </span>
                }
                label="Spremi natpis"
                size="lg"
                style={gameMotionIndex(3)}
                tone="grass"
                type="submit"
            />
            <span className="sr-only" role="status">
                {saving ? 'Spremanje natpisa…' : null}
            </span>
        </div>
    );
}
