# Where an app's root stands

> [!WARNING]
> **Not released yet.** The log lines and probe rows on this page come with loader 0.31.0. The layout it describes is the game's and holds for every loader.

An app's root is not alone on the page. It stands in a row with the game's own page, and what it does there moves the game.

## The row

Every page of the game has one container, `.absolutecenter`. The game lays its children out in a row, centred (`display: flex; justify-content: center`).

- **The game's page is one child:** `ks-page-settings`, `ks-hud` and the like.
- **Every app's root is another.** The loader appends `<div id="yourapp" data-app="yourapp">` to the same container.

A root with nothing in it takes no room. A root with something in it takes room, and the game's page gives way by half its width, unless the root is out of the row.

## What takes a root out of the row

The app's own stylesheet: `position: absolute` or `position: fixed` on the root. The loader sets no position itself, and must not start to: an inline style would win over the styles of apps that exist.

So an app is harmless only once its stylesheet is at work. Before that, whatever it has drawn stands in the row.

## What went wrong once

On 2026-12-28 a player's recording showed every menu jump 94 px to the left for five frames and back. Faster loading ran each app's script in the frame its stylesheet was asked for. The app drew, unstyled, in the row.

Loaded one after another, the stylesheet is asked for a frame earlier and is there in time. Nothing guarantees it: with a stylesheet 150 ms late, the tests show the same push.

## Rules for changing the loader

- **A script never runs before its app's stylesheet is at work.** Faster loading puts the stylesheets on the page first and waits for them, 400 ms at most.
- **The order of stylesheets is part of the page.** Of two rules of the same weight the later wins. A stylesheet put ahead is added again at its app's turn when an earlier app has added a style since.
- **Nothing of the loader's own stands in the row.** The drawer, the options window and the notice are `fixed` or `absolute` by inline style.
- **Compare what is on the screen, frame by frame.** Comparing what apps log did not show this.

## How it is watched

| Where | What it says |
| --- | --- |
| The log, three seconds after the apps | `the game's page moved N px sideways and N px up or down` |
| The log, same moment | `[layout] N app(s) take room beside the game's page`, with names and sizes |
| The `[together]` line | how many stylesheets were put ahead, and how long they took |
| Capabilities Probe | three rows: what stands in the row, a block put there on purpose, a stylesheet's timing |
| `tests/test_together_random.py` | made-up apps that draw as they load; the page must not move |
| `tools/compare_loads.py` | flags loads where the page moved more with faster loading |

## See also

- [Your first app](../getting-started/your-first-app.md)
- [Being a good neighbour](../practice/being-a-good-neighbour.md)
- [Reading the log](../existing-mods/reading-the-log.md)
