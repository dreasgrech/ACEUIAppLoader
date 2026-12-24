# Taking the keyboard

An app that takes typed input has to stop the game reading those keys as car controls. Otherwise typing toggles headlights and wipers, and the arrow keys move the seat.

```js
const releaseBox = ACEUIAppLoader.input.bindFocus(myTextBox, "myapp");       // a text box
const releasePanel = ACEUIAppLoader.input.bindClickFocus(myPanel, "myapp");  // click to focus
ACEUIAppLoader.input.capture("myapp");        // or by hand
ACEUIAppLoader.input.release("myapp");        // and in detach
```

## Which call

| You have | Use |
| --- | --- |
| a text box | `bindFocus(element, owner)` |
| a panel that is not a text box | `bindClickFocus(element, owner)` |
| your own rule for when the keyboard is yours | `capture(owner)` and `release(owner)` |

`bindFocus` and `bindClickFocus` return a function that undoes them.

## `bindClickFocus`

It takes the keyboard when the pointer goes down inside the element, and gives it back on a click anywhere else.

That lets an app stay open without holding the keyboard hostage. DOOM can sit in a corner while you drive, and take the keys back when you click it.

## Always release in detach

An app that keeps the capture after it is gone leaves the car unable to read its own controls. The game then has no way to open the pause menu, and the capture survives the HUD reload.

The loader has several ways out for the player, described in [How keyboard capture works](how-keyboard-capture-works.md). Do not rely on them: release.

## Several apps at once

Holders are counted. The console wants the keyboard while its prompt has focus, and DOOM wants it while it is open. The game gets the keyboard back only when the last holder lets go.

## See also

- [How keyboard capture works](how-keyboard-capture-works.md)
