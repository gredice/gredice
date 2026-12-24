import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { DEFAULT_AUDIO_CONFIG } from '../utils/audioConfig';
import { createGameAudio } from './audioMixer';

class Parameter {
    value = 1;
    target = 1;
    start = 0;
    constant = 0;
    sample(time: number): number {
        return this.constant
            ? this.target +
                  (this.value - this.target) *
                      Math.exp(-(time - this.start) / this.constant)
            : this.value;
    }
    cancelAndHoldAtTime(time: number) {
        this.value = this.sample(time);
        this.constant = 0;
    }
    setValueAtTime(value: number, time: number) {
        this.value = value;
        this.target = value;
        this.start = time;
        this.constant = 0;
    }
    setTargetAtTime(value: number, time: number, constant: number) {
        this.target = value;
        this.start = time;
        this.constant = constant;
    }
}
class Gain {
    gain = new Parameter();
    connected: unknown;
    connect(value: unknown) {
        this.connected = value;
    }
    disconnect() {}
}
class Source extends EventTarget {
    starts = 0;
    stops = 0;
    connect() {}
    disconnect() {}
    start() {
        this.starts++;
    }
    stop() {
        this.stops++;
        this.dispatchEvent(new Event('ended'));
    }
}

function harness(t: TestContext, missing = false) {
    const gains: Gain[] = [];
    const sources: Source[] = [];
    const documentValue = Object.assign(new EventTarget(), { hidden: false });
    const context = { currentTime: 0, waitsForTap: false };
    const waiting: (() => void)[] = [];
    class Context extends EventTarget {
        state = context.waitsForTap ? 'suspended' : 'running';
        get currentTime() {
            return context.currentTime;
        }
        destination = {};
        createGain() {
            const gain = new Gain();
            gains.push(gain);
            return gain;
        }
        createBufferSource() {
            const source = new Source();
            sources.push(source);
            return source;
        }
        async decodeAudioData() {
            return { duration: 6 };
        }
        async resume() {
            // Browsers keep a request from before a tap waiting. Only another
            // one during a tap starts the sound, and that answers both.
            if (context.waitsForTap)
                return new Promise<void>((resolve) => waiting.push(resolve));
            this.state = 'running';
            for (const resolve of waiting.splice(0)) resolve();
        }
        async suspend() {
            this.state = 'suspended';
        }
        async close() {
            this.state = 'closed';
        }
    }
    const globals = {
        window: new EventTarget(),
        document: documentValue,
        AudioContext: Context,
    };
    const descriptors = Object.keys(globals).map(
        (key): [string, PropertyDescriptor | undefined] => [
            key,
            Object.getOwnPropertyDescriptor(globalThis, key),
        ],
    );
    for (const [key, value] of Object.entries(globals))
        Object.defineProperty(globalThis, key, { value, configurable: true });
    const fetch = t.mock.method(
        globalThis,
        'fetch',
        async () =>
            new Response(new Uint8Array(4), { status: missing ? 404 : 200 }),
    );
    const audio = createGameAudio({ ...DEFAULT_AUDIO_CONFIG });
    audio.registerLoop({
        id: 'rustle',
        channel: 'ambient',
        src: '/rustle.wav',
        loop: true,
        volume: 0,
        silentFailure: true,
    });
    t.after(() => {
        audio.dispose();
        for (const [key, descriptor] of descriptors) {
            if (descriptor) Object.defineProperty(globalThis, key, descriptor);
            else Reflect.deleteProperty(globalThis, key);
        }
    });
    return { audio, context, gains, sources, fetch, document: documentValue };
}

test('transient one-shots cancel during loading and stop active sources on abort/unmount', async (t) => {
    const { audio, sources, fetch } = harness(t);
    const { promise, resolve } = Promise.withResolvers<Response>();
    fetch.mock.mockImplementation(async () => promise);
    const controller = new AbortController();
    const play = audio.playOneShot('ambient', '/step.wav', {
        signal: controller.signal,
        queueWhenLocked: false,
    });
    controller.abort();
    resolve(new Response(new Uint8Array(4)));
    await play;
    assert.equal(sources.length, 0);
    const next = new AbortController();
    await audio.playOneShot('ambient', '/step.wav', { signal: next.signal });
    assert.equal(sources.length, 1);
    next.abort();
    assert.equal(sources[0].stops, 1);
});
test('late decodes never replay a transient step, while later steps use the cached buffer', async (t) => {
    const { audio, sources, fetch } = harness(t);
    let time = 0;
    t.mock.method(performance, 'now', () => time);
    const { promise, resolve } = Promise.withResolvers<Response>();
    fetch.mock.mockImplementation(async () => promise);
    const play = audio.playOneShot('ambient', '/step.wav', { maxDelayMs: 100 });
    time = 101;
    resolve(new Response(new Uint8Array(4)));
    await play;
    assert.equal(sources.length, 0);
    await audio.playOneShot('ambient', '/step.wav', { maxDelayMs: 100 });
    assert.equal(sources.length, 1);
    assert.equal(fetch.mock.callCount(), 1);
});
test('one-shots end on backgrounding and dispose; missing optional foley is attempted once', async (t) => {
    const { audio, sources, document, fetch } = harness(t);
    await audio.playOneShot('ambient', '/step.wav');
    document.hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    await setImmediate();
    assert.equal(sources[0].stops, 1);
    document.hidden = false;
    await audio.resume();
    await audio.playOneShot('ambient', '/step.wav');
    audio.dispose();
    assert.equal(sources[1].stops, 1);
    fetch.mock.mockImplementation(
        async () => new Response(null, { status: 404 }),
    );
    const warn = t.mock.method(console, 'warn', () => {});
    const calls = fetch.mock.callCount();
    for (let i = 0; i < 3; i++)
        await audio.playOneShot('ambient', '/missing.wav', {
            silentFailure: true,
        });
    assert.equal(fetch.mock.callCount() - calls, 1);
    assert.equal(warn.mock.callCount(), 0);
});

test('the first tap starts a loop that was requested before it', async (t) => {
    const { audio, context, sources } = harness(t);
    context.waitsForTap = true;
    audio.setLoopTargetVolume('rustle', 0.1);
    await setImmediate();
    assert.equal(sources.length, 0);
    context.waitsForTap = false;
    window.dispatchEvent(new Event('pointerdown'));
    await setImmediate();
    assert.equal(sources.length, 1);
    assert.equal(audio.getState().isSuspended, false);
});

test('gain changes converge continuously while keeping one cached loop source', async (t) => {
    const { audio, context, gains, sources, fetch } = harness(t);
    audio.setLoopTargetVolume('rustle', 0.12, 0.3);
    await setImmediate();
    assert.equal(sources.length, 1);
    assert.equal(sources[0].starts, 1);
    assert.equal(fetch.mock.callCount(), 1);
    const parameter = gains[4].gain;
    assert.equal(parameter.value, 0);
    assert(Math.abs(parameter.sample(1.5) - 0.12) < 0.001);
    context.currentTime = 0.1;
    const before = parameter.sample(0.1);
    audio.setLoopTargetVolume('rustle', 0.06, 0.3);
    assert.equal(parameter.value, before);
    for (const target of [0.1, 0.02, 0.14, 0.07])
        audio.setLoopTargetVolume('rustle', target);
    await setImmediate();
    assert.equal(sources.length, 1);
    assert.equal(sources[0].stops, 0);
    assert.equal(fetch.mock.callCount(), 1);
    assert.equal(gains[4].connected, gains[1]); // ambient channel
});
test('fade-to-zero stops inaudible loops and rapid reactivation cancels the pending stop', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { audio, sources, fetch } = harness(t);
    audio.setLoopTargetVolume('rustle', 0.1);
    await setImmediate();
    audio.setLoopTargetVolume('rustle', 0);
    t.mock.timers.tick(500);
    audio.setLoopTargetVolume('rustle', 0.08);
    t.mock.timers.tick(2000);
    assert.equal(sources.length, 1);
    assert.equal(sources[0].stops, 0);
    audio.setLoopTargetVolume('rustle', 0);
    t.mock.timers.tick(1500);
    assert.equal(sources[0].stops, 1);
    audio.setLoopTargetVolume('rustle', 0.1);
    await setImmediate();
    assert.equal(sources.length, 2);
    assert.equal(fetch.mock.callCount(), 1);
});
test('master/ambient mute and background lifecycle use existing mixer controls', async (t) => {
    const { audio, gains, sources, document } = harness(t);
    audio.setLoopTargetVolume('rustle', 0.1);
    await setImmediate();
    audio.setMasterMuted(true);
    assert.equal(gains[0].gain.value, 0);
    audio.setChannelMuted('ambient', true);
    assert.equal(gains[1].gain.value, 0);
    audio.setMasterMuted(false);
    audio.setChannelMuted('ambient', false);
    await setImmediate();
    assert.equal(sources.length, 1);
    document.hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    await setImmediate();
    assert.equal(sources[0].stops, 1);
    document.hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    await setImmediate();
    assert.equal(sources.length, 2);
    audio.unregisterLoop('rustle');
    assert.equal(sources[1].stops, 1);
});
test('a mixer connected again after dispose follows its tab', async (t) => {
    const { audio, sources, document } = harness(t);
    audio.dispose();
    document.hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(audio.getState().isBackgrounded, false);
    audio.connect();
    assert.equal(audio.getState().isBackgrounded, true);
    document.hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(audio.getState().isBackgrounded, false);

    audio.registerLoop({
        id: 'rustle',
        channel: 'ambient',
        src: '/rustle.wav',
        loop: true,
        volume: 0,
    });
    audio.setLoopTargetVolume('rustle', 0.1);
    await setImmediate();
    assert.equal(sources.length, 1);
    document.hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(sources[0].stops, 1);
});
test('missing rustle asset stays silent without repeated weather-driven fetches', async (t) => {
    const { audio, sources, fetch } = harness(t, true);
    const warn = t.mock.method(console, 'warn', () => {});
    for (const target of [0.1, 0.08, 0.12]) {
        audio.setLoopTargetVolume('rustle', target);
        await setImmediate();
    }
    assert.equal(sources.length, 0);
    assert.equal(fetch.mock.callCount(), 1);
    assert.equal(warn.mock.callCount(), 0);
});
test('unregister while loading cannot leave an orphaned audible source', async (t) => {
    const { audio, sources } = harness(t);
    audio.setLoopTargetVolume('rustle', 0.1);
    audio.unregisterLoop('rustle');
    await setImmediate();
    assert.equal(sources.length, 0);
});
test('weather changes during a slow load use only the latest target', async (t) => {
    const { audio, sources, gains, fetch } = harness(t);
    const { promise, resolve } = Promise.withResolvers<Response>();
    fetch.mock.mockImplementation(() => promise);
    for (const target of [0.2, 0, 0.1, 0.05]) {
        audio.setLoopTargetVolume('rustle', target, 0.2);
    }
    resolve(new Response(new Uint8Array(4)));
    await setImmediate();
    assert.equal(sources.length, 1);
    assert.equal(fetch.mock.callCount(), 1);
    assert.equal(gains[4].gain.target, 0.05);
    assert.equal(gains[4].gain.value, 0);
});
test('identical weather refreshes do not postpone fade-out disposal', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { audio, sources } = harness(t);
    audio.setLoopTargetVolume('rustle', 0.2, 0.2);
    await setImmediate();
    audio.setLoopTargetVolume('rustle', 0, 0.2);
    for (let tick = 0; tick < 10; tick++) {
        t.mock.timers.tick(100);
        audio.setLoopTargetVolume('rustle', 0, 0.2);
    }
    assert.equal(sources[0].stops, 1);
});
for (const outcome of ['fails', 'succeeds']) {
    test(`replacing a loop while its previous load ${outcome} starts the replacement`, async (t) => {
        const { audio, sources, fetch } = harness(t);
        const { promise: previous, resolve } =
            Promise.withResolvers<Response>();
        fetch.mock.mockImplementation(async (input) =>
            String(input) === '/rustle.wav'
                ? previous
                : new Response(new Uint8Array(4)),
        );
        audio.setLoopTargetVolume('rustle', 0.1);
        audio.registerLoop({
            id: 'rustle',
            channel: 'ambient',
            src: '/rustle-v2.wav',
            loop: true,
            volume: 0.1,
            silentFailure: true,
        });
        resolve(
            new Response(new Uint8Array(4), {
                status: outcome === 'fails' ? 404 : 200,
            }),
        );
        for (let tick = 0; tick < 5; tick++) await setImmediate();
        assert.deepEqual(
            fetch.mock.calls.map(({ arguments: [input] }) => String(input)),
            ['/rustle.wav', '/rustle-v2.wav'],
        );
        assert.equal(sources.length, 1);
        assert.equal(sources[0].starts, 1);
    });
}
