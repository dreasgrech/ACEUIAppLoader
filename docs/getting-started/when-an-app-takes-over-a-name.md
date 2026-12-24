# When an app takes over a name

Say who made your app, and the loader tells the player when somebody else's app arrives under the same name.

> [!WARNING]
> **Not released yet.** This page describes loader 0.31.0, which is not out. The latest release, 0.30.0, does not have this.

## Add your name

One line in `app.json`:

```json
{ "title": "Lap Timer", "author": "Alice", "version": "1.0.0", "scripts": ["laptimer.js"] }
```

For a [pack](a-pack-of-apps.md), once in the pack's file. It counts for every listed app that names no author of its own:

```json
{ "title": "RingMate", "author": "Ring Maker", "apps": ["ringmate-laps", "ringmate-tyres"] }
```

Older loaders ignore the line, so it is safe to add today.

## What the player sees

![A notification headed UI APPS: "Lap Timer" by Alice has replaced "Lap Timer Pro" by Bob. Saved options may not fit.](../images/name-notice.jpg)

One notification, the first time a different author's app loads under a name. It stays for fifteen seconds. From then on the app's row on the UI APPS tab says what it replaced, in the hint bar.

Nothing is blocked. The new app runs, and it reads what the old one saved: its switch, its position, its options.

## When the loader speaks

The loader remembers the title and author it last saw under each name.

| Remembered | Now | The player is told |
| --- | --- | --- |
| nothing | anything | no |
| author A | author A | no |
| author A | author B | yes |
| author A | no author, same title | no |
| author A | no author, another title | yes |
| no author | author B | no |
| no author | no author, another title | no: a line in the log only |

## Why you should add the line

Two apps that name no author cannot be told apart from one app that was renamed. So the loader stays quiet about them. Your players are only warned about a clash with your app if your app says who made it.

## Rules

- **Write it the same way every time.** Authors are compared ignoring case and spaces. "KS" and "KSilvagnoli" are two authors.
- **One line of text,** 60 characters at most. Anything else counts as no author.
- **An older version without the line is still you.** The loader keeps the author it knew while the title stays the same.
- **It is a courtesy, not a lock.** Anybody can write any name. It tells players about accidents; it does not stop copying.

## Read it from code

```js
const was = ACEUIAppLoader.names && ACEUIAppLoader.names.replaced("laptimer");

if (was) { me.log("this install had " + was.title + " by " + (was.author || "nobody named") + " before"); }
```

`replaced(name)` answers `{ title, author, certain }`, or `null`. `certain` is `false` where neither app named an author.

## See also

- [Naming your app](naming-your-app.md)
- [The app.json file](app-json.md)
- [A pack of apps](a-pack-of-apps.md)
