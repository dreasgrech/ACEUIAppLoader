# Naming work for the profiler

Give the parts of your frame a name, and the profiler can say where the time went.

```js
ACEUIAppLoader.section("render", function () { renderFrame(state, v, frac); });
```

## Why

A profiler can see what the page schedules (animation frames, timers, events), because those go through globals it can replace. It cannot see inside your frame callback. On its own, the best it can say is "this app cost 2 ms".

Name the parts worth separating and it can say where the 2 ms went.

## Good to know

- **Sections nest.** A section inside a section is a child in the profiler's tree.
- **It costs almost nothing when nobody is profiling.** With no profiler attached, a section is a property read and a call through.

## See also

- [The library at a glance](../reference/the-library-at-a-glance.md)
