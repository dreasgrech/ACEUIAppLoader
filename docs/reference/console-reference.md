# console reference

`ACEUIAppLoader.console` keeps what the page logged, so a tool can show it. Source: `src/ACEUIAppLoader.console.js`.

## What it does

- **It hooks `console.log`, `info`, `debug`, `warn`, `error`, `trace`, `dir` and `table`**, and `assert` when its condition is false, before the game's own script runs. The originals are still called, and nothing is echoed.
- **It keeps the last 500 entries**, each as `{seq, t, level, text}`.
- **It captures uncaught errors and unhandled rejections.**
- **It survives the HUD reload.** The tail is mirrored to `localStorage` and restored on load, so the lines you pressed Escape to go and read are still there.

## Calls

| Call | What it does |
| --- | --- |
| `entries()` | the kept entries |
| `subscribe(fn)` | calls `fn` for each new entry |
| `capture(level, text)` | adds an entry by hand |
| `clear()` | empties the buffer |
| `format(value)` | a value as the text the buffer would keep |
| `carriedCount()` | how many entries were restored from before the reload |
| `save()` | writes the mirror at once |

## Good to know

- **Restored entries are marked `carried`.**
- **Ordinary logging saves the mirror on a timer.** `save()` writes immediately.
- **It makes its own `localStorage` calls and does not use `persist`.** It loads straight after `core`, on purpose, so that it catches what every later part logs.

## See also

- [The library at a glance](the-library-at-a-glance.md)
