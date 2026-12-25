/* Harness fixture: an app that declares a name at the top of its file, as a tutorial once taught. It runs: it is the first. */
const sharedTutorialName = ACEUIAppLoader.app("a-twice-one");

window.__twice = (window.__twice || []).concat(["one"]);
