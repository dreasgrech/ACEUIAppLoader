# Break test

Three small apps written to break the loader's faster loading on purpose, to see what it takes. They are a pack, in no package.

- **zz-break-a** puts work off: a promise, and timers of 0, 20, 100, 300 and 1000 ms.
- **zz-break-b**, loaded straight after it, says in the log how much of that had happened when its own script ran. An app that needs an earlier app's put-off work to be done is the kind that could break.
- **zz-break-c** says what of the game was there when its script ran: the HUD, its layout, the game's models, how many of the game's HUD parts. Its name sorts last, so one after another it starts seconds later than it does loaded together.

To use them, copy the four folders to `Saved Games\ACE\mods\uiresources\ACEUIAppLoader` and add an empty file `ACEUIAppLoader-zz-break.settingspreset` to `Saved Games\ACE\Video`. Read the log lines that start `[ZZ BREAK`.
