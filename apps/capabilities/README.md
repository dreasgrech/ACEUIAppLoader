# Capabilities Probe

A capability probe for the Assetto Corsa EVO HUD. One of the loader's **developer apps**: it ships inside `ACEUIAppLoader.kspkg`, and the app drawer keeps it behind the `DEVELOPER APPS` switch that is off by default.

It exists to answer one question before anything ambitious gets built on the HUD: **what can JavaScript actually do inside the game's Cohtml/V8?** The game runs V8 9.4 started with `--noexpose_wasm`, in a Cohtml sandbox with no Web Audio and no video demuxers — so the browser is not a reliable guide. This runs 138 feature detections in the real in-game engine and reports each as **yes / no / partial / warn**, both in a draggable panel and in the game log.

The findings themselves belong in the [`ACEGameInternals`](https://github.com/dreasgrech/ACEGameInternals) notes; this is the instrument that produces them, and the place to prototype the next capability worth leaning on — the pixel path ACEDOOM uses, a track-map renderer, networked overlays.

## What it probes

Thirteen categories, 163 checks:

- **Language & engine** — WebAssembly (expected absent), `new Function`/eval, async
  functions, Promise, BigInt, Proxy, typed arrays, TextEncoder, `structuredClone`, Intl. Also how a library can keep a global: whether the engine takes a getter and setter on `window` (reads by the bare name included, and assignments that do not throw), and that a strict write to a read-only global does throw. The loader keeps its own name the first way because of the second.
- **Timing & scheduling** — timers, `requestAnimationFrame`, `queueMicrotask`,
  `performance.now`, `MessageChannel`.
- **Storage** — `localStorage` (known good — the loader persists panel positions
  through it), `sessionStorage`, IndexedDB, CacheStorage, cookies. And the game's own storage (`window.STORAGE`, kept in `ui_storage.uistorage`), which apps keep things in beside the game's HUD layouts, read only: how many keys this page's copy holds and how large they are (every save, by anyone, sends all of them), whether any value in it cannot be written out, which stops every save on the page, what the game's script counts as out and awaits, whether the game answers a request for its storage inside the call that asks or some time after, and an active read from the game compared with the page's copy. Names and sizes only, never a value.
- **Network** — `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`,
  the Fetch plumbing, plus an active `fetch("data:...")` round-trip. This is the big
  unknown that decides whether networked overlays are possible at all.
- **Graphics & pixel path** — canvas 2D, `canvas.toDataURL("image/png")` (the exact
  path ACEDOOM presents frames through), `ImageData`, `OffscreenCanvas`, WebGL /
  WebGL2, `Path2D`, `DOMMatrix`, and SVG (which Renoir re-tessellates on every change
  — usable, but never per frame).
- **Workers & concurrency** — `Worker`, `SharedWorker`, `Blob`, `URL.createObjectURL`,
  and an active Blob-URL worker round-trip.
- **Media & audio** — `AudioContext` (expected absent), `HTMLAudioElement.play`
  (exists but silent — no decoder), video `canPlayType` (empty — the "no demuxers"
  evidence), and the `engine.trigger` FMOD/UI-command bridge the apps actually use
  for sound.
- **DOM & observers** — Mutation/Resize/Intersection observers, `DOMParser`,
  `customElements`, `getComputedStyle`, `matchMedia`. Also `document.currentScript` as the probe's own file runs: whether a script the loader added can be told while it runs.
- **Input & events** — `PointerEvent`, `KeyboardEvent`, `WheelEvent`, `TouchEvent`,
  `EventTarget`, `navigator.getGamepads` and `Gamepad`.
- **Controls, requests & menu actions** — what an app needs before it presses one of the game's own controls from code, asks the game a question, or lets a pad drive its panel. Whether elements have `click()` and a `MouseEvent` can be made; an active check that makes one of the game's own buttons off screen and presses it four ways (a `click` event, the `sn:enter-down` event the pad's confirm sends, `click()`, and the loader's `dom.press`), silently; counters for the game's menu actions (`UIExInputsAction`: which arrive on this page, with what payloads, and how fast a held control repeats) and for the stock page's own `ui.action` event; the switch the stock navigation looks at; whether a capture listener can take a menu action before the game's own listeners; an active check that drives a navigation section of the probe's own from code (focus, moves, a move with nowhere to go, Confirm, a move while paused), with three invisible elements that are taken away again; whether the game's dialog and notification panel are on this page, what each offers a script (the calls and parts an app would use), and whether the dialog is in use at that moment; what `engine.on` hands back; and an active request for the video preset list, asked twice with two listeners, which shows whether every listener hears every answer of a name (the game's protocol has no mark tying an answer to its question); an active check with four listeners that shows whether `clear()` takes off one listener only, and whether a listener that leaves while an answer is being handed round makes the next one miss it; and the loader's own `game.request` asked twice at once beside another listener. The three that ask take turns. Use the menu controls, then Re-run, to fill the counters.
- **Pointer & screen** — the viewport in css px, px per rem (`window.FontSize`, written by the stock `resize()`), `window.screen` and `devicePixelRatio`, whether the HUD has hidden the cursor right now, and counters the probe fills from the moment it attaches: mousemove (last and highest x), the pointer at the right edge, window `blur`/`focus`, `mouseleave` and `mouseout` on the document, `e.buttons` on a press, the right button and `contextmenu`, and a hit test of an inline `pointer-events: none`. See below for how to read them.
- **Gameface bridge & telemetry** — `window.engine` and its `on`/`off`/`trigger`/
  `call`/`BindingsReady`, `cohtml`, and a scan of the `Model*` telemetry globals the
  game publishes on `window` (so you can see, live, exactly which models exist).
- **Telemetry models (live)** — whether the models the HUD's widgets read are there and
  moving right now: `ModelCurrentCar`, `ModelTiming`, `ModelUIState`, `ModelUISessionState`,
  `ModelUIRadarState`, `ModelCarsOnTrack`, `ModelUIDriverState`, `ModelLeaderboard`.

### Reading the results

The panel groups the checks by category with a coloured dot per row. The same run is
written to the game log with the app's prefix, so `check_ingame_log.py` (in the
loader repo) can read the capability list off a headless-friendly game session:

```
[ACE UI Capabilities Probe] probe started on hud.html: 158 checks, 16 still running; so far 81 yes, 54 no, 1 partial, 22 warn
[ACE UI Capabilities Probe] missing: WebAssembly, AudioContext, WebGL, WebGL2, ...
[ACE UI Capabilities Probe] partial: SVG elements
[ACE UI Capabilities Probe] probe fetch(data:) round-trip = yes (data: URI fetched ok)
...
[ACE UI Capabilities Probe] PROBE FINISHED on hud.html: 90 yes, 57 no, 1 partial, 10 warn (158 checks, 3.0 s). Nothing more is running
```

The line that begins `PROBE FINISHED` is the last line of a run: the slow checks have all answered, and what is missing and partial was listed just above it. A run that was cut short (the page went away) has no such line.

## On the menus and the pause menu: listening only

The HUD page is taken away the moment the pause menu opens, so what the game sends a menu page when the player uses the menu controls can only be heard from that page. On every page of the game other than the HUD the probe therefore only listens, and writes what it hears to the log under `listen:`. It draws no panel, presses nothing, asks the game nothing and stores nothing.

```
[ACE UI Capabilities Probe] listen: listening on ingame.html (no panel, nothing pressed or asked): engine heard; ksUI.spatialNavigationActive is true; ...
[ACE UI Capabilities Probe] menu action Down (payload 0, number 512) on ingame.html
[ACE UI Capabilities Probe] listen: navigation event sn:focused on ks-btnpanel#btnResume, ingame.html
[ACE UI Capabilities Probe] listen: 14 action(s) (Down 9, Up 3, Confirm 2); "ui.action" down 9, up 3, confirm 2; navigation events sn:willmove 12, sn:focused 12; keys none; repeat: Down/0/512 (action/payload/number) seen 9 times: 8 gap(s), shortest 98 ms, middle 101 ms; ksUI.spatialNavigationActive is true; ...; focus on ks-btnpanel#btnResume
```

Each kind of menu action is logged once, as is the first of each of the stock navigation's events; a line of counts follows every two seconds in which something came. To use it: with developer apps on, open a menu or the pause menu, use the arrows, confirm and back, hold a direction down for a second, and read the log.

**Re-run** re-probes; **Log to console** dumps every row (name = status — detail) to
the log for the full record.

### The pointer and the screen

Two things about the pointer cannot be learned from the stock bundle or from a browser, and the app drawer (which opens from a screen edge) needs both: **does any event fire when the pointer leaves the game window** — onto a second monitor — and **is the cursor confined to the game in fullscreen**. The *Pointer & screen* rows are counters that fill while the probe is attached, so the answers take one deliberate session: open the probe, push the mouse hard off the right edge and keep moving it, alt-tab away and back, click once and right-click once (anywhere; on the probe it also opens its options), then **Re-run**.

- *pointer at the right edge*: if the count of `x = width − 1` kept rising while you pushed
  further, the cursor is confined and every flick to the edge lands in the drawer's zone. If
  it stopped, the pointer left the window.
- *pointer leaving the document* and *window blur / focus*: whether the engine says anything
  when that happens. Zero after the session means a surface cannot rely on `mouseleave` or
  `blur` to notice the pointer is gone.
- *pointer jumps*: samples more than a quarter of the screen from the previous one, which no
  hand produces. The engine reports the pointer at `0,0` as it leaves the game window and at
  its real place as it comes back (measured 2026-09-23, recorded in gameface-notes.md); the
  last jump's coordinates show it.
- *mouse buttons field*: whether `e.buttons` is populated on a press (and what the last release reported) (the stock never reads
  it; a surface that wants to know a button is held must otherwise track it).
- *right button*: whether a right-click reaches the page as a press with `e.button` 2, which the loader's right-click for an app's options rests on; whether that press is cancelable (an app's `preventDefault` marking it handled rests on it); the buttons seen so far ("none (no field)" when a press carries no `e.button`); how many right-button releases and clicks arrived (the drawer's held-button flag and DOOM's "use" wait for the release), and how many clicks came in the task of a middle or right release (or one with no left press held) whatever button they reported (what the loader's click rule swallows on its panels); how many left presses were released as the middle or right button; and how many `contextmenu` events (the loader does not rely on them). WARN when right presses come with no release reporting `e.button` 2 (releases cannot be told apart), or when a left press (as the loader counts it: any button but the middle and right) is released as the middle or right one (the loader ends a left drag on a left release only), or when a right-button click comes after its release's task (the loader's click rule holds only for that task).
- *inline pointer-events: none*: the stock stylesheets use the property; this hit-tests the
  inline form, which the drawer's edge hint relies on, beside a control pair that has the
  property from the stylesheet. If neither lets the hit through, the check says so rather
  than blaming the inline form.
- *cursor hidden by the HUD*: the stock HUD hides the cursor three seconds after the last
  move and shows it again only after a 100px move — the reason an edge hint exists.

Record what you find in `ACEGameInternals/docs/gameface-notes.md`; that is where these facts
live once they are known.

### Safety of the active probes

Six checks do more than test for a global's presence: they exercise it. Four are
deliberately harmless — a `fetch` of a local `data:` URI (no network, no loose-file
lookup — which would crash the game — just an in-memory string), a `Worker` loaded
from a `Blob` URL that doubles a number and is terminated immediately, and a WebSocket
and an XMLHttpRequest aimed at the loopback address, which nothing answers. Each runs
behind a timeout and reports `warn` rather than hanging if the engine never answers,
so the probe can never wedge the HUD.

The other two talk to the game itself, and change nothing in it. One makes a stock button off screen, presses it and removes it, with the button's sound kept quiet; if the sound cannot be kept quiet the button is not pressed, and the row says so. The other asks for the list of video presets, a question the loader itself asks at every page load, and takes its listeners off again whether or not an answer comes.

## Recording the HUD models

The probe also carries the **model recorder**: the in-game verification run behind the
research notes in ACEAppResearch (`research/*.md`). It is off by default. The **Record
models** button, or the *Record HUD models to the log* setting in the app drawer, starts
it; the button stays lit while it runs. Because the loader starts this app on every HUD
page load, a recording carries on through Escape and resume, which a console snippet
cannot. The setting is kept like any other, so a recording also starts again on the next
game launch until it is switched off. Switched off and on again, a recording starts from
nothing.

Every line it writes carries `rec:` after the app prefix, so the game log can be filtered
for it. What it writes:

- every change of the slow fields (the fields that count down every frame or second,
  such as the time in the pits and the session clock, go into the line's context rather
  than making lines of their own): timing strings and splits (with the lap position at
  the change), pit window, low-frequency car state and flags, pit plan, mandatory stops,
  session phase and clock, weather, car location (with pit time), FFB multiplier, fuel per
  lap, realtime leaderboard order (reorders throttled to one line per half second, with a
  count);
- a line for each correction the game makes to its lap clock (a small step back, common in
  multiplayer), and a summary at every lap boundary (the clock back to the line, a drop of
  more than a second, or the lap count moving): FFB range and clip counts, g-force range per axis,
  steering extremes against both locks, fuel at the line, per-corner tyre and brake ranges
  beside their normalized companions, slip and lock, the distinct leaderboard state values;
- calibration pairs of raw against normalized values, once per step of each temperature
  and pressure;
- the g vector at the first hard-brake and the first hard-steer frame of each lap;
- refuelling in the pit lane, as litres per second;
- the game clock of both models against the wall clock every minute;
- a heartbeat every ten seconds with the per-frame fields and the leaderboard lines around
  the focused car, and a compact dump of every leaderboard, cars-on-track and radar line
  every thirty seconds.

Switching it off, or the app being detached, writes a final summary. The findings so far
are in ACEAppResearch's `research/in-game-findings.md`.

## Layout

- `capabilities/` — the shipped app, exactly what lands in
  `Saved Games\ACE\mods\uiresources\ACEUIAppLoader\capabilities\`:
  `app.json` (version, styles, scripts), `capabilities.js`, `capabilities.css`.
- `tests/test_app.py` — runs the loader's shared test kit (`appkit.py`): app.json,
  the project's JavaScript style rules, the Cohtml rules, class/stylesheet
  agreement, and `tests/harness.html` in a headless browser.
- `dev/preview.html` — the app outside the game (most features read "yes" in a real
  browser; the in-game run is the one that matters).

## Install

It ships inside the loader's package, so building and installing the loader
installs it:

```
python tools/run_tests.py                    # this app's suite is part of the run
python tools/build_loader.py --install
```

To work on it, install it loose as well: the installed copy wins over the bundled
one until it is removed again, and then a re-run of the install plus a HUD reload
in game (Escape, resume) is the whole edit loop.

```
python tools/install_app.py apps/capabilities/capabilities
python tools/install_app.py --remove capabilities
```

## Tests

```
python -m unittest discover -s tests -v
```
