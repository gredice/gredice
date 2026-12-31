#!/usr/bin/env python3
"""Original firework and countdown sounds for the garden. Python stdlib only."""
import math
from pathlib import Path
import random
import struct
import wave

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / 'apps/garden/public/assets/sounds'
RATE = 22050


def coefficient(hz):
    return 1 - math.exp(-math.tau * hz / RATE)


def silence(seconds):
    return [0.0] * round(RATE * seconds)


def add_noise(samples, rng, start, seconds, level, low_from, low_to, attack, decay):
    """Filtered noise whose cutoff slides from low_from to low_to."""
    first = round(start * RATE)
    count = min(len(samples) - first, round(seconds * RATE))
    one = two = 0.0
    for i in range(count):
        t = i / RATE
        cutoff = low_to + (low_from - low_to) * math.exp(-t * decay * 1.6)
        alpha = coefficient(cutoff)
        one += alpha * (rng.uniform(-1, 1) - one)
        two += alpha * (one - two)
        envelope = min(1, t / attack) * math.exp(-t * decay)
        # A lower cutoff passes less energy, so lift it to keep the tail audible.
        samples[first + i] += level * envelope * two * math.sqrt(4000 / cutoff)


def add_thump(samples, start, seconds, level, hz_from, hz_to, decay):
    first = round(start * RATE)
    count = min(len(samples) - first, round(seconds * RATE))
    phase = 0.0
    for i in range(count):
        t = i / RATE
        phase += math.tau * (hz_to + (hz_from - hz_to) * math.exp(-t * 9)) / RATE
        envelope = min(1, t / 0.004) * math.exp(-t * decay)
        samples[first + i] += level * envelope * math.sin(phase)


def add_echo(samples, delay, gain, cutoff):
    """One soft reflection from the houses around the garden."""
    offset = round(delay * RATE)
    alpha = coefficient(cutoff)
    dry = samples[:]
    low = 0.0
    for i in range(offset, len(samples)):
        low += alpha * (dry[i - offset] - low)
        samples[i] += low * gain


def add_pops(samples, rng, start, seconds, count, level):
    for _ in range(count):
        at = start + seconds * rng.random() ** 1.3
        first = round(at * RATE)
        length = round(RATE * rng.uniform(0.004, 0.014))
        gain = level * rng.uniform(0.25, 1) * (1 - 0.6 * (at - start) / seconds)
        previous = 0.0
        for i in range(min(length, len(samples) - first)):
            value = rng.uniform(-1, 1)
            samples[first + i] += gain * (value - previous * 0.6) * (1 - i / length) ** 2
            previous = value


def write(name, samples, peak):
    # Fade the last 60 ms so a sound never ends in a click.
    fade = round(RATE * 0.06)
    for i in range(fade):
        samples[-1 - i] *= i / fade
    scale = peak / max(map(abs, samples))
    frames = b''.join(struct.pack('<h', round(x * scale * 32767)) for x in samples)
    TARGET.mkdir(parents=True, exist_ok=True)
    with wave.open(str(TARGET / f'{name}.wav'), 'wb') as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(RATE)
        output.writeframes(frames)
    rms = math.sqrt(sum(x * x for x in samples) / len(samples)) * scale
    print(f'{name}: {len(samples) / RATE:.2f}s, peak {peak}, RMS {rms:.3f}')


for variant in range(1, 3):
    rng = random.Random(f'gredice-firework-launch-v1:{variant}')
    samples = silence(1.15)
    add_thump(samples, 0, 0.3, 0.9, 150, 62, 14)
    add_noise(samples, rng, 0, 1.1, 0.35, 900, 2600, 0.03, 2.4)
    phase = 0.0
    top = rng.uniform(1250, 1500)
    for i in range(len(samples)):
        t = i / RATE
        progress = min(1, t / 1.05)
        # A breathy whistle that climbs, wobbles a little and thins out.
        phase += math.tau * (620 + (top - 620) * progress**0.7 + 14 * math.sin(t * 38)) / RATE
        envelope = math.sin(math.pi * progress) ** 1.4
        samples[i] += 0.1 * envelope * math.sin(phase)
    write(f'firework-launch-v1-{variant}', samples, 0.42)

for variant in range(1, 4):
    rng = random.Random(f'gredice-firework-burst-v1:{variant}')
    samples = silence(1.9)
    add_noise(samples, rng, 0, 0.12, 0.8, 7000, 1800, 0.001, 38)
    add_noise(samples, rng, 0, 1.8, 1.1, 1500, 150, 0.003, 4.2 + variant * 0.4)
    add_thump(samples, 0, 0.9, 0.85, 105 + variant * 9, 41 + variant * 3, 5.5)
    add_echo(samples, 0.17 + variant * 0.03, 0.34, 700)
    add_echo(samples, 0.41 + variant * 0.04, 0.2, 380)
    write(f'firework-burst-v1-{variant}', samples, 0.72)

for variant in range(1, 3):
    rng = random.Random(f'gredice-firework-crackle-v1:{variant}')
    samples = silence(1.7)
    add_pops(samples, rng, 0.02, 1.5, 120, 1)
    add_echo(samples, 0.12, 0.25, 1800)
    write(f'firework-crackle-v1-{variant}', samples, 0.4)

rng = random.Random('gredice-firework-finale-v1')
samples = silence(3.8)
add_noise(samples, rng, 0, 0.16, 1, 8000, 1600, 0.001, 30)
add_noise(samples, rng, 0, 3.6, 1.3, 1700, 95, 0.004, 1.9)
add_thump(samples, 0, 2.2, 1.2, 92, 32, 2.4)
add_noise(samples, rng, 0.28, 2.6, 0.6, 900, 120, 0.02, 2.6)
add_pops(samples, rng, 0.55, 2.4, 190, 0.32)
add_echo(samples, 0.27, 0.4, 600)
add_echo(samples, 0.63, 0.25, 320)
write('firework-finale-v1', samples, 0.88)

for name, notes in (('tick', (659.25,)), ('go', (659.25, 830.61, 987.77, 1318.51))):
    samples = silence(0.42 if name == 'tick' else 1.5)
    for index, hz in enumerate(notes):
        start = round(index * 0.07 * RATE)
        for i in range(len(samples) - start):
            t = i / RATE
            decay = 13 if name == 'tick' else 3.6
            envelope = min(1, t / 0.003) * math.exp(-t * decay)
            # A small wooden bell: the note, its octave and a short knock.
            samples[start + i] += envelope * (
                math.sin(math.tau * hz * t)
                + 0.28 * math.sin(math.tau * hz * 2.01 * t) * math.exp(-t * 9)
                + 0.2 * math.sin(math.tau * hz * 5.4 * t) * math.exp(-t * 60)
            )
    write(f'new-year-countdown-{name}-v1', samples, 0.36)
