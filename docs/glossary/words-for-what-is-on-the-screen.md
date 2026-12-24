# Words for what is on the screen

Part of the [Glossary](glossary.md).

## The game's side

- **Page.** One of the nineteen web pages the game's interface is made of, such as `hud.html` or `menu.html`. Moving to another page loads it afresh, and every app starts again there.
- **Part.** What a page is showing at the moment. One page can show several: `multiplayer.html` shows the server list or the special events. Its name is in `ModelMenuState.path`.
- **Screen.** What the player sees and would name: "the paint shop", "the server list". A screen is a page, or one part of a page. It is a word for people, not a name in code.
- **Component.** A building block of the game's interface, an element whose name starts `ks-`. A page is built from an outer component and often an inner one.
- **Session.** The time at a track, from loading in to leaving. Its pages are the HUD, the session menus, the replay and the name plates.
- **HUD.** The page shown while you drive, `hud.html`. Most apps live here. It is loaded again every time you come back from the pause menu.
- **Widget.** One piece of the game's HUD: the map, the tyres, the delta. Also an app's own element that is drawn outside a panel, which the app can name so the drawer can outline it.
- **Hint bar.** The game's strip of controls along the bottom of a menu screen: Back, Confirm and the rest.
- **Dialog.** The game's box in the middle of the screen that asks a question and waits for a button.
- **Notification.** The game's short message that slides in and goes away alone.

## The loader's side

- **Drawer.** The loader's list of apps on the HUD. It slides in from the right edge and has one row for each app.
- **Row.** One app's line in the drawer or on the UI APPS tab: its name, its switch and its OPTIONS button.
- **UI APPS tab.** The tab the loader adds to the game's Settings. It does on the menus what the drawer does in the car.
- **Panel.** An app's own box on the HUD. The player can drag it, and the loader remembers where it was left.
- **Window.** A box the loader makes for an app, with a title bar and a close button. It can stay open across a reload of the HUD.
- **Options.** What the player opens with OPTIONS on an app's row: a window holding that app's settings.
- **Setting.** One value in an app's options: a switch, a slider, a choice.
- **Red strip.** The loader's notice across the top of the HUD when the game has had a bigger update than the loader was built for.

## See also

- [The game's pages](../menus/the-games-pages.md)
- [The app drawer](../surfaces/the-app-drawer.md)
- [Windows](../surfaces/windows.md)
- [Kinds of dialog](../guides/kinds-of-dialog.md)
