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
| Decides when a show may join others | `fireworks/fireworkSpacing.ts` |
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
  night. White does not: by day it is lost in the clouds. Cream and ice are
  nearly as pale, so keep them for a second colour.

## What the scene does for you

- **Zoom.** A show follows the zoom, larger from afar and smaller up close.
- **Walking.** For someone on the ground the bursts open further back, low
  enough to see without looking up. Each stays where it opened.
- **Day and night.** The stars glow in the same colours at every hour, and
  each burst opens with the same small flash. The time, weather and sky of the
  garden never change.
- **Several at once.** High quality plays 4 shows, medium 3, a constrained
  device 2 and low 1. A show also waits until its bursts fit between those of
  the others (see "Comfort"). Those that wait keep their order and have a small
  sparking fuse. Each show has fewer stars in company.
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
  still picture that fades in and out, and makes way for a `shape`.
- However fast boxes are lit, and however often, all shows together open at most
  three bursts in a second, those of two shows at least 0.3 seconds apart, and
  have at most ten in the air. Comets and fountains do not count: they do not
  flash. A show that breaks these rules on its own waits until it is alone.
- The limit is WCAG 2.3.1: no 341 × 256 px window may have 21,824 px or more
  that flash more than three times in a second. Lightning in
  [GAME_ART.md](../GAME_ART.md) also keeps every change of 0.1 under 2% of the
  frame.

Measured on 31 December 2026 at 1280 × 800, zoom 100, every 1/20 second. The
boxes were lit through the launch store, and each again as soon as it was out:

| Lit | Pixels that flash more than 3 times a second | Largest change in 0.1 s |
| --- | --- | --- |
| Four finale boxes at once, night | 40 | 18,259 px, 1.96% of the frame |
| Six different boxes within 1.5 s, night | 1,934 | 16,999 px, 1.76% of the frame |
| Five boxes with two finales, night | 554 | 16,831 px, 1.72% of the frame |
| Four finale boxes at once, day (2 January 2027) | 92 | 23,897 px, 2.33% of the frame |
| Four finale boxes at once, night, zoom 230 | 82 | 19,703 px, 2.27% of the frame |
| Four finale boxes at once, night, 390 × 844 | 39 | 14,753 px |

By day, and up close at night, the largest crown is a little over the 2% for
lightning. The day row was measured again when the stars began to glow by day.

A second box lit within eight seconds of the first waits 0.6 seconds in the
median case and 5.3 at most. Four finale boxes lit together start 7.7 seconds
apart.

Measure again when a show has more or larger `kamuro` than the finale box, or
when the engine draws its trails in another way.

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
