# The first measurement

An earlier, larger measurement, kept for what it established about having two ways into the page.

It was taken under the package's previous name, `ACEUIModLoader.kspkg`. The rename changed the hash set and the scan position, so its figures describe a different package.

## How it was measured

Overnight on 2026-09-17, against 7,987 sets of installed packages, with `tools/validate_override.py`.

It scored the built `.kspkg` files themselves, not a reconstruction. All four published car mods were in the population, with synthetic ones sized to match.

## How often each package won

| Other packages installed | Loader | Loader + ACEDOOM | ACEDOOM |
| --- | --- | --- | --- |
| none (495 sets) | 100% | 100% | 100% |
| 1 to 2 (1,895) | 100% | 100% | 100% |
| 3 to 5 (1,867) | 99.95% | 100% | 99.68% |
| 6 to 10 (1,406) | 99.86% | 99.93% | 98.58% |
| 11 to 20 (1,421) | 99.79% | 99.79% | 99.01% |
| 21 to 30 (903) | 99.78% | 99.78% | 97.90% |
| all (7,987) | 99.90% | 99.92% | 99.26% |

## Two ways in are the whole reason

| File | Lost on its own |
| --- | --- |
| `uiresources/js/cohtml.js` | 4.34% |
| `uiresources/hud.html` | 4.66% |
| both at once | 0.100% |

A single override is only about 95% reliable. Everything above that comes from having a second, independent way in.

The two are slightly better than independent: an independence model predicts 16.2 joint failures, where 8 were measured.

## Needing both is a cost

For a package that needs all of its overrides, a second one adds risk.

ACEDOOM's sound bank lost 0.36% of the time and its table 0.38%. The two never failed together. So the package failed 0.74% of the time: the sum of the two.

Needing either halves the risk. Needing both adds it.

## The weakest number

The tail gets worse as a folder fills. ACEDOOM at 21 to 30 other packages is the weakest number here, at 97.90%.

## See also

- [How reliable the override is](how-reliable-the-override-is.md)
