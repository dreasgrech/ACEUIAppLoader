# Keeping the loader's name free

Please do not put your own object under the name `window.ACEUIAppLoader`.

## What goes wrong

Some mods carry a small loader of their own, for players who do not have this one, and give it the same name so their app's code runs on either: `window.ACEUIAppLoader = { ... }`.

Anything that asks "is the loader here?" by that name then gets your object. Before 0.29.1 that included the loader itself: its copy on the HUD page saw the name taken and did not start. Every HUD app of every author was gone.

## What to do

**Put your own loader under your own name**, and let your app pick:

```js
const loader = window.ACEUIAppLoader || window.MyModLoader;
```

**To tell the real loader from anything else:**

```js
ACEUIAppLoader.BRAND === "dreasgrech/ACEUIAppLoader"       // loader 0.29.1 and later
```

For any release:

```js
typeof ACEUIAppLoader.VERSION === "string" && ACEUIAppLoader.loader && typeof ACEUIAppLoader.app === "function"
```

## What the loader does about it

From 0.29.1:

- **On the HUD it starts over such an object**, and says so in the log.
- **It keeps the name once it is on the page.** An assignment to `window.ACEUIAppLoader` does nothing.

In 0.29.1 itself such an assignment throws in a strict script, even `window.ACEUIAppLoader = window.ACEUIAppLoader || stub`. Later releases ignore it quietly in every script, and say so once in the log. Check before you assign.

## What it cannot do

It cannot help on the menus. There your `cohtml.js` is the only one the game loaded. The UI APPS tab and other authors' menu apps are missing for as long as your file wins.

## See also

- [If your mod installs or carries the loader](if-your-mod-installs-or-carries-the-loader.md)
- [Reading the log](reading-the-log.md)
