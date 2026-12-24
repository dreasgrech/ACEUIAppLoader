# Dev Console commands

Three commands of [the Dev Console](the-dev-console.md) itself. Each starts with a dot and a word, so it can never be taken for JavaScript: `.5 + 1` is still a number.

| Command | What it does |
| --- | --- |
| `.run <name>` | runs a script file you wrote in an editor |
| `.fields [name]` | lists every field one of the game's `Model` objects can carry |
| `.logtest` | checks which ways of logging reach the console |

## `.run`: a script from a file

Anything longer than a line is better written in an editor.

1. Make the folder `Saved Games\ACE\mods\uiresources\ACEUIAppLoader\snippets`.
2. Save your script there, for example `brakes.js`.
3. In the console, type `.run brakes`.

```js
// snippets/brakes.js
const car = window.ModelCurrentCar;

console.log("brake " + car.brake_percent + ", throttle " + car.gas_percent);
```

- **Change the file and run it again.** No reinstall, no reload.
- **The folder is outside every app,** so reinstalling an app never touches it.
- **Only a plain file name is taken.** A missing file is one red line.

## `.fields`: what a model can carry

A live object only shows the fields this build of the game fills in. `.fields` lists every field the game's own definition has, and marks the ones it does not publish.

```
> .fields ModelCurrentCar
  gas_percent                     float                   #15     = 0.12
  npos                            float                   #113    = 0.42
  kers_charge_perc                float                   #42     (not published)
  ...
UICurrentCarState <- ModelCurrentCar  91 defined, 88 live
```

- **With no name** it lists every model it knows.
- **The list is loaded only when asked for,** so it costs the HUD nothing otherwise.

## `.logtest`: what reaches the console

It sends one marked line through every way of logging the engine has, and reports which came back. Use it when you suspect a line is being lost.

## See also

- [Running JavaScript in the Dev Console](running-javascript-in-the-dev-console.md)
- [console reference](../reference/console-reference.md)
