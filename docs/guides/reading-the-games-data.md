# Reading the game's data

The game keeps what it knows about the car, the lap and the session in objects on the page. An app reads them; it does not ask for them.

```js
const car = window.ModelCurrentCar;

if (car && car.has_focused_car) {
    speed.textContent = Math.round(car.display_speed_kmh) + " km/h";
}
```

## The objects

Each is a global whose name begins with `Model`. The game fills them in again every frame.

| Object | What it holds |
| --- | --- |
| `ModelCurrentCar` | the car you are in: pedals, steering, speed, gear, tyres, fuel |
| `ModelTiming` | the current lap, the last and best, and the delta |
| `ModelUIState` | the game's version, and which kind of session this is |
| `ModelUIDriverState` | the driver |
| `ModelUIRadarState` | the cars around you |
| `ModelUISessionState` | the session: its phase, its clock, flags, weather |
| `ModelCarsOnTrack` | every car on the track |
| `ModelLeaderboard`, `ModelUIRealtimeLeaderboard` | the standings |
| `ModelUIPenaltyState` | penalties |
| `ModelUIExInputsAxii` | the raw input axes |
| `ModelUIFreeRoamState` | free roam |
| `ModelUIReplayState` | the replay |

## Finding the field you need

Nobody knows every field by heart. Look:

1. Open [the Dev Console](../tools/the-dev-console.md) in the car.
2. Type the object's name, such as `ModelCurrentCar`, and press Enter. Every field is printed with its value right now.
3. Type `.fields ModelCurrentCar` for the fields the game defines and does not fill in.

To see what a field does over a whole lap, use the model recorder of [the Capabilities Probe](../tools/the-capabilities-probe.md).

## The first five are always there

`ModelUIState`, `ModelUIDriverState`, `ModelTiming`, `ModelUIRadarState` and `ModelCurrentCar` are filled in on every HUD.

**The others are filled in only while something has asked for them.** The game switches each on when one of its own widgets needs it.

Without that widget on the HUD, the object stays as it last was: a leaderboard read that way showed standings from an earlier race.

Ask for the one you need:

```js
const wantModel = function (name) {
    const models = window.ksUI && window.ksUI.Models;

    // already on, or no such switch on this page: nothing to do
    if (!models || typeof models.enable !== "function" || !Array.isArray(models.Disabled)) { return; }

    if (models.Disabled.indexOf(name) >= 0) { models.enable(name); }
};

wantModel("ModelCarsOnTrack");
```

A page of the game may switch it off again later. Ask again now and then, as Better Delta Bar does, and not on every frame.

## Reading well

- **Check the object is there** before you read it. On a page that has just loaded it may not be.
- **Check `has_focused_car`** on the car. Without a car the fields are left over.
- **Read every frame, write only on a change.** Reading is cheap. Changing the page is not.
- **Take a value as the game gives it.** Lap times are text (`"00:06.272"`). The game's big numbers are `BigInt`.
- **A field can be missing on another build of the game.** Use a fallback: `car.gas_percent || 0`.

## Good to know

- **The values come from the game by themselves.** There is no event to listen for, and nothing to request.
- **They are only on pages that have them.** The car's data is on the HUD, not on the main menu.
- **For something the game does not publish,** see [Asking the game](asking-the-game.md).

## See also

- [Your first app](../getting-started/your-first-app.md)
- [Running JavaScript in the Dev Console](../tools/running-javascript-in-the-dev-console.md)
