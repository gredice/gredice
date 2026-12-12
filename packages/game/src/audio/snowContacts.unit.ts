import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Vector3 } from 'three';
import type {
    ActorGroundingShadowRegistryEntry,
    ActorGroundingShadowSpecies,
} from '../entities/animals/actorGroundingShadowRegistry';
import { createEntityBlockInstanceIndex } from '../entities/entityBlockInstanceIndex';
import { LocalSnowCoverField } from '../snow/localSnowCover';
import { DEFAULT_AUDIO_CONFIG } from '../utils/audioConfig';
import { createGameAudio } from './audioMixer';
import { createSnowContacts, snowContactPath } from './snowContacts';

function fixture() {
    const audio = createGameAudio({ ...DEFAULT_AUDIO_CONFIG });
    const state = {
        audio,
        appBaseUrl: '/game',
        snowCoverage: 0,
        weatherVisualizationDisabled: false,
    };
    const field = new LocalSnowCoverField();
    const sounds: string[] = [];
    const snapshot = audio.getState();
    audio.getState = () => ({ ...snapshot, isSuspended: false });
    audio.playOneShot = async (channel, src, options) => {
        assert.equal(options?.queueWhenLocked, false);
        assert.equal(options?.maxDelayMs, 100);
        assert.equal(options?.silentFailure, true);
        sounds.push(`${channel}:${src}`);
    };
    return {
        state,
        field,
        sounds,
        contacts: createSnowContacts(() => state, field),
    };
}

test('contacts follow visible accumulation, local cover and exposed snow tiles', () => {
    const { state, field, contacts } = fixture();
    const index = createEntityBlockInstanceIndex(
        [
            ['Block_Snow_Angle'],
            ['Block_Snow', 'Block_Grass'],
            ['Block_Snow', 'Tree'],
        ].map((names, x) => ({
            position: new Vector3(x, 0, 0),
            blocks: names.map((name) => ({ name, rotation: 0, id: name + x })),
        })),
    );
    const remove = contacts.register(index, 0.35);
    assert(contacts.covered({ x: 0.49, z: 0 }));
    assert(!contacts.covered({ x: 1, z: 0 }));
    assert(contacts.covered({ x: 2, z: 0 }));
    state.snowCoverage = 0.2;
    assert(!contacts.covered({ x: 1, z: 0 }));
    state.snowCoverage = 0.35;
    assert(contacts.covered({ x: 1, z: 0 }));
    state.snowCoverage = 0;
    remove();
    assert(!contacts.covered({ x: 0, z: 0 }));
    field.setAreas(
        {},
        [{ key: 'patch', x: 0, z: 0, halfWidth: 1, halfDepth: 1 }],
        { immediate: true },
    );
    assert(contacts.covered({ x: 0, z: 0 }));
    assert(!contacts.covered({ x: 10, z: 0 }));
    state.weatherVisualizationDisabled = true;
    assert(!contacts.covered({ x: 0, z: 0 }));
});

test('a block gets one additional effect per contact with snow at either end of a move', () => {
    const { state, field, sounds, contacts } = fixture();
    const snowy = { x: 0, z: 0 };
    const dry = { x: 10, z: 0 };
    field.setAreas(
        {},
        [{ key: 'snow', ...snowy, halfWidth: 1, halfDepth: 1 }],
        {
            immediate: true,
        },
    );
    contacts.block('Tree', dry);
    contacts.block('Tree', dry, dry);
    assert.equal(sounds.length, 0);
    contacts.block('Tree', snowy);
    contacts.block('Tree', snowy, dry);
    contacts.block('Tree', dry, snowy);
    contacts.block('Block_Snow', dry);
    state.weatherVisualizationDisabled = true;
    contacts.block('Tree', snowy);
    assert.deepEqual(
        sounds,
        [0, 1, 2, 0].map((i) => `effects:/game${snowContactPath(i)}`),
    );
});

function actor(
    species: ActorGroundingShadowSpecies,
): ActorGroundingShadowRegistryEntry {
    return {
        id: species,
        species,
        primaryCasterCount: 0,
        slot: 0,
        state: { x: 0, z: 0, actorY: 0, receiverY: 0, visible: true, yaw: 0 },
    };
}

test('only grounded moving animals crunch snow and a herd shares a rate limit', () => {
    const { state, sounds, contacts } = fixture();
    const dog = actor('dog');
    const bird = actor('bird');
    bird.state.actorY = 1;
    const bee = actor('bee');
    const player = actor('avatar');
    const cat = actor('cat');
    cat.state.visible = false;
    const herd = [actor('cow'), actor('sheep'), actor('horse')];
    let frame = 0;
    function move(actors: ActorGroundingShadowRegistryEntry[]) {
        for (let i = 0; i < 120; i++, frame++) {
            for (const entry of actors) {
                entry.state.x += 0.03;
                contacts.animal(entry, frame / 60);
            }
        }
    }
    move([dog]);
    state.snowCoverage = 1;
    move([bird, bee, player, cat]);
    for (let i = 0; i < 60; i++, frame++) contacts.animal(dog, frame / 60);
    assert.equal(sounds.length, 0);
    move([dog]);
    assert(sounds.length > 0);
    sounds.length = 0;
    move(herd);
    assert(sounds.length > 0 && sounds.length <= 6);
    assert(
        sounds.every((src) =>
            src.startsWith('ambient:/game/assets/sounds/snow-contact-v1-'),
        ),
    );
});

test('both game hosts serve the same three short mono snow contacts', () => {
    for (let variant = 0; variant < 3; variant++) {
        const path = `public${snowContactPath(variant)}`;
        const wav = readFileSync(
            new URL(`../../../../apps/garden/${path}`, import.meta.url),
        );
        assert.deepEqual(
            wav,
            readFileSync(
                new URL(`../../../../apps/www/${path}`, import.meta.url),
            ),
        );
        assert.equal(wav.readUInt16LE(22), 1);
        assert.equal(wav.readUInt32LE(24), 22050);
        assert.equal(wav.readUInt16LE(34), 16);
        const duration = (wav.length - 44) / (22050 * 2);
        assert(duration >= 0.15 && duration < 0.2);
        assert.equal(wav.readInt16LE(44), 0);
        assert.equal(wav.readInt16LE(wav.length - 2), 0);
    }
});
