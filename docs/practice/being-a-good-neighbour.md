# Being a good neighbour

A player runs your app beside a dozen others, on a page that belongs to the game. These habits keep one app from spoiling the rest.

## Clean up after yourself

Use `me.mount(attach, detach)`, and make `detach` undo everything `attach` did.

| In `attach` you | In `detach` you |
| --- | --- |
| added a listener | remove it: a bag from `ACEUIAppLoader.dom.listeners()` does it in one call |
| started a loop or a timer | stop it |
| took the keyboard | release it |
| opened a window or a dialog | close it |
| registered in `ACEUIAppLoader.shared` | unregister |
| hooked one of the game's menus | call the unhook |

The HUD page is loaded again on every pause and resume, and the player can switch your app off at any moment. Something left behind is left behind many times.

## Keep to your own names

Everything on the page is shared.

- **Folder name:** a prefix of your own. See [Naming your app](../getting-started/naming-your-app.md).
- **CSS classes:** start each with your app's name. `.myapp-row`, never `.row`.
- **Element ids:** the same. Never one of the game's own, such as `btnBack`.
- **Storage keys:** start each with your app's name. `me.storageKey` and `me.remember` do it for you.
- **Globals:** one at most, named after your app. Share with other apps through `ACEUIAppLoader.shared`. See [Scope and names](scope-and-names.md).

## Do not take what is the player's

- **Keys:** make every hotkey an option, unset or unusual by default. The player has bound their keyboard to the car.
- **The keyboard:** take it only while they type, and always give it back.
- **The mouse:** a right-click belongs to the options window, unless your app says otherwise.
- **The screen:** start small, and let them drag it. Remember where they put it.

## Never break the page

- **Wrap other people's code.** A callback you were given runs inside `ACEUIAppLoader.safely`.
- **Check before you reach.** The game's objects are not always there: `window.ModelCurrentCar && ...`.
- **Find the game's elements by name, and do nothing when they are gone.** A game update can move anything.
- **Never subclass or replace one of the game's own components.**
- **Take your root out of the game's row.** Give it `position: absolute` or `fixed` in your stylesheet, or it pushes the game's page aside. See [Where an app's root stands](../internals/where-an-apps-root-stands.md).

## Be careful with the game itself

- **A wrong command can crash the game.** Send only what you have seen work. See [Asking the game](../guides/asking-the-game.md).
- **Never request a folder.** `fetch("ACEUIAppLoader/")` crashes the game.
- **Write to the game's storage rarely.** Every save sends the whole file.

## Work with older loaders

A player may have an older loader than you. Check a part is there before you use it:

```js
if (ACEUIAppLoader.dialog) { ask(); } else { justDoIt(); }
```

## Tell the player the truth

- **Give your app a `title`, a `version` and an `author`.**
- **Log under your own name,** with `me.log`, so a log shows whose line it is.
- **Say what failed.** A line in the log beats a panel that stays empty.

## See also

- [Keeping an app fast](keeping-an-app-fast.md)
- [How we write our code](how-we-write-our-code.md)
- [The app lifecycle](../getting-started/the-app-lifecycle.md)
