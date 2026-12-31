import {
    type FireworkDebugRequest,
    fireworkDebugPlays,
    getFireworkDebugSeconds,
    isFireworkDebugPlay,
} from '@gredice/game/firework-debug';
import { createFireworkPoints } from './profileFireworks';

const controlClassName =
    'min-h-9 rounded-md border border-stone-300 bg-white px-2 text-stone-800';

/** Fires any box or effect, from any second, in the mock garden. */
export function FireworksDebugPanel({
    onChange,
    request,
}: {
    onChange: (request: FireworkDebugRequest) => void;
    request: FireworkDebugRequest;
}) {
    const seconds = getFireworkDebugSeconds(request.play);
    const change = (next: Partial<FireworkDebugRequest>) =>
        onChange({ ...request, ...next, run: request.run + 1 });
    return (
        <fieldset
            aria-label="Vatromet"
            className="absolute inset-x-2 bottom-2 z-40 mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-2 rounded-xl bg-white/95 p-2 text-sm text-stone-700 shadow-lg"
        >
            <select
                aria-label="Kutija ili efekt"
                className={controlClassName}
                value={request.play}
                onChange={({ target: { value } }) => {
                    if (isFireworkDebugPlay(value)) {
                        change({ at: 0, hold: false, play: value });
                    }
                }}
            >
                {fireworkDebugPlays.map((play) => (
                    <option key={play} value={play}>
                        {play}
                    </option>
                ))}
            </select>
            <label className="flex items-center gap-2">
                <input
                    type="range"
                    aria-label="Sekunda"
                    min={0}
                    max={seconds}
                    step={0.05}
                    value={request.at ?? 0}
                    onChange={({ target }) =>
                        change({ at: Number(target.value), hold: true })
                    }
                />
                <output className="w-12 tabular-nums">
                    {(request.at ?? 0).toFixed(2)}
                </output>
            </label>
            <select
                aria-label="Koliko odjednom"
                className={controlClassName}
                value={request.positions.length}
                onChange={({ target }) =>
                    change({
                        positions: createFireworkPoints(
                            Number(target.value),
                            request.positions[0],
                        ),
                    })
                }
            >
                {[1, 2, 3, 4, 5, 6].map((count) => (
                    <option key={count} value={count}>
                        {count}
                    </option>
                ))}
            </select>
            <button
                type="button"
                className={controlClassName}
                onClick={() => change({ hold: false })}
            >
                Pokreni
            </button>
        </fieldset>
    );
}
