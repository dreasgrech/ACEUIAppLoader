# Changelog

## Unreleased

### Game widgets

- One of the game's own widgets can be dragged across an app: the game used to drop it the moment the pointer touched one.
- A game widget's drag no longer stops at the left or top of the screen, in the corners, or in the strips above and below the game's HUD: it goes on while the button is held.

### Apps

- An app comes to the front of the other apps when it is pressed, as a window does; the last four pressed keep their order. Apps stay under the game's layered widgets (MFD, chat, warnings).
- A part inside an app that has its own `z-index` no longer shows through a neighbouring app once an app has been pressed.
- The game's own apps (speedometer, tyres, radar...) come to the front when pressed as well, in one order with yours; the drawer's new switch "The game's apps come to the front when pressed" turns that off. `loader.raisedWidgets()`, `drawer.raiseGameOn()`.
- The order is kept between sessions, separately for the racing HUD and the free-roam HUD. `loader.restoreRaised()`.
- `"raise": false` in `app.json` turns this off for an app; a root with a `z-index` of its own is left alone. `loader.raise(name)` and `loader.raised()`.

### Panels

- A panel's drag no longer stops when the pointer reaches the left or top edge of the screen with the button still held.

### Capabilities Probe

- New row "a game widget dragged across an app": each drag of one of the game's widgets is logged with how it ended and what the pointer was on.
- While a button is held, what the page is sent at the screen's edge is logged: a release, a leave, lost focus, moves after a silence, and what follows a release there.
- New group "Layers": what is drawn over what (document order, z-index, what keeps a root's inner layers in), the page's app roots and who covers whom, and what an element keeps when it is moved.
- Layers: what an inline style reads as unset, written and cleared, and what the loader goes by when it raises an app.
- Layers: the game's own widgets and their layers, what the game does to one while it is pressed, and whether a layer written on one is taken (tried for a moment, then taken off).
- New row "an element contains itself".

## 0.31.0 — 2026-12-29

### App drawer

- App drawer: a pack's apps are listed under the pack's title, which folds them away; the apps of no pack stay where they were.
- App drawer: the game's own HUD widgets are listed under GAME APPS, each a switch; they are the game's own switches, as in its Settings. "List the game's own apps" in the drawer's options turns the group off. They are listed by name.
- App drawer: the game's apps are read from the game's own Settings list, so one the game adds is listed by itself; which HUD this is comes from the HUD's own storage.
- App drawer: the developer tools are listed under a title of their own, always the last of the list. The switch at the drawer's foot is now "Show developer apps" in the drawer's options; the choice is kept where it was.
- App drawer: after a pause, the drawer comes back open when its own options were open; the red zone shows only while the pointer is on a setting that concerns it. `settings.pointed(app)` says which setting the pointer is on.
- App drawer: the red highlight is drawn above what it highlights, whatever layer that is on; on the Dev Console only its edge showed.
- App drawer: every part has a class name and says its state in attributes (`drawer.PART`, `drawer.ATTR`); its look is unchanged.
- `drawer.theme(values)` and `resetTheme()` give the drawer colours and a font of one's own; `drawer.onRow(fn)` is told of every row. Only the drawer changes.
- `drawer.gameAppOn`, `setGameApp`, `toggleGameApp`, `gameApps`, `GAME_APPS`.
- On the HUD a panel can be dragged to the top and the bottom of the screen; it stopped at the game's container, 2 rem short of each.

### UI APPS tab

- UI APPS tab: a pack's apps stand together under the pack's title.
- UI APPS tab: the slider now runs OFF, RACING ONLY, FREE ROAM ONLY, ON, so a full slider means shown everywhere; saved choices are unchanged.

### Loading apps

- Faster loading, an experiment that is off unless switched on: the apps' scripts are added a few at a time, in the same order, so a slow page does not load them one frame at a time. "Load apps faster (experimental)" on the UI APPS tab and in the drawer's options; `loader.setTogether(on, n)`. It switches itself off when anything is out of step.
- An app whose script the game refuses whole, such as one declaring a name another app already declared, now says so: "did not start" on its row, with the cause. Before, it counted as loaded and showed nothing.
- Any script error while an app loads is written to the log with the app, the file and the line; an app that ran in part stays loaded as before.
- The log says how long the apps took to load on a page: the total, the frames it took and the five slowest. `loader.timing` has every app's.
- The log says, three seconds after the apps loaded, how far the game's own page moved meanwhile, and names every app whose root takes room beside it (`[layout]`); `loader.rootsInRow()` lists them.

### For app authors

- `nav.section`: `takeOver: true` keeps the game from acting on any menu control while the app's screen shows; Back and Menu still reach the game unless the app takes them. New `onAction`, `takenOver()`, `nav.takingOver()`.
- `nav.section`: while the game's own button has hidden the UI, Back brings the UI back and no section's `onCancel` is asked.
- `app.json`: optional `author` (also in a pack's file, for its apps). The loader remembers who each name belonged to and tells the player once, with a notification and on the UI APPS tab, when a different author's app arrives under it. New `ACEUIAppLoader.names`.
- The release zip names, the package's path inside them and two log lines are now pinned by tests, for tools that install the loader.

### ACE UI Dev Console

- Dev Console 0.13.0: works on the game's menus, in front of everything; while you type there the menu keys are the console's.
- Dev Console: the lines you typed are kept across pages and pauses; a Background option sets how solid the panel is (default 90%).
- Dev Console: listed as "ACE UI Dev Console", as the other built-in tools are named; its name in code, `devconsole`, is unchanged.
- ACE UI Dev Console: Escape is the console's only while a box is really being typed in; with the console open the pause menu could not be left.

### Capabilities Probe

- Capabilities Probe 0.8.0: Ctrl+Shift+K switches the game's menu handling off for 12 seconds and logs what it heard.
- Capabilities Probe: Ctrl+Shift+1 to 5 on the main menu open the game's pages nothing else opens; Ctrl+Shift+B comes back.
- Capabilities Probe: Ctrl+Shift+J opens a test screen that takes the menu actions over.
- Capabilities Probe: on the game's menu pages it logs what each page is made of and offers.
- Capabilities Probe: two rows for the game's own HUD widgets: what is there to switch, and one switched off and on.
- Capabilities Probe: a row that reads the game's Settings list of HUD apps and holds it against the drawer's.
- Capabilities Probe: a row for whether a stylesheet rule wins over an inline style, and Ctrl+Shift+G to switch the game's speedometer off and on as its Settings does.
- Capabilities Probe: a row for what the page is told when a script is refused or throws.
- Capabilities Probe: a row that times four ways of loading scripts, with a fixture that is in no package.
- Capabilities Probe: a second row for scripts of very different sizes added together, the place of their load events, a missing file, and the real apps' scripts asked for at once.
- Capabilities Probe: a third row for a script that throws and one that is refused inside a batch, what each script sees as its own address, and forty added at once.
- Capabilities Probe: rows for what stands beside the game's page, for a block put there on purpose (Re-run only), and for when a stylesheet added by a script is at work.
- Capabilities Probe: the rows that make script errors on purpose run only on Re-run, no longer every time the HUD comes back.

### Wiki

- Wiki: a complete app step by step, two pages of recipes, "When your app misbehaves", "After an update", "Working with a controller", "Which part do I need"; Home is a short landing page.
- Wiki: "Scope and names" (how apps' scripts share one page, and why to wrap them) and "Patterns we use", both tested.
- Wiki: a glossary of the words these pages use.

### Tests and tools

- Tests: made-up sets of apps are loaded one after another and with their scripts added together, and what comes of each is held side by side.
- Tests: three apps written to break faster loading on purpose (`apps/capabilities/dev/breaktest`, in no package): one that puts work off, one that needs it done, one that says what of the game is there when it starts.
- Tests: a release is refused while a wiki page still calls that release unreleased (`python tools/publish_wiki.py --unreleased` lists the marks).
- Tools: `sturdy_layout.py` looks for a release padding that also holds when the game's package changes and beside packages that replace game files, and `pair_check.py` compares the two downloads folder by folder. Measured for this game version: none beats the build's own, so none is recorded and the builds are unchanged.

## 0.30.0 — 2026-12-23

No breaking changes: no public name was removed or changed, and apps made for 0.28 and 0.29 work unchanged.

For players:

- The drawer and the loader's windows now sit under an open dialog (the game's confirmations and loading screen) instead of above it.
- Pointing at a row in the drawer also highlights an app that draws its own box, not only apps that use the loader's panel.
- An options window's title bar reads "<App> options", the word on the button that opens it; it read "<App> settings".
- When the game runs another version of the loader than the one installed, a strip at the foot of the HUD says so and what to do.

For app authors, new:

- A pack of apps: a folder whose `app.json` has an `apps` list loads the apps it names, so several apps need one marker file.
- A pack needs loader 0.30.0: on an older loader none of its apps load, so ship the per-app markers as well for now.
- `me.notify(text, options)` shows a line of text in the game's own notifications.
- `me.dialog(options)` asks a question in the game's own dialog and returns a promise of the answer.
- `me.dialog.watch(fn)` and `dialog.showing()` tell an app when any dialog opens or closes.
- `nav.section(owner, options)` puts an app's own screen into the game's pad and keyboard navigation: moves, Confirm, and Back to the app first.
- `game.request(name, payload)` asks the game something and returns a promise of its answer; `game.send` and `game.ok` with it.
- `dom.press(element)` presses one of the game's own controls from code.
- `persist.updateStore(key, change)` changes one key of the game's storage safely.
- `loader.packs` lists the packs found; an app's entry says which pack brought it.

For app authors, changed:

- `persist.writeStore` returns false, with nothing set, for a value that cannot be written out or has nothing to write; so `writeStore(key, undefined)` no longer empties a key: write `null`.
- An app with no `me.panel` that names no widgets is highlighted at its own root element, when the app made that its widget.
- An options window's id, its stored values and the `[settings]` log lines are unchanged by the new title.
- A `ready` callback that throws is logged with where it was thrown.
- The 15 s wait for an app file is counted in one-second steps, so a page that stood still uses up one step and not the whole wait.
- Changed log lines: the line for another mod's object under the loader's name no longer always ends with "the menus have no loader"; new `[persist] <key> NOT written to the game's storage`.

Fixed:

- A script in strict mode that assigns to `window.ACEUIAppLoader` no longer throws (0.29.1 made it throw); the assignment is ignored and logged once.

Docs and tools:

- The author docs are short pages now, published to the wiki by `tools/publish_wiki.py`.
- New pages: naming your app, a pack of apps, highlighting your app from the drawer, and one for mods that install the loader or carry a copy of it.
- UI Capabilities Probe 0.7.0: 25 new checks, and it listens for menu actions on the game's menu pages.
- Each release zip gives the package a file time of its own, so a mod that watches the `mods` folder by size and time sees a loader update.
- `tools/loader_version.py` says which loader a package or release zip is; `release.py` refuses a version that is already tagged.
- `check_ingame_log.py` reports a file that never answered, a silent script, a `ready` callback that threw, a taken name and a value not written to storage.
- Tests hold the library to the public names of 0.29.1 as well as 0.28.0.
- Fixed in the tools: `absorb_app.py` missed an unstaged change on the first line of a status; `validate_override.py` could count a neighbouring record as a win for a file nobody carried.

## 0.29.1 — 2026-12-19

- Fixed: the loader starts on the HUD when another mod has put its own object under the name `ACEUIAppLoader` (Paddock 1.0.4's own menu loader); before, no HUD app loaded.
- The log says when such an object was replaced, and when two versions of the loader are on one page (a copy of its files in another mod's package); `check_ingame_log.py` reports both.
- New: `ACEUIAppLoader.BRAND` tells the loader from anything else under its name; `loader.ways()` also gives `pageCopy` and `standIn`.
- Fixed: an app's `ready` callback that throws no longer stops the callbacks after it (the app drawer is built from one of them).
- An app file that never answers is given up on after 15 s, so the apps after it and the drawer still load; the app's other scripts are still loaded, and it counts as loaded if it registered its start.
- `window.ACEUIAppLoader` can no longer be assigned over by another script; the log says if it was replaced all the same.
- Faster page loads: every app's `app.json` is asked for at once instead of one per app in turn (measured with 17 apps: HUD 2.9 s to 2.4 s, main menu 0.86 s to 0.51 s); apps still start one after another, in the same order.
- Docs: `docs/existing-mods.md` asks mods with a loader of their own to use their own name for it, and says what to do when a package carries a copy of the loader's files.

## 0.29.0 — 2026-12-19

- Switching an app off in the drawer shuts its options window too (also `me.show(false)`); hiding developer apps shuts theirs.
- The game update warning switch is in the drawer's settings as well as on the UI APPS tab.
- New: a right-click on an app's row in the drawer opens and shuts its options.
- New: pointing at an app in the drawer tints its widgets on the HUD, and its options window when open; `widgets(fn)` on the app handle for apps that draw elsewhere. Can be switched off in the drawer's settings.
- Fixed: the UI APPS tab scrolls when the list is longer than the page.
- Tools: `check_with.py <other.kspkg>` says whether another mod's package and the loader compete for a file, and who wins.
- Docs: `docs/existing-mods.md`, making a mod that replaces the HUD page or `cohtml.js` work beside the loader.
- The log says which of the package's two files reached the HUD, and names other mods' scripts on the page.
- New: `options(open)` on the app handle: an OPTIONS button and right-click for an app with its own settings screen.
- New: `running()` on the app handle and `loader.running(name)`: is this app up right now, for apps that depend on each other.
- Fixed: a developer app's show/hide key no longer logs and saves on every press while developer apps are off.
- Profiler: default show/hide key is F11 (F9 is the game's walk-camera key).
- Fixed: an app whose start function returns nothing can now be switched off and on again.
- Tests: a contract page pins every loader call that apps by other authors use, so a loader change cannot break them unnoticed.

## 0.28.1 — 2026-12-18

For game `0.10.2+release.122`.

- Built for game 0.10.2: the red "built for 0.10.1" bar is gone.
- The red bar now shows only after a big game update (0.10 to 0.11), not after a small patch; a patch is noted on the UI APPS tab's version line instead.
- New option on the UI APPS tab, LOADER > Game update warning: switch the red bar off altogether.
- Dev console: `.fields` knows the 0.10.2 schemas.

## 0.28.0 — 2026-12-13

For game `0.10.1+release.112` (the free roam update).

### Game 0.10.1 (free roam update)
- Built for game `0.10.1+release.112`: the red "built for 0.9.1" bar is gone.
- The HUD page carries the game's new driver nameplates again; 0.27.0 served the old 0.9.1 page without them.
- The UI APPS tab sits after both new HUD tabs (RACING, FREEROAM) instead of between them.
- Dev console: `.fields` knows the 0.10.1 schemas.

### Changing the game's menus
- New `ACEUIAppLoader.pages`: apps can change the stock menus on any page, not only the HUD. See docs/pages.md.
- `after(tag, method, fn)` runs after a stock component's method, at once on what is drawn and on every later draw.
- A hook that throws is switched off for the page and logged with its owner.
- `button`, `slider`, `toggle` and `tooltip` build stock controls that the controller and keyboard can reach.
- `settingsSection` adds an app's section to a shared "UI APPS" tab in Settings > Gameplay, with Apply and Cancel.
- `note` beside a control's label; `setValue` and `setToggle` put a value back without a change event.

### UI APPS in Settings
- Settings > Gameplay has a UI APPS tab listing every installed app, one row each, laid out like the game's own tabs; an app's version and where it runs show in the hint bar.
- An app that runs in the car can be ON, OFF, RACING ONLY or FREE ROAM ONLY.
- An app can name where it shows by default: `"show": "on" | "off" | "racing" | "freeroam"` in app.json. It holds until the player changes that app's switch.
- Developer apps sit behind their "Developer apps" switch there too.
- An app that did not load is listed with the reason.
- Changes wait for Apply; Cancel puts them back; leaving with changes asks first.
- The switches are kept in the game's own storage, so Settings and the drawer always agree, and they survive a restart from any page.
- Switches set with an older loader are carried over the first time any page reads them: Settings, a menu page, or a first drive in Free Roam.
- An app switched off is not loaded on menu pages at all.

### Racing and free roam
- App settings are shared by the racing and free roam HUDs; free roam no longer starts every app at its defaults.
- Settings from an older loader are carried over from the racing HUD the first time.
- A panel not yet moved on one HUD starts where it is on the other.

### App drawer
- Only on the HUD: no drawer on menu pages, even when an app runs there.
- Only apps that run on the HUD are listed; no more "not-for-this-page" rows.

## 0.27.0 — 2026-09-25

### Right-click for options
- Right-click an app to open its options window beside it; right-click the app or the window again to close it.
- The window opens beside the app each time, kept on screen; after Escape/resume it comes back where it was.
- Drag the window somewhere and it opens there from then on.
- A window spot saved by an earlier version no longer pins the window: the next right-click places it beside the app.
- A window growing past the edge of the screen (a section unfolded) moves back inside, and back where it was when the section folds again.
- A window keeps its share of the screen when the game window is resized.
- Hiding the UI in the middle of a drag no longer moves the panel or window.
- Drawer option "Right-click an app for its options" (on by default) turns it off for every app. While it is on, the drawer's own options close on a right-click too.
- DOOM before 0.6.1 also opens its options on a right-click on its screen: update DOOM with the loader.
- The middle and right buttons no longer drag, or end a drag of, panels, windows, scrollbars or order rows, nor open the drawer during a drag.
- "Click at edge" opens the drawer on a left click only.
- A click that moves a window by a pixel or two no longer counts as a drag; it goes back where it was.

### For app authors
- `define(app, specs, { rightClick: false })` turns it off for the app; `{ rightClickCloses: false }` keeps the window open on its own right-click.
- A later `define` layout that leaves those two out keeps them.
- `me.panel(root, onFrame, { rightClick: false })` keeps one panel out of it.
- `data-noright` on an element (or the panel root) keeps its right-clicks, and `preventDefault` in a listener inside the panel keeps its right press.
- New in settings: `open(app, near)`, `rightClick`, `rightClickable`, `rightClickWindow`, `besideSpot`, `stored`, `BESIDE_GAP_REM`, `WINDOW_WIDTH`.
- New in window: options `right`, `bottom`, `onRightClick`, `placed`; `container()`, `BORDER_PX`. Windows show once laid out.
- New in panel: options `onRightClick` (returns true when it acted), `placed`, `settle`; `NO_RIGHT_ATTR`, `DRAG_SLOP_PX`, `leftHeld()`, `guardClicks(root)`.
- Panel: a position stored after a drag is marked `dragged` (`savePosition(panel, dragged)`, which stores nothing and returns null while the UI is hidden); `moveTo` returns the `{ x, y }` it wrote.
- New in core: `otherButton(e)`, `RIGHT_BUTTON`, `HUD_PAGE`. New in drawer: `rightClickOn()`.
- Stored settings and folded sections are read from both stores key by key, so a setting newer than an app's HUD record keeps its value.
- A damaged settings or folds record is ignored, and one app's cannot keep another's from being adopted.
- `persist.writeHud` returns false when the HUD store's write throws, logged once per record; `save` and the loader's own writers keep the change in localStorage.
- The click after a middle or right press on a panel or the drawer presses nothing (only `data-noright` exempts a part).
- `errorText` and `safely` no longer throw on an error that cannot be printed.
- A browser's own drag and drop does not start inside a panel (except in a `data-nodrag` part), nor anywhere while one is being dragged.
- Off the HUD page a window no longer waits for a HUD store before it shows.
- A redefine while the app's window is open redraws it: new controls, width and title.
- 279 library browser cases.

### UI Capabilities Probe 0.6.0
- New "right button" row: what right presses and releases report, whether a click or `contextmenu` follows, and a WARN if a right click comes too late; the mouse-buttons row also shows the last release's `e.buttons`.

## 0.26.0 — 2026-09-24

Includes 0.25.0, which was never published.

### App drawer
- Opens when the mouse comes near the edge instead of on a 10px strip. The zone scales with the screen (2rem: 32px at 1080p, 43px at 1440p) and is adjustable up to 10rem.
- Zone can be limited to the top, middle or bottom third of the edge, with an optional dwell.
- Three ways to open: hover, "Click at edge" or "Hotkey only".
- Hotkey to toggle the drawer (unbound by default, Delete unbinds).
- "Close after" sets how long it waits before closing.
- "Always open" pins the drawer; PIN button in the header does the same.
- Can sit on the left edge.
- Width, top/bottom insets, scale and opacity are settings.
- Motion: slide, fade or none.
- Red edge line lights up when the mouse gets near; shown for 4 s after every HUD load. Can be set to always or off.
- The zone is drawn as a red box while the drawer options are open, and the drawer stays open meanwhile.
- Mouse leaving the game window to another monitor no longer opens the drawer.
- Triple screen (experimental) and Edge offset settings.
- App list scrolls when it is longer than the panel.
- Hidden HUD closes the drawer; dragging a panel to the edge does not open it; clicking outside closes it unless it is pinned.
- The hotkey closes a pinned drawer and unpins it.
- Opened with the hotkey, it waits for the mouse to reach it before closing by itself.
- All settings clamped on apply; Reset to defaults in the pane, `ACEUIAppLoader.drawer.resetSettings()` from the dev console.
- New README troubleshooting entry: "The drawer is there but I can't open it".
- Logs `[drawer] built: right, zone 2rem (43px), 1rem = 21.33px, viewport 2560x1440, trigger hover` once per load.

### Windows
- Windows left open through Escape/resume or a restart come back, on the page they were opened on.
- A window closed by hand stays closed.
- Each page keeps its own list, so a window used on a menu page no longer wipes the HUD's.

### Settings windows
- Panes can be wider, use 2 or 3 columns, show choices as pills, toggles as chips, hints in a footer, and hide rows that don't apply. Opt-in; old panes unchanged.
- Range settings can show a unit ("2 rem", "350 ms").
- Key settings can be unbound.

### UI Capabilities Probe 0.5.0
- New "Pointer & screen" category.
- Model recorder: logs what the HUD telemetry models do over a session (`rec:` lines). Keeps going through Escape/resume and game restarts until switched off.

### Fixes
- An app whose start-up threw stayed marked as running and could not be started or stopped again.
- A toggle setting with a non-boolean stored value read as on.
- Settings panes wrote "Trying to set display property to invalid value!" to the game log every time they opened.
- Log check: a preset-list retry that succeeds is a note; the give-up line on the HUD is a failure; each HUD load is checked on its own; app names listed once.
- A panel with no parent element no longer throws.
- A drawer switch flipped right after a game start no longer wipes the other saved switches.
- The headless test runner can no longer hang after a timeout and leave a browser running.

### For app authors
- `settings.define(app, specs, layout)`: `width`, `hints: "footer"`, `title`. Sections: `columns: 2|3`, `flow: "chips"`. Choice: `segmented`, `labels`. Range: `unit`. Key: `empty`. Any spec: `when(app)`. See `docs/ui.md`.
- `window.reopen(id, fn)`, `discard(id)`, `discardAll()`.
- Drawer API: `setPinned`, `isPinned`, `resetSettings`, `metrics`, `inZone`, `inPanel`, `applyLook`.
- An app's `attach` should be all or nothing: if it throws, the drawer can start the app again.
- App kit rejects `display: inline-flex` and `inline-block` (not supported by the engine).
- `MIN_CASES` counts all of an app's harnesses together.
- The test doubles' `near()` fails on NaN (a transform never written used to pass).
- `release_app.py` says so when given a folder that is not an app.
- New library tests for reloads after Escape/resume and after a restart. 135 browser cases.

## 0.24.0 — 2026-09-21

First public release. Built for game `0.9.1+release.6`.
