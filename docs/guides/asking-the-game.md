# Asking the game

Send the game a command and get its answer as a promise, with a time limit.

```js
ACEUIAppLoader.game.request("GameModeSelectionClientRequestTrackList", { mode: "ClientCommandsMode_SINGLEPLAYER" }, { resend: true })
    .then(function (answer) {
        if (!ACEUIAppLoader.game.ok(answer)) { me.log("the game said " + answer.response); return; }
        // answer.tracks ...
    })
    .catch(function (error) { me.log("no track list (" + error.code + "): " + error.message); });
```

Available in loader releases after 0.29.1.

## Read this first: a wrong payload crashes the game

The loader does not know the game's commands. Three rules other authors learned the hard way:

- **A field of the wrong type crashes the game.** Not an error: a crash. Send only fields whose type you know.
- **Enums go as their full name in text**: `"ClientCommandsMode_SINGLEPLAYER"`, not `0`. A nested message carries its own `__Type`.
- **Give values back as the game gave them.** Its big numbers arrive as `BigInt`. A list the game handed you goes back unchanged, not rebuilt.

## The calls

| Call | What it does |
| --- | --- |
| `game.request(name, payload, options)` | sends a command; a promise of the game's answer |
| `game.send(name, payload)` | sends a command that has no answer |
| `game.ok(answer)` | whether the answer means it worked |
| `game.available()` | whether this page has an engine to ask |

## Options of `request`

| Option | What it does | Default |
| --- | --- | --- |
| `timeoutMs` | the time limit, from the call | 4 seconds, a minute at most |
| `response` | the answer's name, when it does not follow the rule | the command's name with `Request` turned into `Response` |
| `resend` | `true` asks a second time at half the time limit | off |

- **Use `resend` only for a question that changes nothing**, such as a list. A command that sets or starts something must never be sent twice.
- **`response` is for the game's exceptions.** `CarCustomizationRequestGoToGarage` is answered by `CarCustomizationResponseToGarage`.

## When it fails

The promise fails with an Error. Go by `error.code`, not the message.

| Code | What happened |
| --- | --- |
| `timeout` | the command was sent and no answer came in time |
| `not-sent` | the command was not sent: the time ran out first |
| `no-engine` | this page has no engine |
| `bad-name` | no command name, or the answer's name cannot be told from it |
| `engine` | the engine threw |

## Did it work?

`game.ok(answer)` reads the answer's `response` field. Text that ends in `OK` counts (`ClientCommandsResponse_OK`, `RESPONSEOK`, plain `OK`), and so does the number `0`.

- An answer with no `response` field counts as one that worked, since it came.
- A few answers keep their verdict under another name and spell it differently, such as `ConnectToServerResult_Success`. Compare those yourself.

## When to use the game's own managers instead

`GAMEMODESELECTION.save()`, `VEHICLES.setCurrent()` and `ksUI.request` are still the right call where the game's own screen has to stay in step with what you changed. A raw command does not update them. They have no time limit of their own.

## See also

- [How requests are kept apart](how-requests-are-kept-apart.md): what `request` does about answers that cannot be told apart
- [game reference](../reference/game-reference.md)
