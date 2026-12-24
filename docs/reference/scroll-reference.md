# scroll reference

`ACEUIAppLoader.scroll` scrolls a list. Source: `src/ACEUIAppLoader.scroll.js`.

The engine ignores `overflow: auto`: a box that overflows does not scroll to the wheel and shows no scrollbar. So a list has to be moved by script, with a scrollbar of its own. This part does that.

## Calls

| Call | What it does |
| --- | --- |
| `attach(options)` | makes a box scroll; returns a scroller, or `null` with no `body` |
| `WHEEL_STEP` | the share of the visible height one wheel notch moves: a quarter |
| `MIN_THUMB_PX` | the smallest the thumb gets, so it can still be grabbed |
| `WHEEL_SIGN` | the engine reports the wheel with the opposite sign to a browser |

## Options of `attach`

| Option | What it is |
| --- | --- |
| `body` | the box that is clipped and scrolled. Required |
| `track` | the scrollbar's gutter |
| `thumb` | the thumb inside the track |
| `follow` | `true` to stay at the newest content as it arrives, like a log |
| `onFollow(on)` | called when following starts or stops |
| `nofitClass` | a class put on the track while everything fits, to hide the scrollbar |
| `draggingClass` | a class put on the track while the thumb is held |
| `log` | a function that is told of the first wheel event, for finding out what the engine sends |

## The scroller

| Call | What it does |
| --- | --- |
| `sync()` | sizes and places the thumb. Call it after the content changed |
| `scrollBy(dy)` | scrolls by that many pixels |
| `toBottom()` | jumps to the newest content |
| `setFollow(on)` | starts or stops following |
| `following()` | whether it is following now |
| `invalidate()` | forgets the thumb's size, after a resize or a change of scale; the next `sync` measures again |
| `detach()` | takes every listener off; returns how many |
| `detached()` | whether it has been detached |

A detached scroller is safe to call: every call does nothing.

## What your stylesheet must give it

The part owns behaviour, not looks.

```css
.my-list  { height: 12rem; overflow: hidden; }
.my-track { width: 0.5rem; height: 12rem; }
.my-thumb { width: 100%; background-color: #ffffff; }
.my-track.nofit { opacity: 0; pointer-events: none; }
```

The thumb's height and its place are set for you.

## A simple example

A list with a scrollbar.

```js
const attach = function (root) {
    const state = { list: root.querySelector(".my-list"), scroller: null };

    state.scroller = ACEUIAppLoader.scroll.attach({
        body: state.list,
        track: root.querySelector(".my-track"),
        thumb: root.querySelector(".my-thumb"),
        nofitClass: "nofit"
    });

    return state;
};

const addRow = function (state, text) {
    const row = document.createElement("div");

    row.textContent = text;
    state.list.appendChild(row);
    state.scroller.sync();              // the content changed: place the thumb again
};

const detach = function (state) {
    state.scroller.detach();
};
```

## An advanced example

A log that follows the newest line, stops when the player scrolls up, and offers a button to follow again.

```js
const scroller = ACEUIAppLoader.scroll.attach({
    body: list,
    track: track,
    thumb: thumb,
    follow: true,
    nofitClass: "nofit",
    draggingClass: "dragging",
    onFollow: function (on) {
        // the player scrolled away from the newest line, or came back to it
        ACEUIAppLoader.dom.setClass(followButton, "shown", !on);
    }
});

const addLine = function (text) {
    const line = document.createElement("div");

    line.textContent = text;
    list.appendChild(line);

    if (scroller.following()) {
        scroller.toBottom();            // stay with the newest
    } else {
        scroller.sync();                // stay where the player is reading; the thumb shrinks
    }
};

const bag = ACEUIAppLoader.dom.listeners();

bag.on(followButton, "click", function () {
    scroller.setFollow(true);
    scroller.toBottom();
});

// after the panel was resized or its scale changed
const resized = function () {
    scroller.invalidate();
    scroller.sync();
};

// in detach
const cleanUp = function () {
    bag.off();
    scroller.detach();
};
```

## See also

- [The library at a glance](the-library-at-a-glance.md)
