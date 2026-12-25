/* Harness fixture: a second app that declares the same name at the top of its file. The engine refuses the whole script. */
window.__twice = (window.__twice || []).concat(["two"]);

const sharedTutorialName = ACEUIAppLoader.app("a-twice-two");
