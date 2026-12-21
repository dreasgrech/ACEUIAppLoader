# Two mods that depend on each other

Do not look for another mod's private variable. Ask the loader, once everything has loaded.

```js
ACEUIAppLoader.ready(function () {
    const map = ACEUIAppLoader.app("evonav");

    if (typeof map.running === "function" && map.running()) { /* leave the minimap to it */ }
});
```

## Why `running()`

`loaded` and `shown()` on the handle do not answer this question.

| Field | Why it is the wrong one |
| --- | --- |
| `loaded` | true for an app that failed or is switched off |
| `shown()` | true for an app that is not installed |

## Why inside `ready`

`ACEUIAppLoader.ready(fn)` calls `fn` once every app has had its turn to load. That is the moment to ask about another app.

## Offering something to another app

See [shared reference](../reference/shared-reference.md).

## See also

- [The app handle](../getting-started/the-app-handle.md)
