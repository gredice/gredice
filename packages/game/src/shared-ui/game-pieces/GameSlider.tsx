import { Slider, type SliderProps } from '@gredice/ui/Slider';
import { cx } from '@gredice/ui/utils';
import { type GameTone, gameToneClassName } from './GamePieces';
import styles from './GameSettings.module.css';

/**
 * A game slider: the `@gredice/ui` slider as a well that fills with its
 * tone up to a candy thumb. It keeps the slider role and keyboard support,
 * and a 44 px hit target around the track and thumb. Name it with
 * `aria-label` or `aria-labelledby`.
 */
export function GameSlider({
    className,
    tone = 'grass',
    ...rest
}: Omit<
    SliderProps,
    'label' | 'rangeClassName' | 'thumbClassName' | 'trackClassName'
> & {
    /** The colour of the filled track and the thumb. */
    tone?: GameTone;
}) {
    return (
        <Slider
            className={cx(gameToneClassName, styles.slider, className)}
            data-game-slider=""
            data-tone={tone}
            rangeClassName={styles.sliderRange}
            thumbClassName={styles.sliderThumb}
            trackClassName={styles.sliderTrack}
            {...rest}
        />
    );
}
