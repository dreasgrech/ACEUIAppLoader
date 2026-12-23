# Testing

```
python tools/run_tests.py          # this repo and every app under apps/
python tools/run_tests.py lib      # this repo alone
```

One subprocess per suite, because three files named `test_app.py` in non-package directories collide under `unittest discover`.

## The app test kit

An app repo's whole test suite is one file that subclasses `appkit.AppTests` with `ROOT` set. The kit checks:

- the shipped folder — `app.json` valid and minimal, nothing unlisted ships, no stock game file overridden, no legacy `VERSION` / `app.js` / install wrapper / `const VERSION`
- the JavaScript style rules and the Cohtml rules
- that every class a script uses exists in the stylesheet
- that identity comes from `ACEUIAppLoader.app(...)` rather than being hardcoded
- optionally a per-frame hot path, marked with `HOT_PATH`
- and it runs every `tests/**/harness.html` in a headless browser

A harness holds only its own cases. It includes `tests/lib/doubles.js` from this repo — a fake frame clock, in-memory storage, console capture, and the `window.__harness` helpers `t`/`eq`/`ok`/`near`/`finish` that write the report the runner parses — and `tests/lib/lib.js`, which loads the library in `LIB_ORDER`. So the load order exists in one place and an app's harness cannot drift from it.

## Browser hygiene

The browser runs with its own throwaway `--user-data-dir`, is killed as a whole process tree on timeout, and afterwards any *browser* process still referencing that profile directory is terminated.

Filtering by executable name matters: the shell that launched the browser also has the profile path on its command line and must never be killed. **A leaked headless browser is invisible and holds its profile for ever**, which is why this is enforced rather than left to the runner exiting cleanly.

Nothing here proves Cohtml compatibility. It exercises logic deterministically; the engine's own behaviour is what the in-game check below is for.

## What runs where

| | |
|---|---|
| `tests/test_loader_tools.py` | library style and contracts, `install_app`, the bundled apps, a real build and both entry points (needs the game) |
| `tests/test_pack_kspkg.py` | the package format, padding, duplicate records and what `verify` rejects |
| `tests/test_lib_browser.py`, `tests/lib/harness.html` | the library's behaviour in a headless browser, against a fake clock, storage, HUD store and engine |
| `tests/test_lib_browser.py`, `tests/lib/reload-session.html`, `reload-disk.html`, `reload-ops.html`, `reload-pending.html` and `first-panel.html` | the library loading on a fresh page, as it does after Escape and resume (localStorage full, no HUD store yet) and after a game restart (localStorage empty, the HUD store arriving later): the windows remembered as open come back for their owners, a frame later, on the page they belong to, including a window opened before the HUD store arrived and changes made on the load before; and the click rule's first root on a page being let go. Module state is per page, which is why these are pages of their own |
| `tests/test_lib_browser.py`, `tests/lib/game.html` | `ACEUIAppLoader.game` and `dom.press`: a request waits for the engine, fails with its code when the limit from the call runs out (sent or not), queues by answer name so two requests get their own answers, starts the next only after the engine is done handing the answer round, keeps the name quiet while an answer is still owed, asks again only when told; with an engine that behaves as the game's was measured to, and time in the page's own hands |
| `tests/test_lib_browser.py`, `tests/lib/nav.html` | `ACEUIAppLoader.nav`: a section is given to the game's navigation and put back when the game clears it, focus is tried again, moves stay inside a restricted section at its edges too, Confirm presses, Back goes to the app first and takes an Escape's Menu with it; with a stand-in written after the game's own library and the way the game acts on a menu action |
| `tests/test_lib_browser.py`, `tests/lib/packs.html`, `packs-menu.html` | packs, from the game's list to ready: a pack's apps load in its place and order, each once however it is found; a pack is no app and nothing of its own is loaded; names that are not right (other case, a dot at the end, the pack itself, a pack in a pack, not a name) are left out and said; the limit; the two rounds of requests; and on a menu page a pack's own switch never hides its apps |
| `tests/test_lib_browser.py`, `tests/lib/dialog.html` | `ACEUIAppLoader.dialog` and the app handle's `dialog`: the game's dialog is shown with a fixed set of options and its texts set as text; each button's answer; Back and Menu answered before the game and the page; the dialog closed by the loader where the game leaves it open; "taken" when the game takes or hides it; busy, unavailable and refused; a `nav` section standing aside; `watch` and `showing`; the drawer and windows changing layer under a dialog |
| `tests/test_lib_browser.py`, `tests/lib/notify.html` | `ACEUIAppLoader.notify` and the app handle's `notify`: the message is built here of the game's simple type and handed to the panel, never sent through `engine.trigger`; no priority by default, unknown priorities refused, a filtered notice answers false; time limits, cuts, the repeat rule and the limit; a notice held for a panel that is not ready |
| `tests/test_lib_browser.py`, `tests/lib/store.html` | the game's storage through `ACEUIAppLoader.persist`: `storeLoaded` says yes for a storage with a key, filled as it is made, and no for a new file's until it has one; `writeStore` refuses what would stop every save; `updateStore` waits, hands over copies, sends every change before it returns where the storage has loaded, and reports the game's verdict or its silence by code; with a storage written after the game's own two classes, which answers inside the call as the game was measured to, and time in the page's own hands |
| `tests/test_lib_browser.py`, `tests/lib/app-failures.html` | whole apps going wrong, from the game's list to `ready`: a missing script, unreadable `app.json`, a file outside the app's folder, another app's name, no folder at all. Each ends with a status and the log line `check_ingame_log.py` reads, and none stops the apps after it; a `ready` callback that throws; a script that takes the loader's name |
| `tests/test_lib_browser.py`, `tests/lib/standin-core.html` | what the library takes for another mod's stand-in under `window.ACEUIAppLoader` and what it takes for itself, with `core.js` run again for each case |
| `tests/lib/contract.html` | **the contract with app authors**: every loader call that apps written by other people make (listed from five released apps on 2026-12-18) and the behaviour they rely on. A failure means a released app stops working. Names here are never removed, renamed or retyped; pinned behaviour changes only with a deprecation that keeps the old working; new calls are added when they are documented for authors |
| `tests/test_loader_tools.py` (SecondEntryPointTests), `tests/lib/timeline/hud.html` | the **shipped** `cohtml.js` (stock file plus library) on a page called `hud.html`, with Coherent's own engine implementation and a scripted game: bindings ready after DOMContentLoaded, the stock UI wiping the preset-answer handlers while ours is pending, the game version filled in late and mismatched, a stock pause menu holding the input flags, the HUD store arriving late. Asserts that no error escapes and that every recovery path fires |
| `tests/test_check_with.py` | `check_with.py`: who ends up with each file when another mod's package sits beside the loader, with synthetic packages |
| `tests/test_check_ingame_log.py` | the in-game smoke test's verdicts, against synthetic game logs |
| `tests/test_appkit.py` | that `new_app.py` output passes the kit, and that the kit catches legacy boilerplate |
| `tests/test_tool_functions.py` | `loader_version.py` (which loader a package is), and the edges of the tools: command lines, the git and build commands they run (faked), the mods folder (a temporary one), the installed-folder survey and `repad.py`'s passes, with packages answered from tables |
| `tests/test_tool_measurements.py` | `tune_dups.py`, `validate_override.py` and `absorb_app.py` without the game or git: seeded populations, scoring, a resumed validation run giving the rows of an unbroken one, the summary's figures, the absorb plan and its checks |
| `apps/<name>/tests/` | each bundled app's own suite, through the same kit |

## The in-game check

Nothing above runs the actual game, so after a launch:

```
python tools/check_ingame_log.py
```

reads the newest game log and reports the loader's version, which pages it ran on, what loaded on each, anything that failed, and whether the game crashed. It distinguishes the C++ exceptions the game logs constantly — which are noise — from a real crash.

It is the only test that can catch an engine-level problem, and it is worth running after any change to the package, the library's load order, or anything an app fetches.
