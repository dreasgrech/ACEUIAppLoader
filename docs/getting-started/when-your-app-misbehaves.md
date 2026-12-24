# When your app misbehaves

The app shows, and something about it is wrong. Find what you see below. If nothing shows at all, start with [Trying your app](trying-your-app.md).

## It looks wrong

| What you see | The likely cause | Read |
| --- | --- | --- |
| a layout that is fine in a browser and wrong here | the game's engine is not a browser | [What this engine does not do](../existing-mods/what-this-engine-does-not-do.md) |
| a panel drawn under the game's menu | no `z-index` on a menu page | [The menu pages](../menus/the-menu-pages.md) |
| a child wider than its panel | a box's width includes its padding here | [What this engine does not do](../existing-mods/what-this-engine-does-not-do.md) |
| another app's look changed by yours | class names without your prefix | [What this engine does not do](../existing-mods/what-this-engine-does-not-do.md) |

## It forgets, or doubles up

| What you see | The likely cause | Read |
| --- | --- | --- |
| everything reset after pause and resume | the HUD page is loaded again each time | [Being a good neighbour](../practice/being-a-good-neighbour.md) |
| two of everything after switching off and on | `detach` left what `attach` built | [A complete app, step by step](../example/a-complete-app-step-by-step.md) |
| the app still working while switched off | it starts itself; use `me.mount` | [The app lifecycle](the-app-lifecycle.md) |
| another app's position and settings on a new install | two apps under one name | [Naming your app](naming-your-app.md) |

## It is in the wrong place, or missing

| What you see | The likely cause | Read |
| --- | --- | --- |
| shown in free roam and not in a race, or the reverse | its place is set for one HUD | [Apps on the racing and free roam HUDs](../surfaces/apps-on-the-racing-and-free-roam-huds.md) |
| in the car and not on a menu | the menu page is not in `pages` | [The app.json file](app-json.md) |
| a notification that never appears | its priority is below the player's filter | [Kinds of notification](../guides/kinds-of-notification.md) |
| not outlined when pointed at in the drawer | the drawer cannot tell which elements are yours | [Highlighting your app from the drawer](../surfaces/highlighting-your-app-from-the-drawer.md) |

## The keys and the pad go to the wrong place

| What you see | The likely cause | Read |
| --- | --- | --- |
| typing in your text box drives the car | the keyboard was not taken | [Taking the keyboard](../guides/taking-the-keyboard.md) |
| Escape closes your screen and the game goes back too | Back was not taken | [Joining the game's navigation](../guides/joining-the-games-navigation.md) |
| Start pauses the car while your screen is open | the game still gets Menu | [Working with a controller](../guides/working-with-a-controller.md) |
| your hotkey also does something in the game | a key the player has bound | [Setting types](../surfaces/setting-types.md) |

## The game slows down, floods its log, or stops

| What you see | The likely cause | Read |
| --- | --- | --- |
| a lower frame rate with the app on | writing to the page every frame | [Keeping an app fast](../practice/keeping-an-app-fast.md) |
| the log filling with one warning | `text-transform` in your stylesheet | [What this engine does not do](../existing-mods/what-this-engine-does-not-do.md) |
| the game freezing or closing after a while | SVG rebuilt every frame | [Keeping an app fast](../practice/keeping-an-app-fast.md) |
| a crash when a command is sent | the game was sent something it does not expect | [Asking the game](../guides/asking-the-game.md) |

## See also

- [Trying your app](trying-your-app.md): reading the log
- [The Dev Console](../tools/the-dev-console.md): a line of JavaScript against the live page
- [The UI Profiler](../tools/the-ui-profiler.md): what each app costs
- [When something is not right](../players/when-something-is-not-right.md): the players' page
