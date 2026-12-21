# core reference

The helpers directly on `ACEUIAppLoader`. Source: `src/ACEUIAppLoader.core.js`.

## About the page

| Name | What it is |
| --- | --- |
| `VERSION` | the loader's version |
| `page` | the name of the page this is running on |
| `HUD_PAGE` | the HUD page's name |
| `hudHidden()` | whether the HUD is hidden |
| `HUD_HIDDEN_CLASS` | the class the game puts on a hidden HUD |

## Logging

| Name | What it does |
| --- | --- |
| `log(text)` | writes a line to the game's log |
| `logger(prefix)` | a logger that writes under a prefix |
| `errorText(e)` | an error as text |
| `safely(what, fn)` | runs `fn`; a throw is logged under `what`, not passed on |

## Small helpers

| Name | What it does |
| --- | --- |
| `clamp` | keeps a number between two bounds |
| `toArray` | a list-like thing as an array |
| `percentText` | a fraction as percent text |
| `el`, `close` | markup strings for an opening and a closing tag |
| `closestWithAttribute` | the nearest element, from a node up to a root, that has an attribute |

## The mouse buttons

| Name | What it is |
| --- | --- |
| `otherButton(e)` | whether a press or release was the middle or right button |
| `RIGHT_BUTTON` | the right button's number |

For `otherButton`, anything that is not a middle or right press or release counts as the left.

## Profiling

`section(name, fn)` names a piece of work for a profiler. With no profiler attached it is a call through. See [Naming work for the profiler](../getting-started/naming-work-for-the-profiler.md).

## See also

- [The library at a glance](the-library-at-a-glance.md)
