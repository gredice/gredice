// One page owns one forward-only replay. Each submitted pose consumes at most
// one tick, so warmup, motion and captured poses have the same simulation work.
export function createProfileActivityClock(mode: 'stepped' | 'live') {
    const frame = { now: 0, delta: 0 };
    let step = 0;
    let target = 0;
    return {
        mode,
        frame,
        readDelta: () => frame.delta,
        request(value?: number) {
            if (value === undefined) target++;
            else if (Number.isSafeInteger(value) && value >= target)
                target = value;
        },
        advance() {
            frame.delta = mode === 'live' || step < target ? 1 / 60 : 0;
            if (frame.delta) step++;
            frame.now = step / 60;
            return step;
        },
        pending: () => step < target,
    };
}
