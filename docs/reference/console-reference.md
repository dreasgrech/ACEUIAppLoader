# console reference

`ACEUIAppLoader.console` keeps what the page logged, so a tool can show it. Source: `src/ACEUIAppLoader.console.js`.

The Dev Console's log view is built on it. Use it for a tool of your own that shows errors or log lines in the game.

## What it does

- **It hooks `console.log`, `info`, `debug`, `warn`, `error`, `trace`, `dir` and `table`**, and `assert` when its condition is false, before the game's own script runs. The originals are still called.
- **It keeps the last 500 entries.**
- **It captures uncaught errors and unhandled rejections**, as `error` entries.
- **It survives the HUD reload.** The last 200 are kept across it, so the lines you pressed Escape to go and read are still there.

## Calls

| Call | What it does |
| --- | --- |
| `entries()` | the kept entries, oldest first. It is the buffer itself: read it, do not change it |
| `subscribe(fn)` | calls `fn(entry)` for each new entry; returns a function that stops it |
| `capture(level, text)` | adds an entry without calling `console`: it is kept, and not written to the game's log |
| `clear()` | empties the buffer, and what is kept across a reload |
| `format(value)` | any value as the short text the buffer would keep for it |
| `carriedCount()` | how many of the entries came from before the reload |
| `save()` | writes what is kept across a reload now |
| `listenerCount()` | how many are subscribed |

| Value | What it is |
| --- | --- |
| `LEVELS` | the levels an entry can have: the eight hooked method names |
| `MAX_ENTRIES` | how many entries are kept: 500 |
| `CARRY_MAX` | how many survive a reload: 200 |

## An entry

`{ seq, t, level, text, carried }`

| Field | What it is |
| --- | --- |
| `seq` | a number that goes up by one with each entry |
| `t` | when, in milliseconds as `Date.now()` gives them |
| `level` | which method logged it: `"log"`, `"warn"`, `"error"` and so on |
| `text` | what was logged, as one text of at most 400 characters |
| `carried` | `true` on an entry from before the reload |

## A simple example

Show the latest error on your own panel.

```js
const attach = function (root) {
    const state = { stop: null };

    state.stop = ACEUIAppLoader.console.subscribe(function (entry) {
        if (entry.level === "error") { root.textContent = "Last error: " + entry.text; }
    });

    return state;
};

const detach = function (state) {
    state.stop();
};
```

## An advanced example

A small viewer for warnings and errors: what is already there, each new one, a line of its own, and a value as text.

```js
const log = ACEUIAppLoader.console;
const SHOWN = ["warn", "error"];
const KEEP = 50;

const line = function (entry) {
    return (entry.carried ? "(before the reload) " : "") + "[" + entry.level + "] " + entry.text;
};
const wanted = function (entry) { return SHOWN.indexOf(entry.level) >= 0; };

// what is there already, the lines from before the HUD reload included
const lines = log.entries().filter(wanted).map(line);

// and each new one as it arrives
const stop = log.subscribe(function (entry) {
    if (!wanted(entry)) { return; }

    lines.push(line(entry));

    if (lines.length > KEEP) { lines.shift(); }

    render(lines);
});

// a line of the tool's own: kept in the buffer, not written to the game's log
log.capture("info", "viewer opened with " + log.carriedCount() + " line(s) from before the reload");

// any value as the buffer would write it: short, and it never throws
const summary = log.format({ lap: 3, sectors: [31.2, 40.1, 28.8] });

// before doing something that reloads the page: keep the tail now
log.save();
```

Call `stop()` in `detach`.

## Good to know

- **Do not log inside a listener.** The line is kept, but no listener is told of it: that is what stops a listener that logs from calling itself for ever.
- **A listener that throws stops nobody else.** The failure is logged.
- **Ordinary logging is saved on a timer;** an error sooner. `save()` writes at once.

## See also

- [The library at a glance](the-library-at-a-glance.md)
