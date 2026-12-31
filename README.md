<div align="center">

# Assetto Corsa EVO UI App Loader

**Support for custom UI Apps in Assetto Corsa EVO.**<br>

</div>

<p align="center">
<img width="2560" height="1440" alt="20260921200214_1" src="https://github.com/user-attachments/assets/7ac32bf7-a893-4e6d-a980-38b0a1de07ab" />
</p>


Assetto Corsa EVO builds its interface out of web pages. The ACE UI App Loader lets custom ui apps live in there alongside the game's own screens, and gives you one place to switch them on and off.


---

## Why this exists

AC EVO currently has no mod support for its UI, so the only way in is to replace one of its html files that's used the HUD — and **only one mod can hold a file**. Two mods that both want the HUD overwrite each other, and installing the second one silently breaks the first.

This UI App Loader is that one mod. It does the replacing once and then loads **apps** on top, so apps are added alongside each other instead of fighting over the same file.

<p align="center">
<img width="880" height="495" alt="full_cmp_E_880_10s_96" src="https://github.com/user-attachments/assets/a51b3b68-ee30-4ed8-9086-906aacecba7a" />
</p>

---

## Installing ACE UI App Loader

<table>
<tr><td width="40" align="center"><h3>1</h3></td><td>

Download the **`ACEUIAppLoader-….zip`** from the [latest release](../../releases/latest) and open it.

Inside is one folder, `mods`. Take the zip **without** `-alternate` in its name; the other one is a fallback, explained under [The two downloads](https://github.com/dreasgrech/ACEUIAppLoader/wiki/Installing-the-loader#the-two-downloads).

</td></tr>
<tr><td align="center"><h3>2</h3></td><td>

Press <kbd>Win</kbd> + <kbd>R</kbd>, paste this in, press <kbd>Enter</kbd>:

```
%USERPROFILE%\Saved Games\ACE
```
<p align="center">
<img width="399" height="206" alt="image" src="https://github.com/user-attachments/assets/3ded7537-4eb9-4c01-8fd2-ed1339e90814" />
</p>

</td></tr>
<tr><td align="center"><h3>3</h3></td><td>

Drag the `mods` folder out of the zip into that window. If Windows asks, choose to **merge** with the `mods` folder already there. No installer, nothing to run.

You end up with `mods\ACEUIAppLoader.kspkg` and an empty `mods\uiresources\ACEUIAppLoader` folder, which is where apps will go. Every app is installed the same way: extract its zip into `Saved Games\ACE`, merge.

<img width="1041" height="458" alt="image" src="https://github.com/user-attachments/assets/9d9efbc3-9731-4a40-bd18-7df5fa1dab4a" />

</td></tr>
</table>



---

## The app drawer

<p align="center">
<img width="800" height="450" alt="The mouse reaches the right edge, the drawer slides in, and an app is switched on" src="https://github.com/user-attachments/assets/738a4162-7706-41bf-9f63-2aa679b32273" />
</p>

Move your mouse to the **right edge of the screen** and the drawer slides in — or set a hotkey for it in the drawer's own **OPTIONS**. Every ui app you have installed is listed there with its own switch — flick one on and it appears straight away, flick it off and it's gone.

The drawer is in the car only. In the menus, **Settings → Gameplay → UI APPS** lists every app you have installed, with the same switch. An app that runs in the car can be **ON**, **OFF**, **RACING ONLY** or **FREE ROAM ONLY**, so a delta bar can stay off your free roam drives. Hover an app for its version and where it runs. In the car, the drawer switches an app for the HUD you are on.

**Point at an app** in the drawer and it is outlined on the HUD. **Right-click an app** for its options. The drawer itself can open by a hotkey or a click, sit on the left edge, be pinned, and be resized, all from **OPTIONS** at its top.

Everything else is on the wiki: **[Using your apps](https://github.com/dreasgrech/ACEUIAppLoader/wiki/Using-your-apps)**.

<p align="center">
<img width="2560" height="1440" alt="image" src="https://github.com/user-attachments/assets/dd56d4e9-b7ad-4843-81a4-cd79b44df6f2" />
</p>

---

## Apps using the ACE UI App Loader

Each is a separate download with its own instructions.

### [Better Delta Bar](https://github.com/dreasgrech/ACEBetterDeltaBar)
<table>
<tr>
<td width="400" valign="top"><a href="https://github.com/dreasgrech/ACEBetterDeltaBar"><img width="400" alt="658412032-8e760704-70a7-414d-bc93-24cf0f78bc19" src="https://github.com/user-attachments/assets/eee9a138-e3d5-44a7-a8c8-66f721d73007" />
</a></td>
<td valign="top">
A delta bar with two layouts (compact and full) that shows whether you are gaining or losing time right now.
</td>
</tr>
</table>



### [Pedal Graph](https://github.com/dreasgrech/ACEPedalGraph)
<table>
<tr>
<td width="400" valign="top"><a href="https://github.com/dreasgrech/ACEPedalGraph"><img width="400" height="171" alt="The pedal graph scrolling on the HUD" src="https://github.com/user-attachments/assets/bdc6917a-0502-408a-9693-ea495d12f618" /></a></td>
<td valign="top">
   Throttle, brake, clutch and handbrake as a scrolling graph on the HUD, with live level bars beside it. Steering and the ABS, TC and ESC marks can be switched on too.
</td>
</tr>
</table>

### [DOOM](https://github.com/dreasgrech/ACEDOOM)
<table>
<tr>
<td width="400" valign="top"><a href="https://github.com/dreasgrech/ACEDOOM"><img width="400" alt="DOOM running on the HUD" src="https://github.com/user-attachments/assets/d723ea88-3f27-420a-bd88-3ebad1ed0351" /></a></td>
<td valign="top">
   DOOM (1993) running natively inside EVO's HUD: a real game engine rendered through the game's own UI, in a panel you can drag, scale and hide. Saved games survive quitting the sim.
</td>
</tr>
</table>

---

## Inbuilt Apps

Three tools for people who write apps, inside the loader itself. How to switch them on and use them is on the wiki: **[The built-in tools](https://github.com/dreasgrech/ACEUIAppLoader/wiki/The-built-in-tools)**.

### UI Profiler
<table>
<tr>
<td width="300" valign="top"><img width="534" height="424" alt="profiler_cmp_D_50fps_6s_96" src="https://github.com/user-attachments/assets/dcac9bed-6c51-4f1e-89f9-4045464cae2f" /></td>
<td valign="top">
   The UI Profiler is a tool for helping app authors measure their performance of the app in game and how it does compared to other apps.
</td>
</tr>
</table>

### Dev Console
<table>
<tr>
<td width="585" valign="top"><img width="985" height="480" alt="image" src="https://github.com/user-attachments/assets/7b74e3bd-d816-45e8-bae2-c8802d1a6394" /></td>
<td valign="top">
   The Dev Console is a tool for app authors which exposes an output stream for the log files and a way interacting directly with the JavaScript objects.
</td>
</tr>
</table>

### UI Capabilities Probe
<table>
<tr>
<td width="585" valign="top"><img width="566" height="735" alt="image" src="https://github.com/user-attachments/assets/1324479f-a5ae-416f-ab19-fadb0a6249b8" /></td>
<td valign="top">
   The UI Capabilities probe is also a tool for app authors which shows what is actually supported by the V8 JavaScript engine that's exposed by EVO's shipped Coherent Labs Gameface Cohtml engine.  
   <br/><br/>
   This helps app authors understand what specific capabilities are available for use in their apps.  For example, with the UI Capabilities Probe app, an app author can quickly see that WebAssembly is not supported or that not all canvas functions are available, and so on.
   <br/><br/>
   It also carries a <b>model recorder</b>: switched on from its Record button or its settings, it writes what the HUD's telemetry models do over a session to the game log (every change of the slow fields, a summary per lap, calibration pairs, leaderboard dumps), and keeps going through Escape and resume.
</td>
</tr>
</table>


---

## If something isn't right

> [!IMPORTANT]
> Each release is built for **one version of the game** — loader 0.31.0 for `0.10.2+release.122`. After the game updates, come back here for the matching release.

After a bigger game update the loader says so itself, with a red strip across the top of the HUD. **Delete `ACEUIAppLoader.kspkg`** from the `mods` folder, start the game once to confirm it is back to normal, then install the release built for the new version.

For anything else, **[When something is not right](https://github.com/dreasgrech/ACEUIAppLoader/wiki/When-something-is-not-right)** on the wiki goes through it by what you see: no drawer, a drawer that will not open, an app that is missing. Or open an [issue](../../issues) and attach the newest file from `%USERPROFILE%\Saved Games\ACE\Logs`.

---

## Uninstalling

Delete `ACEUIAppLoader.kspkg`. That's the whole procedure — nothing runs, nothing to undo. Updating, and removing an app, are on the wiki: **[Updating and removing](https://github.com/dreasgrech/ACEUIAppLoader/wiki/Updating-and-removing)**.

---

## Is it safe?

| | |
|---|---|
| **Nothing runs** | No executable, no installer, nothing in the background. It's a data file the game reads. |
| **Your game folder is untouched** | Everything lives in `Saved Games`, where your settings and setups already are. |
| **It doesn't go online** | No account, no telemetry, no update check. |
| **Works in multiplayer** | Everything is done client-side so nothing is related to the server. |
| **Not anti-cheat evasion** | It changes the interface you look at — nothing about how the car drives. |
| **You can read all of it** | Every line is in this repository. |

---

## For developers

An app is one folder and a JavaScript file. No build step, no registration, and a shared library for the parts that are genuinely hard in this engine.

```js
const me = ACEUIAppLoader.app("myapp");

me.mount(attach, detach);                              // the drawer starts and stops you
me.toggle(function () { return options.toggleKey; });  // a hotkey that respects typing
```

Start with **[Your first app](https://github.com/dreasgrech/ACEUIAppLoader/wiki/Your-first-app)**. If you already have a mod that replaces the HUD page or `cohtml.js`, **[Making an existing mod work with the loader](https://github.com/dreasgrech/ACEUIAppLoader/wiki/Making-an-existing-mod-work-with-the-loader)** is how to make it work beside the loader.

## Thank You

This loader has taken many many hours of development work to get it in the state it is today, so if you enjoy using it, please consider buying me a coffee.  It will be immensely appreciated.

<a href="https://buymeacoffee.com/dreasgrech" target="_blank"><img src="docs/bmc-150.png" alt="Buy Me A Coffee" width="150"></a>

![541071877_18289519078282595_5138839538470946793_n_](https://github.com/user-attachments/assets/97cc68b6-5942-465e-b3c1-4c170b929692) ![racetracker_39753918_619967__](https://github.com/user-attachments/assets/32a6c8c3-dccb-47a0-bb18-98d946f5b80f)
