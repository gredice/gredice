# New Year fireworks 2027

A two-minute fireworks show over the player's own garden, followed by a recap of their 2026 that they can share.

## When it is on

| | |
| --- | --- |
| Opens | 31 December 2026 at 20:00, Zagreb time |
| Closes | 3 January 2027 at 20:00, Zagreb time |
| Who | Everyone signed in, guests with a temporary account included |
| How often | One show per person. The recap can be opened again until the window closes |

The dates are in [`@gredice/js/newYear`](../packages/js/src/newYear/index.ts). The API checks them on its own clock, so nothing has to be switched on. A garden that is already open gets the button at 20:00 without a reload, by the server's clock. While the status cannot be read, the button stays hidden and the garden asks again every minute.

Moving the window means changing those dates and deploying both API and Garden. Turning `enableNewYearFireworks` off does **not** close a window that is open.

## Testing before it opens

The flag `enableNewYearFireworks` shows the button early. The show is then a rehearsal: it can be repeated, and it does not use up the person's one show. The recap is the real one, and the start dialog of a rehearsal can open it without another show.

- **Production, as an administrator:** open `/debug/flags` in Garden, set `enableNewYearFireworks` to **On**, press **Spremi** and reload the garden. The override lasts one hour in that browser.
- **Local, without an account or the API:**

  ```text
  /debug/profile/game?mode=baseline&date=2026-12-31&controls=1&hud=1&legend=0&zoom=100&newYear=1
  ```

  Add `sound=1` to hear it. The recap there is a sample.

  `newYearAt=<seconds>` starts the show at that second: 0 is the flight, 9 the countdown, 19 the first firework, 130.5 the big shell and 139 the end. Add `fixedTimeSeconds=0` to hold it there for a picture.

Inside the window the flag changes nothing: the show is real and can be started once.

## What happens

| Seconds | |
| ---: | --- |
| 0 to 9 | The camera flies down to the nearest ground block, or to the middle of the garden when there is none, sits down there and looks up. The player can look around |
| 9 to 19 | Countdown from 10 |
| 19 to 139 | Fireworks, with the finale from second 117 |
| then | The recap opens over the night sky |

The exit button is where the walking mode has it, and Escape works too. Leaving early also opens the recap. A hidden tab pauses the show.

The garden's own time, weather and sky colour are overridden for the show and put back afterwards. They are never saved.

## The recap

`GET /api/occasions/new-year/recap` counts the Zagreb calendar year 2026. A number that is zero or could not be read is left out together with its sentence, and a page without facts is skipped, so nobody is told what they did not do. Sandbox gardens, refunds, purchases and cancelled jobs are not counted. The daily gift does not say which member claimed it, so an account with more than one member gets no days with a reward and no streak. Those two sentences name the daily reward and not a visit, because a day without collecting it is not recorded. When two plants or two months are tied, neither is named.

Harvested weight is not recorded anywhere, so the recap counts harvests.

The shared picture is drawn in the browser. It holds no name, email, garden name or address.

## One show per person

`POST /api/occasions/new-year/start` records one event per user inside a lock. The browser keeps its attempt until the show ends or the player leaves it, and the same attempt can be sent again. So a lost response, a reload or a crash in the middle does not use the show up. A second attempt gets `409 NEW_YEAR_ALREADY_STARTED`. An administrator who is signed in as someone else cannot use up that person's show.

## Safety and comfort

- The show has its own darker sky, described in [GAME_ART.md](../GAME_ART.md#the-new-year-fireworks). Only the sky behind the garden changes.
- The light that bursts throw on the garden is one slow, smoothed glow instead of a flash per burst. With reduced motion it is off, the flight is replaced by a cut and the fireworks are calmer.
- This is the only effect that lights the sky at night like this. The limit for lightning in [GAME_ART.md](../GAME_ART.md) still applies to weather.

- The bursts were measured against the flash limit of WCAG 2.3.1 (no more than three flashes in one second over a quarter of any 341 × 256 pixel block): the whole show on a wide screen and a phone, and its busiest parts with the view turned 25 degrees. The worst second reaches two thirds of the allowed area. Long trails keep their sparks where the star drew them, because sparks that fly along light the same spot about eight times a second. Keep that and the pace of the barrage when you change `fireworkField.ts` or `fireworkShow.ts`. The start dialog still says that there are flashes, since no limit makes a show safe for everyone.

## Artwork and sound

- The rocket icon and the recap picture were made with Codex. Their prompts are stored beside them.
- [`assets/generate-fireworks.py`](../assets/generate-fireworks.py) makes the sounds. It needs only Python.
