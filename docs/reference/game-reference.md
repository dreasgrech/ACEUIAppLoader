# game reference

`ACEUIAppLoader.game` asks the game something. In loader releases after 0.29.1. Source: `src/ACEUIAppLoader.game.js`.

Start with [Asking the game](../guides/asking-the-game.md), and read its warning about payloads first: the loader knows nothing of the game's protocol.

| Name | What it does |
| --- | --- |
| `request(name, payload, options)` | sends a command; a promise of the game's answer |
| `send(name, payload)` | sends a command that has no answer |
| `ok(answer)` | whether the answer means it worked |
| `responseName(name)` | the name the answer to `name` comes under by the game's rule |
| `available()` | whether this page has an engine to ask |
| `pending()` | how many requests are out or waiting their turn |
| `DEFAULT_TIMEOUT_MS` | the time limit when none is given |
| `MAX_TIMEOUT_MS` | the longest time limit a caller may ask for |

## Options of `request`

`{ timeoutMs, response, resend }`. See [Asking the game](../guides/asking-the-game.md#options-of-request).

## What `request` promises

- It waits for the engine before it sends.
- It fails with an Error carrying a `code` when its time limit runs out.
- It takes its listener off on every path.
- It lets only one of its requests with a given answer name be out at a time.

The reasons are in [How requests are kept apart](../guides/how-requests-are-kept-apart.md).

## See also

- [The library at a glance](the-library-at-a-glance.md)
