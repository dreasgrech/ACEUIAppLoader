# How requests are kept apart

What `game.request` does so that two requests do not get each other's answers, and where that protection ends.

## The problem

The game talks to its pages over one channel. A command goes out with `engine.trigger("OnUICommand", name, payload)`. The answer comes back as an engine event, by convention under the command's name with `Request` turned into `Response`.

An answer carries no mark of which question it belongs to. Every listener for a name hears every answer of that name. Measured in the game: asked twice, two listeners each heard both answers.

## What `request` does about it

- **One request of an answer's name is out at a time.** A second one with the same answer name is sent only once the first has ended, so each gets its own answer.
- **Requests with other names are not held up.**
- **After a late or doubled answer, the name is kept quiet for about a second.** That happens when a request ran out of time, or asked twice. A late answer is then not taken for the next request's.
- **Its listener always comes off**, a turn after the answer. A listener left behind would hear the next answer of its name.

Taking a listener off while the engine is still handing the answer round can make the engine skip the listener next to it, which may be the game's own. That is why it waits a turn.

## Where the protection ends

It holds among requests made with `game.request`, and no further.

The game's own page, an app with its own helper, or `game.send` can ask the same question at the same moment. That answer is heard here too, and nothing can tell the two apart.

For a question that changes nothing, `resend: true` is the remedy when an answer is lost that way.

## The time limit

- **It is counted from the call**: 4 seconds unless `timeoutMs` says otherwise, a minute at most.
- **It covers everything**: waiting for the engine, waiting behind another request, and the answer itself.
- **The promise is settled within that time and a tenth of a second more.**
- **A request still waiting its turn when the time runs out fails as `not-sent`.** The command never went out.

The game answers in 3 to 4 ms when it answers.

## `resend`

`resend: true` asks a second time when half the time limit has gone by, if the question is out by then and unanswered. It asks once more, never twice more.

## Your payload

- **It is copied when you call**, one level deep, with `__Type` set on the copy.
- **Your object is not changed.** Giving its fields other values afterwards changes nothing that is sent.
- **What a field holds is not copied.** Leave a list or an object inside it alone until the answer is in.

## `game.send`

`game.send(name, payload)` is for a command with no answer. It returns whether there was an engine to hand the command to, waits for the engine like `request`, and stands in no line.

## See also

- [Asking the game](asking-the-game.md)
- [game reference](../reference/game-reference.md)
