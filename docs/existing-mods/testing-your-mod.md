# Testing your mod

Three tools in the loader's repository check a mod without guessing.

All three are **optional**. They need Python and a copy of the loader's repository, and they save time; a mod works without ever running them.

## The test kit

`tools/appkit.py` checks an app folder for the engine's limits and for `app.json` mistakes, without the game.

From a clone of the loader, with your app folder inside a folder of its own:

```python
# test_mymod.py, next to the folder "mymod" that holds app.json
import os, sys, unittest

sys.path.insert(0, r"C:\path\to\ACEUIAppLoader\tools")
from appkit import AppTests

class Tests(AppTests):
    ROOT = os.path.dirname(os.path.abspath(__file__))

if __name__ == "__main__":
    unittest.main()
```

Some of its checks are the loader's own house rules, such as reaching for `window.HUD` or `localStorage` directly, not through the library. Read a failure as a pointer, not a verdict.

## The log

```
python tools/check_ingame_log.py
```

It reads the newest game log and says which apps loaded, which did not, and why.

## Your package beside the loader's

```
python tools/check_with.py <your.kspkg>
```

It replays the game's file lookup for a stock install holding the loader's release packages and yours. It says who ends up with each game file you both replace.

It needs the game installed.

## See also

- [What this engine does not do](what-this-engine-does-not-do.md)
- [Reading the log](reading-the-log.md)
