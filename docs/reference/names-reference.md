# names reference

> [!WARNING]
> **Not released yet.** This page describes loader 0.31.0, which is not out. The latest release, 0.30.0, does not have this.

`ACEUIAppLoader.names` remembers who each app name belonged to, and tells the player when a different author's app arrives under it. Source: `src/ACEUIAppLoader.names.js`.

Start with [When an app takes over a name](../getting-started/when-an-app-takes-over-a-name.md). An app only has to add `"author"` to its `app.json`; nothing here needs calling.

## Calls

| Call | What it does |
| --- | --- |
| `replaced(name)` | what the app under `name` replaced: `{ title, author, certain }`, or `null` |
| `identity(entry, packs)` | who an app says it is: `{ title, author }`, the author its own or its pack's |
| `hintOf(name)` | the words the UI APPS tab adds to that app's hint, or `""` |
| `check(entries, packs, record)` | holds a list of apps against a record; reads and writes nothing |
| `recordOf(raw)` | a stored record as far as it can be trusted; `null` for one in a later form |
| `run(entries)` | the whole of it for a page's apps; the loader calls this |

- **`replaced` answers `null` until the page's apps have been looked at**, which is a moment after `ACEUIAppLoader.ready`.
- **`certain` is `false`** where neither app named an author: the same app renamed looks no different.

## Values

| Name | Value | What it is |
| --- | --- | --- |
| `MAX_AUTHOR` | 60 | where an author is cut |
| `MAX_KEPT` | 300 | how many names are remembered |
| `NOTICE_MS` | 15000 | how long the notification stays |
| `TOLD_AFTER_MS` | 4000 | how long a page must outlive the notification for it to count as shown |
| `TELL_TRY_MS`, `TELL_TRIES` | 500, 20 | how often and how many times the notification panel is looked for |
| `STORE_KEY` | | the key of the record in the game's storage |
| `FORM` | 1 | the form of the record; a record in a later form is left alone |

## A simple example

Has this app replaced another under its name?

```js
const was = ACEUIAppLoader.names ? ACEUIAppLoader.names.replaced(me.name) : null;

if (was && was.certain) {
    me.log("this install had \"" + was.title + "\" by " + was.author + " before: its saved options may not fit");
}
```

## An advanced example

A list, for a diagnostics panel, of who every installed app says it is and what each replaced.

```js
const names = ACEUIAppLoader.names;

const describe = function (apps) {
    return apps.filter(function (entry) { return entry.info; }).map(function (entry) {
        const who = names.identity(entry, ACEUIAppLoader.loader.packs);     // the pack's author counts
        const was = names.replaced(entry.name);
        let line = who.title + (who.author ? " by " + who.author : " (no author named)");

        if (was) {
            line += was.certain
                ? ", replaced " + was.title + (was.author ? " by " + was.author : "")
                : ", once called " + was.title;
        }

        return line;
    });
};

// a moment after every app has loaded, so that what was replaced is known
ACEUIAppLoader.ready(function (apps) {
    window.setTimeout(function () { show(describe(apps)); }, 1000);
});
```

## See also

- [When an app takes over a name](../getting-started/when-an-app-takes-over-a-name.md)
- [Naming your app](../getting-started/naming-your-app.md)
- [The library at a glance](the-library-at-a-glance.md)
