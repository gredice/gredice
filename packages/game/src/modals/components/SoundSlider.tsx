import { cx } from '@gredice/ui/utils';
import { GameMedallionButton } from '../../shared-ui/game-pieces/GamePieces';
import { GameSliderField } from '../../shared-ui/game-pieces/GameSliderField';
import styles from './SoundSlider.module.css';

interface SoundSliderProps {
    label: string;
    value: number;
    /** Whether the channel is silent, by its own mute or the master's. */
    muted: boolean;
    /** Whether this channel's own mute is on; the button's pressed state. */
    pressed: boolean;
    onChange: (newValue: number) => void;
    onMuteToggle: () => void;
}

/**
 * One sound channel: a mute medallion, then the channel's volume slider
 * under its name with the volume read out on the right. The medallion is a
 * toggle with a fixed name; its pressed state is the channel's own mute, so
 * a channel silenced only by the master mute is not reported as pressed.
 */
export function SoundSlider({
    value,
    muted,
    pressed,
    onChange,
    onMuteToggle,
    label,
}: SoundSliderProps) {
    const effectiveVolume = muted ? 0 : value;
    return (
        // A mute or unmute, by this channel or the master, eases the fill
        // and thumb to their new place; drags and keys move them at once.
        <div
            className={cx(
                'flex w-full min-w-0 items-center gap-3',
                styles.muteEasing,
            )}
        >
            <GameMedallionButton
                aria-pressed={pressed}
                icon={
                    <svg
                        aria-hidden
                        viewBox="0 0 24 24"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        className="size-6"
                    >
                        <path
                            d="M11 5L6 9H2V15H6L11 19V5Z"
                            fill="currentColor"
                            opacity={muted ? 0.55 : 1}
                        />
                        <path
                            d="M15.54 8.46C16.4774 9.39764 17.0039 10.6692 17.0039 11.995C17.0039 13.3208 16.4774 14.5924 15.54 15.53"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className={`transition-opacity duration-300 motion-reduce:transition-none ${
                                effectiveVolume >= 33
                                    ? 'opacity-100'
                                    : 'opacity-0'
                            }`}
                        />
                        <path
                            d="M19.07 4.93C20.9447 6.80528 21.9979 9.34836 21.9979 12C21.9979 14.6516 20.9447 17.1947 19.07 19.07"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            // The outer wave follows the inner one.
                            className={`transition-opacity delay-(--motion-stagger) duration-300 motion-reduce:transition-none ${
                                effectiveVolume >= 67
                                    ? 'opacity-100'
                                    : 'opacity-0'
                            }`}
                        />
                        <line
                            x1="3"
                            y1="3"
                            x2="21"
                            y2="21"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            className={`transition-opacity duration-300 motion-reduce:transition-none ${
                                muted ? 'opacity-100' : 'opacity-0'
                            }`}
                        />
                    </svg>
                }
                label={`Utišaj zvuk: ${label}`}
                onClick={onMuteToggle}
                tone={muted ? 'cream' : 'grass'}
            />
            <GameSliderField
                className="flex-1"
                label={label}
                max={100}
                onValueChange={(newVolume) =>
                    onChange(newVolume[0] ?? effectiveVolume)
                }
                step={1}
                value={[effectiveVolume]}
                valueLabel={effectiveVolume}
            />
        </div>
    );
}
