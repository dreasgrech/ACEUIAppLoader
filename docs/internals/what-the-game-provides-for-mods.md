# What the game provides for mods

Nothing that helps or hinders an override. That is worth knowing before looking for a better way in.

## What the mod scan does

1. Opens `content.kspkg`.
2. Lists `mods\*.kspkg` in the filesystem's order. The game does no sorting of its own.
3. Adds each through the identical `AddPackage`.
4. Registers `mods\` as a loose search directory.

Records are appended with no deduplication, and no check that a record's hash matches its path.

There is no manifest, no load order file, no enable and disable list, no dependency system and no version check.

## What the SDK documentation says

The same thing, by omission (read 2026-09-17; the full notes are in [ACEGameInternals](https://github.com/dreasgrech/ACEGameInternals), section 6).

It documents cars, driver animation, liveries, audio and physics. Across all of it there is no mention of load order, package conflicts, replacing a file the game ships, or enabling and disabling a mod.

## A `.kspkg` is a container, not a loading mechanism

The official route is to copy a mod folder into `mods\content\cars\` as it is. The editor's *encrypt* function then turns that same folder into a `.kspkg` for `mods\`.

The sample mod ships both forms of identical content. Encryption protects the author's work; the game treats the two the same way.

## The only official `uiresources` hook

`.loc` localisation text for a car mod. Text: not scripts, not pages.

## What follows

Overriding a file the game already ships is not an unsupported use of a supported feature. The feature does not exist.

Additive content is what the format is for. Car mods scale without limit because they only ever add new paths, so nothing collides.

Every part of this project follows that model except the two ways into the page. Those cannot: to run on a page, you have to be referenced by it.

## See also

- [Why an override is a coin toss](why-an-override-is-a-coin-toss.md)
