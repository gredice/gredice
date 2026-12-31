# Fireworks in the garden

The firework boxes and any later show are made of the same parts. A show is a
list of fireworks in time, written as plain data. There is no code to write
for a new one.

| Part | File in `packages/game/src` |
| --- | --- |
| How each effect flies and burns | `newYear/fireworks/` (the New Year show's engine) |
| What a show is made of | `fireworks/fireworkProgramme.ts` |
| Puts an effect on a point in the scene | `fireworks/fireworkPlay.ts`, `fireworkView.ts` |
| Plays several shows, with a queue and sound | `fireworks/fireworkStage.ts` |
| What each box fires | `fireworkBoxes/fireworkBoxProgrammes.ts` |

The effects are read from the New Year show while the game runs. When the show
changes the size, colour or star count of an effect, the boxes follow.

## Compose a show

```ts
import type { FireworkProgramme } from '../fireworks/fireworkProgramme';
import { fireworkPalette } from '../fireworks/fireworkPalette';

const { gold, cream, pink } = fireworkPalette;

export const birthday: FireworkProgramme = {
    cues: [
        { at: 0.4, effect: 'fountain', from: 'left' },
        { at: 0.4, effect: 'fountain', from: 'right' },
        { at: 2.5, effect: 'peony', from: 'left', up: 2.6, colors: [gold, cream] },
        { at: 3.4, effect: 'willow', from: 'right', x: 0.5, up: 3.2 },
        { at: 6, effect: 'shape:heart', from: 'left', x: 2, up: 3, colors: [pink, cream] },
    ],
};
```

| Field | Meaning | Without it |
| --- | --- | --- |
| `at` | Second it opens. The rocket leaves earlier. | required |
| `effect` | One of `fireworkEffects`. A picture is `shape:heart`. | required |
| `from` | Name of a launch point. | the first point |
| `x`, `up` | Tiles to the right of and above the launch point. | 0, and high enough for its size |
| `lean` | Degrees to the right, for `comet`, `mine` and `fountain`. | 0 |
| `scale` | Size beside the same effect in the New Year show. | 1 |
| `colors` | First and second colour. Pictures keep their own. | the show's |
| `climb` | Seconds the rocket climbs. 0 shows no rocket. | the show's |
| `power` | 0 to 1: how loud and how bright the flash. | the show's |

`x` and `up` are seen from the front. The scene turns every show to its viewer,
so a picture reads the right way round from each side of the garden.

Play it with a stage:

```ts
stage.add({
    id: 'birthday',
    programme: birthday,
    points: { left: { x: -3, y: 0, z: 0 }, right: { x: 3, y: 0, z: 0 } },
    onEnd: () => {},
});
```

`fireworkBoxes/scene/FireworkBoxScene.tsx` shows how a stage lives in the
scene: when it renders, how it pauses, and how it finds the sound.

## What makes it look good

- Give a picture 3 seconds of its own. Two at once cannot be read.
- Open at most three fireworks in one second, in one show.
- Keep `up` near 2.5 to 3.5. A show shrinks when it would leave the top of the
  screen, so one very high burst makes all the others small.
- Change the rhythm: one, a pair, a pause, then the big one.
- Use the colours in `fireworkPalette.ts`. They read by day, on snow and at
  night. White does not: by day it is lost in the clouds.

## What the scene does for you

- **Zoom.** A show follows the zoom, larger from afar and smaller up close.
- **Walking.** For someone on the ground the bursts open further back, low
  enough to see without looking up. Each stays where it opened.
- **Day and night.** From late dusk to early dawn the stars glow. In between
  they are drawn as clean, deep spots of colour without a flash. The time,
  weather and sky of the garden never change.
- **Several at once.** High quality plays 4 shows, medium 3, a constrained
  device 2 and low 1. The rest wait in order with a small sparking fuse. Two
  shows start at least 0.4 seconds apart, and each has fewer stars in company.
- **Sound.** All shows share one set of sounds, on the effects channel. Bursts
  that fall together are heard as one.
- **Rest.** Nothing is loaded before the first show, and nothing is rendered
  after the last ember.

## Comfort

- Fireworks cast no light on the garden.
- The flash behind a burst has about a third of its strength in the New Year
  show.
- Thin trails are never drawn narrower than a pixel. They would sparkle.
- With reduced motion there are no rockets and no flashes. Each firework is one
  still picture that fades in and out.
- The limit is WCAG 2.3.1: no 341 × 256 px window may have 21,800 px or more
  that flash more than three times in a second. Lightning in
  [GAME_ART.md](../GAME_ART.md) also keeps every change of 0.1 under 2% of the
  frame.

Measured at 1280 × 800, zoom 100, every 1/20 second, on 31 December 2026:

| Shown | Pixels that flash more than 3 times a second | Largest change in 0.1 s |
| --- | --- | --- |
| Finale box at night | 9,993 | 17,953 px, 1.84% of the frame |
| Four finale boxes at night | 11,697 | 24,055 px, 4.78% of the frame |
| Four finale boxes by day | 224 | 7,225 px, 1.31% of the frame |
| Any other box at night | 3,398 or less | 16,557 px, 1.63% of the frame |

Four finale boxes at once meet WCAG. They are above the stricter 2% for
lightning, because four large crowns of stars move at the same time.

Measure again when a show has more or larger `kamuro` than the finale box.

## Look at it

Open `/debug/profile/game` in the garden app with these parameters:

| Parameter | Meaning |
| --- | --- |
| `fire=` | A box (`FireworkBoxRing`) or an effect (`willow`, `shape:leaf`) |
| `at=` | Second to start from |
| `hold=1` | Stand still on that second |
| `count=` | 1 to 6 at once |
| `point=x,y,z` | Launch point |
| `mode=` | `night`, `snow`, `rain` and the other modes of the page |
| `sound=1` | With sound |

The panel at the bottom of the page changes the same things.

## When the New Year show gains an effect

Two tests fail until a box has it: `fireworkBoxes.unit.ts` and
`fireworkBoxProgrammes.unit.ts`. Add the effect to a box in `fireworkBoxes.ts`
and to its programme in `fireworkBoxProgrammes.ts`.
