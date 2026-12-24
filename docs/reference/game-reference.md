# game reference

`ACEUIAppLoader.game` asks the game something. Needs loader 0.30.0 or newer. Source: `src/ACEUIAppLoader.game.js`.

Start with [Asking the game](../guides/asking-the-game.md), and read its warning about payloads first: the loader knows nothing of the game's commands, and a wrong payload can crash the game.

## Calls

| Call | What it does |
| --- | --- |
| `request(name, payload, options)` | sends a command; a promise of the game's answer |
| `send(name, payload)` | sends a command that has no answer; `true` when there was an engine to hand it to |
| `ok(answer)` | whether the answer means it worked |
| `responseName(name)` | the name the answer to `name` comes under by the game's rule |
| `available()` | whether this page has an engine to ask |
| `pending()` | how many requests are out or waiting their turn |
| `DEFAULT_TIMEOUT_MS` | the time limit when none is given: four seconds |
| `MAX_TIMEOUT_MS` | the longest time limit a caller may ask for: a minute |

## Options of `request`

| Option | Default | What it does |
| --- | --- | --- |
| `timeoutMs` | 4000 | the time limit, counted from the call |
| `response` | by the rule | the answer's name, when it is not the command's with `Request` turned into `Response` |
| `resend` | off | `true` asks a second time at half the time limit. Only for a question that changes nothing |

## When `request` fails

The promise fails with an Error. Go by `error.code`.

| Code | What happened |
| --- | --- |
| `timeout` | the command was sent and no answer came in time |
| `not-sent` | the command was not sent: the time ran out first |
| `no-engine` | this page has no engine |
| `bad-name` | no command name, or the answer's name cannot be told from it |
| `engine` | the engine threw |

## What `request` promises

- It waits for the engine before it sends.
- It takes its listener off on every path.
- It lets only one of its requests with a given answer name be out at a time.

The reasons are in [How requests are kept apart](../guides/how-requests-are-kept-apart.md).

## A simple example

Ask for the game's list of video presets, and say what came back.

```js
ACEUIAppLoader.game.request("SettingsRequestVideoPresetList")
    .then(function (answer) {
        me.log("the game answered with: " + Object.keys(answer).join(", "));
    })
    .catch(function (error) {
        me.log("no answer (" + error.code + ")");
    });
```

## An advanced example

One helper for every question, which never throws and always says whether it worked and why not.

```js
const game = ACEUIAppLoader.game;

const ask = function (name, payload, options) {
    if (!game.available()) { return Promise.resolve({ ok: false, why: "no-engine" }); }

    return game.request(name, payload, options).then(function (answer) {
        // the game answered: but did it say yes?
        return game.ok(answer)
            ? { ok: true, answer: answer }
            : { ok: false, answer: answer, why: "the game said " + answer.response };
    }, function (error) {
        return { ok: false, why: error.code };          // "timeout", "not-sent", "bad-name", "engine"
    });
};

// a question that changes nothing may be asked twice: resend, with a shorter limit
const presets = ask("SettingsRequestVideoPresetList", {}, { resend: true, timeoutMs: 3000 });

// by the rule, this is the name the answer comes under
const answerName = game.responseName("SettingsRequestVideoPresetList");     // "SettingsResponseVideoPresetList"

// an answer whose name does not follow the rule: say what it is
const goToGarage = function () {
    return ask("CarCustomizationRequestGoToGarage", {}, { response: "CarCustomizationResponseToGarage" });
};

// a command with no answer at all
const tell = function (name, payload) {
    return game.send(name, payload);                    // true when there was an engine to hand it to
};

// before leaving a screen: is anything still out?
const busy = function () { return game.pending() > 0; };
```

## See also

- [Asking the game](../guides/asking-the-game.md)
- [How requests are kept apart](../guides/how-requests-are-kept-apart.md)
- [The library at a glance](the-library-at-a-glance.md)
