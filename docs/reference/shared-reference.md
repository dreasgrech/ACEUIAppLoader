# shared reference

`ACEUIAppLoader.shared` is how one app offers something to another. Source: `src/ACEUIAppLoader.shared.js`.

```js
ACEUIAppLoader.shared.register("myapp", { lapCount: function () { return laps; } });

const other = ACEUIAppLoader.shared.get("myapp");     // null when that app is not there
```

| Call | What it does |
| --- | --- |
| `register(name, api)` | offers `api` under the app's name |
| `unregister(name)` | takes it away |
| `get(name)` | what that app offers, or null when it is not there |
| `has(name)` | whether that app is offering anything |
| `names()` | the apps that are |

## Good to know

- **An app is registered only while it is loaded and switched on.** `has` is the only honest way to ask.
- **It is a table, not a global per app, because names collide.** `ACEUIAppLoader.console` is the library's own console hook, so the dev console could never have had that name.

## See also

- [The library at a glance](the-library-at-a-glance.md)
