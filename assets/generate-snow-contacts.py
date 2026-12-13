#!/usr/bin/env python3
"""Short, original snow compression sounds for both game hosts. Python stdlib only."""
import math
from pathlib import Path
import random
import struct
import wave

ROOT = Path(__file__).resolve().parent.parent
RATE = 22050


def add_grain(samples, rng, start):
    count = min(len(samples) - start, round(RATE * rng.uniform(0.035, 0.12)))
    level = rng.uniform(0.25, 1)
    # Keep the soft midrange texture without hiss or low rumble.
    alpha = 1 - math.exp(-math.tau * rng.uniform(900, 1750) / RATE)
    highpass = 1 - math.exp(-math.tau * 850 / RATE)
    low = soft = fine = bass = rumble = 0.0
    for i in range(count):
        low += alpha * (rng.uniform(-1, 1) - low)
        soft += alpha * (low - soft)
        fine += alpha * (soft - fine)
        bass += highpass * (fine - bass)
        rumble += highpass * (fine - bass - rumble)
        envelope = math.sin(math.pi * i / (count - 1)) ** 2
        samples[start + i] += level * envelope * (fine - bass - rumble)


for variant in range(1, 4):
    rng = random.Random(f'gredice-snow-contact-v1:{variant}')
    length = round(RATE * (0.15 + variant * 0.012))
    samples = [0.0] * length
    # A cluster under pressure, then a few grains settling as the foot lifts.
    add_grain(samples, rng, 0)
    for _ in range(7):
        add_grain(samples, rng, round(rng.random() ** 2 * length * 0.65))
    scale = 0.55 / max(map(abs, samples))
    frames = b''.join(struct.pack('<h', round(x * scale * 32767)) for x in samples)
    for app in ('garden', 'www'):
        target = ROOT / 'apps' / app / f'public/assets/sounds/snow-contact-v1-{variant}.wav'
        target.parent.mkdir(parents=True, exist_ok=True)
        with wave.open(str(target), 'wb') as output:
            output.setnchannels(1)
            output.setsampwidth(2)
            output.setframerate(RATE)
            output.writeframes(frames)
    rms = math.sqrt(sum(x * x for x in samples) / length) * scale
    print(f'variant {variant}: {length/RATE:.3f}s, peak 0.55, RMS {rms:.3f}')
