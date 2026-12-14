import { useId } from 'react';
import { Reset } from '../icons';
import styles from './SurveyOpinionScale.module.css';

export function SurveyOpinionScale({
    max,
    maxLabel,
    min,
    minLabel,
    onChange,
    step = 1,
    value,
    required,
    errorId,
}: {
    max: number;
    min: number;
    maxLabel?: string | null;
    minLabel?: string | null;
    onChange: (value: number | undefined) => void;
    step?: number;
    value?: number;
    required: boolean;
    errorId?: string;
}) {
    const name = useId();
    const increment = Number.isInteger(step) && step > 0 ? step : 1;
    const values = Array.from(
        { length: Math.min(11, Math.floor((max - min) / increment) + 1) },
        (_, i) => min + i * increment,
    );
    const faces = min === 0 && max === 10;
    const low = minLabel || (faces ? 'Vrlo loše' : '');
    const high = maxLabel || (faces ? 'Izvrsno' : '');
    const columns: React.CSSProperties & {
        '--scores': number;
        '--compact': number;
    } = { '--scores': values.length, '--compact': Math.min(6, values.length) };
    return (
        <div className={styles.scale}>
            <div className={styles.options} style={columns}>
                {values.map((item) => {
                    const middle = item === 5;
                    const cheerful = item >= 8;
                    const hint =
                        item === min
                            ? low
                            : item === max
                              ? high
                              : middle && faces && !minLabel && !maxLabel
                                ? 'Osrednje'
                                : '';
                    return (
                        <label key={item} className={styles.choice}>
                            <input
                                type="radio"
                                name={name}
                                value={item}
                                aria-label={
                                    hint ? `${item} – ${hint}` : String(item)
                                }
                                aria-describedby={errorId}
                                aria-invalid={Boolean(errorId)}
                                required={required}
                                checked={value === item}
                                onChange={() => onChange(item)}
                            />
                            <span>
                                {faces && (
                                    <svg
                                        aria-hidden="true"
                                        viewBox="0 0 32 32"
                                        width="30"
                                        height="30"
                                        fill="none"
                                        stroke="#432e21"
                                        strokeWidth="2.1"
                                        strokeLinecap="round"
                                    >
                                        <circle
                                            cx="16"
                                            cy="16"
                                            r="15"
                                            stroke="none"
                                            fill={`hsl(${item <= 5 ? 10 + item * 7 : 45 + (item - 5) * 10} 87% ${74 - Math.abs(5 - item)}%)`}
                                        />
                                        {item === 10 ? (
                                            <path d="M8.5 13q2.5-4 5 0M18.5 13q2.5-4 5 0" />
                                        ) : (
                                            <g fill="#432e21" stroke="none">
                                                <ellipse
                                                    cx="11"
                                                    cy="12.5"
                                                    rx="1.6"
                                                    ry="2"
                                                />
                                                <ellipse
                                                    cx="21"
                                                    cy="12.5"
                                                    rx="1.6"
                                                    ry="2"
                                                />
                                            </g>
                                        )}
                                        {item < 2 && (
                                            <path
                                                d="m8 8 4 -1.5m8 0 4 1.5"
                                                strokeWidth="1.6"
                                            />
                                        )}
                                        <path
                                            d={`M${middle ? 11 : 10} ${21 - (item - 5) * 0.45} Q16 ${21 + (item - 5) * 1.5} ${middle ? 21 : 22} ${21 - (item - 5) * 0.45}${cheerful ? ' Z' : ''}`}
                                            fill={cheerful ? '#432e21' : 'none'}
                                        />
                                    </svg>
                                )}
                                {item}
                            </span>
                        </label>
                    );
                })}
                {!required && values.length === 11 && (
                    <button
                        type="button"
                        className={styles.compactReset}
                        aria-label="Poništi ocjenu"
                        disabled={value === undefined}
                        onClick={() => onChange(undefined)}
                    >
                        <Reset aria-hidden="true" className="size-4" />
                    </button>
                )}
            </div>
            <div className="mt-1 flex items-start justify-between gap-2 text-xs text-muted-foreground">
                <span className="min-w-0 break-words">
                    {faces ? '0 · ' : ''}
                    {low || min}
                </span>
                {!required && (
                    <button
                        type="button"
                        className={`shrink-0 py-1 text-xs underline underline-offset-2 disabled:invisible ${values.length === 11 ? styles.reset : ''}`}
                        disabled={value === undefined}
                        onClick={() => onChange(undefined)}
                    >
                        Poništi ocjenu
                    </button>
                )}
                <span className="min-w-0 break-words text-right">
                    {high || max}
                    {faces ? ' · 10' : ''}
                </span>
            </div>
        </div>
    );
}
