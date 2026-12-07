import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_AUDIO_CONFIG } from '../utils/audioConfig';
import { createGameAudio } from './audioMixer';

test('keeps audio store snapshots stable between updates', () => {
    const audio = createGameAudio({ ...DEFAULT_AUDIO_CONFIG });

    try {
        const initialSnapshot = audio.getState();

        assert.equal(
            audio.getState(),
            initialSnapshot,
            'getState must return the cached snapshot until the store emits',
        );

        let notifications = 0;
        const unsubscribe = audio.subscribe(() => {
            notifications += 1;
        });

        audio.setMasterMuted(true);

        const updatedSnapshot = audio.getState();

        assert.equal(notifications, 1);
        assert.notEqual(updatedSnapshot, initialSnapshot);
        assert.equal(updatedSnapshot.master.isMuted, true);
        assert.equal(audio.getState(), updatedSnapshot);

        unsubscribe();
    } finally {
        audio.dispose();
    }
});

test('creates an audio context only once the scene can play audio', async (t) => {
    let contexts = 0;
    class TestAudioContext extends EventTarget {
        state = 'running';
        destination = new EventTarget();

        constructor() {
            super();
            contexts += 1;
        }

        createGain() {
            return { connect() {}, gain: { value: 0 } };
        }

        async close() {}
    }

    for (const [name, value] of Object.entries({
        AudioContext: TestAudioContext,
        window: new EventTarget(),
    })) {
        const original = Object.getOwnPropertyDescriptor(globalThis, name);
        Object.defineProperty(globalThis, name, { configurable: true, value });
        t.after(() => {
            if (original) {
                Object.defineProperty(globalThis, name, original);
            } else {
                Reflect.deleteProperty(globalThis, name);
            }
        });
    }

    const disabled = createGameAudio(DEFAULT_AUDIO_CONFIG);
    disabled.setEnabled(false);
    const muted = createGameAudio({
        ...DEFAULT_AUDIO_CONFIG,
        masterIsMuted: true,
    });

    try {
        await disabled.resume({ userActivation: true });
        await disabled.playOneShot('effects', '/sound.mp3');
        await muted.resume({ userActivation: true });
        await muted.playOneShot('effects', '/sound.mp3');
        assert.equal(contexts, 0);

        disabled.setEnabled(true);
        await disabled.resume({ userActivation: true });
        muted.setMasterMuted(false);
        await muted.resume();
        assert.equal(contexts, 2);
    } finally {
        disabled.dispose();
        muted.dispose();
    }
});
