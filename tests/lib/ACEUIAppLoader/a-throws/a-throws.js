/* Harness fixture: a plain script that never speaks to the loader: it does its work, and then throws once.
   It ran, so its app is a working app: it stays loaded, as it always did, and the log has the error. */
window.__throws = (window.__throws || []).concat(["began"]);

throw new Error("a-throws\nfailed to load its config: app a-throws loaded");
