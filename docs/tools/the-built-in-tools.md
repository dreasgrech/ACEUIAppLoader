# The built-in tools

The loader comes with three tools for people who write apps. They are in the loader's own file, so there is nothing to install.

| Tool | What it is for | Opens with |
| --- | --- | --- |
| [The Dev Console](the-dev-console.md) | reading the log in the game, and running JavaScript against the live page | the key left of 1 |
| [The UI Profiler](the-ui-profiler.md) | finding what an app costs each frame, beside the game's own HUD | F11 |
| [The Capabilities Probe](the-capabilities-probe.md) | finding out what JavaScript can do inside the game's engine | its switch |

## Switching them on

They are hidden until asked for.

1. In the car, open the app drawer at the right edge of the screen.
2. At its foot, switch on **DEVELOPER APPS**. From loader 0.31.0 (not released yet): click OPTIONS in its header and switch on **Show developer apps**.
3. Switch on the tool you want, like any app.

In the menus the same switches are on **Settings > Gameplay > UI APPS**, under DEVELOPER APPS.

## Good to know

- **They run in the car.** The Capabilities Probe also listens on the menu pages, where it draws nothing. From loader 0.31.0 (not released yet), the Dev Console is on the menus too.
- **Each key can be changed** in the tool's options, from its row in the drawer.
- **They cost nothing while switched off**, and the Profiler records nothing until asked.
- **Other apps can use them from code** while they run: `ACEUIAppLoader.shared.get("profiler")`, `"devconsole"`, `"capabilities"`.

## See also

- [Your first app](../getting-started/your-first-app.md)
- [Naming work for the profiler](../getting-started/naming-work-for-the-profiler.md)
