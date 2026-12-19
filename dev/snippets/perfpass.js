/*
 * perfpass.js -- what do the loader and the apps on it cost, measured. Dev console, in a
 * session, sitting in the car with every app you normally run switched on:
 *
 *     .run perfpass
 *
 * Sit still and leave the mouse alone until it logs "done" (about three minutes). Every
 * line carries the [perfpass] prefix, so the whole run can be picked out of the game log.
 *
 * It is a baseline, not a fix: nothing here changes how anything runs. It answers, with
 * numbers, the questions a performance pass has to start from:
 *
 *   1. What is on the page: apps running, elements each one keeps, panels attached.
 *   2. Who runs every frame, and for how long: every animation-frame callback on the
 *      page for ten seconds, by owner, with the layout reads and elements made per frame.
 *   3. What the whole set costs: the page's frame gaps and the game's own frame rate with
 *      everything on, with every app stopped, with every app stopped and hidden, and on
 *      again (the control: it should land back on the first reading).
 *   4. What each app costs: each one stopped and hidden in turn.
 *   5. What the loader's own hot paths cost per call, and what one mouse move costs the
 *      whole page.
 *   6. What a save costs: the frame after the game's storage is asked to save, against
 *      the same wait with no save.
 *
 * The clock: `performance.now()` is frozen for the length of a frame in this engine, so
 * times inside a frame come from `Date.now()` in 1 ms steps and only mean something summed
 * over many calls. Frame gaps come from the animation-frame timestamp, which is exact.
 *
 * Nothing is left changed: stopped apps are started again, hidden roots shown again, the
 * wrapped globals put back, and the one storage value written is written back as it was.
 */
(function () {
    const log = function (text) { console.log("[perfpass] " + text); };

    const CENSUS_MS = 10000;
    const SAMPLE_MS = 8000;
    const APP_SAMPLE_MS = 4000;
    const SETTLE_MS = 700;
    const SAVE_ROUNDS = 4;
    const SAVE_WATCH_MS = 1200;
    const SAVE_GAP_MS = 800;
    const BATCH_CALLS = 200000;
    const MOVE_CALLS = 5000;
    const LOCAL_WRITES = 500;
    const FRAME_MS = 17.1;
    const SLOW_MS = 20;
    const HITCH_MS = 33;
    const STALL_MS = 100;
    const MS_PER_S = 1000;
    const OPTIONS_KEY = "aceuiapploader.options";
    const LOCAL_KEY = "perfpass.scratch";
    const NAME_PAD = 30;

    const lib = window.ACEUIAppLoader;
    const loader = lib && lib.loader;
    const drawer = lib && lib.drawer;
    const realRaf = window.requestAnimationFrame;
    const stopped = [];         // names stopped by this run and not started again yet
    const hidden = [];          // { root } hidden by this run and not shown again yet
    const undo = [];            // wrapped globals to put back

    if (!loader || !drawer) {
        log("no loader on this page -- run this on the HUD");

        return;
    }

    const round = function (value, places) {
        const scale = Math.pow(10, places);

        return Math.round(value * scale) / scale;
    };

    const pad = function (text, width) {
        let out = String(text);

        while (out.length < width) { out += " "; }

        return out;
    };

    const gameFps = function () {
        const session = window.ModelUISessionState;

        return session && typeof session.player_fps === "number" ? session.player_fps : 0;
    };

    // ---- putting things back -------------------------------------------------------

    const startAgain = function () {
        // "" and never what `style.display` read before hiding: read back in this engine, that is a value it then
        // refuses to take ("Trying to set display property to invalid value!"), which left every root hidden after the
        // first run (2026-12-19). Only apps that are on are ever hidden here, and "" is what the drawer writes for on
        hidden.splice(0).forEach(function (entry) { entry.root.style.display = ""; });
        stopped.splice(0).forEach(function (name) {
            try {
                loader.activate(name);
            } catch (e) {
                log("could not start " + name + " again: " + lib.errorText(e) + " -- switch it off and on in the drawer");
            }
        });
    };

    const unwrap = function () {
        undo.splice(0).reverse().forEach(function (fn) { fn(); });
    };

    const stopApp = function (name, hide) {
        const root = document.getElementById(name);

        if (loader.deactivate(name)) { stopped.push(name); }

        if (hide && root) {
            hidden.push({ root: root });
            root.style.display = "none";
        }
    };

    // ---- frame gaps ----------------------------------------------------------------

    const stats = function (gaps, fpsSum, fpsCount) {
        const sorted = gaps.slice().sort(function (a, b) { return a - b; });
        const at = function (share) { return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] : 0; };
        const over = function (ms) { return gaps.filter(function (gap) { return gap > ms; }).length; };
        let total = 0;

        gaps.forEach(function (gap) { total += gap; });

        return {
            frames: gaps.length,
            fps: total > 0 ? gaps.length * MS_PER_S / total : 0,
            median: at(0.5),
            p95: at(0.95),
            p99: at(0.99),
            worst: sorted.length ? sorted[sorted.length - 1] : 0,
            slow: over(SLOW_MS),
            hitches: over(HITCH_MS),
            stalls: over(STALL_MS),
            game: fpsCount ? fpsSum / fpsCount : 0
        };
    };

    /** Watch frames for `ms` and hand `done` their statistics; always through the real rAF. */
    const measure = function (ms, done) {
        const gaps = [];
        let last = 0;
        let until = 0;
        let fpsSum = 0;
        let fpsCount = 0;
        const step = function (now) {
            const fps = gameFps();

            if (!until) { until = now + ms; }

            if (last) { gaps.push(now - last); }

            if (fps > 0) {
                fpsSum += fps;
                fpsCount += 1;
            }

            last = now;

            if (now < until) {
                realRaf.call(window, step);

                return;
            }

            done(stats(gaps, fpsSum, fpsCount));
        };

        realRaf.call(window, step);
    };

    const line = function (label, s) {
        return pad(label, NAME_PAD) + " page " + round(s.fps, 1) + " fps | median " + round(s.median, 1) + " p95 " + round(s.p95, 1)
            + " p99 " + round(s.p99, 1) + " worst " + round(s.worst, 1) + " ms | over " + SLOW_MS + "/" + HITCH_MS + "/" + STALL_MS + " ms: "
            + s.slow + "/" + s.hitches + "/" + s.stalls + " | game " + round(s.game, 1) + " fps (" + s.frames + " frames)";
    };

    const phase = function (label, ms, then) {
        window.setTimeout(function () {
            measure(ms, function (s) {
                log(line(label, s));
                then(s);
            });
        }, SETTLE_MS);
    };

    // ---- 1. what is on the page ----------------------------------------------------

    const runningApps = function () {
        return (lib.apps || loader.apps || []).filter(function (entry) {
            return entry.status === "loaded" && drawer.isVisible(entry.name);
        }).map(function (entry) { return entry.name; });
    };

    const inventory = function (names) {
        const all = document.getElementsByTagName("*").length;
        const panels = lib.panel && typeof lib.panel.attached === "function" ? lib.panel.attached() : [];
        let inApps = 0;

        log("loader " + lib.VERSION + " on " + location.pathname + ", " + names.length + " apps on, " + panels.length + " panels attached ("
            + panels.filter(function (panel) { return panel.window; }).length + " of them windows), " + all + " elements on the page");

        names.forEach(function (name) {
            const root = document.getElementById(name);
            const count = root ? root.getElementsByTagName("*").length + 1 : 0;

            inApps += count;
            log("  " + pad(name, NAME_PAD) + (root ? count + " elements" : "no root of its own") + (loader.running(name) ? "" : " (not running)")
                + (panels.some(function (panel) { return panel.owner === name; }) ? ", loader panel" : ""));
        });

        log("  " + pad("all apps' roots", NAME_PAD) + inApps + " elements of " + all + " (the rest is the game's HUD, the drawer and loader windows)");
    };

    // ---- 2. who runs every frame ---------------------------------------------------

    /**
     * Every animation-frame callback requested while this runs, timed and counted by owner.
     * The stock bundle and the loader's loop both look `requestAnimationFrame` up at each
     * call, so replacing the global sees chains that were already running.
     */
    const census = function (then) {
        const rows = {};
        const realRect = Element.prototype.getBoundingClientRect;
        const realCreate = document.createElement;
        const realTimeout = window.setTimeout;
        const realInterval = window.setInterval;
        let frames = 0;
        let lastStamp = -1;
        let reads = 0;
        let made = 0;
        let timers = 0;
        let current = null;

        const row = function (name) {
            if (!rows[name]) { rows[name] = { name: name, calls: 0, ms: 0, reads: 0 }; }

            return rows[name];
        };

        window.requestAnimationFrame = function (fn) {
            const name = fn && fn.aceOwner ? "app: " + fn.aceOwner : (fn && fn.name ? "fn: " + fn.name : "anonymous");

            return realRaf.call(window, function (stamp) {
                const entry = row(name);
                const outer = current;
                const t0 = Date.now();

                if (stamp !== lastStamp) {
                    lastStamp = stamp;
                    frames += 1;
                }

                current = entry;

                try {
                    return fn(stamp);
                } finally {
                    entry.calls += 1;
                    entry.ms += Date.now() - t0;
                    current = outer;
                }
            });
        };
        undo.push(function () { window.requestAnimationFrame = realRaf; });

        Element.prototype.getBoundingClientRect = function () {
            reads += 1;

            if (current) { current.reads += 1; }

            return realRect.apply(this, arguments);
        };
        undo.push(function () { Element.prototype.getBoundingClientRect = realRect; });

        document.createElement = function (tag) {
            made += 1;

            return realCreate.call(document, tag);
        };
        undo.push(function () { document.createElement = realCreate; });

        window.setTimeout = function (fn, ms) {
            timers += 1;

            return realTimeout.call(window, fn, ms);
        };
        window.setInterval = function (fn, ms) {
            timers += 1;

            return realInterval.call(window, fn, ms);
        };
        undo.push(function () {
            window.setTimeout = realTimeout;
            window.setInterval = realInterval;
        });

        realTimeout.call(window, function () {
            const list = Object.keys(rows).map(function (key) { return rows[key]; });
            let scriptMs = 0;
            let calls = 0;

            unwrap();
            list.sort(function (a, b) { return b.ms - a.ms || b.calls - a.calls; });
            list.forEach(function (entry) {
                scriptMs += entry.ms;
                calls += entry.calls;
            });

            log("every frame, over " + frames + " frames: " + round(calls / frames, 1) + " callbacks and " + round(scriptMs / frames, 2)
                + " ms of script per frame (" + round(scriptMs / frames / FRAME_MS * 100, 1) + " % of a " + FRAME_MS + " ms frame), "
                + round(reads / frames, 2) + " layout reads, " + round(made / frames, 2) + " elements made, "
                + round(timers / (CENSUS_MS / MS_PER_S), 1) + " timers set per second");

            list.forEach(function (entry) {
                log("  " + pad(entry.name, NAME_PAD) + round(entry.calls / frames, 2) + " calls/frame, " + round(entry.ms / frames, 3) + " ms/frame, "
                    + round(entry.reads / frames, 2) + " layout reads/frame");
            });

            then();
        }, CENSUS_MS);
    };

    // ---- 3 and 4. the whole set, then each app -------------------------------------

    const wholeSet = function (names, then) {
        phase("everything on", SAMPLE_MS, function (first) {
            names.forEach(function (name) { stopApp(name, false); });

            phase("all apps stopped, still drawn", SAMPLE_MS, function () {
                // the ones that could be stopped are stopped already: this only hides
                names.forEach(function (name) {
                    const root = document.getElementById(name);

                    if (root) {
                        hidden.push({ root: root });
                        root.style.display = "none";
                    }
                });

                phase("all apps stopped and hidden", SAMPLE_MS, function () {
                    startAgain();

                    phase("everything on again (control)", SAMPLE_MS, function (last) {
                        log("control: the game moved " + round(last.game - first.game, 1) + " fps between the first and last reading with nothing changed;"
                            + " a difference smaller than that above means nothing");
                        then();
                    });
                });
            });
        });
    };

    const eachApp = function (names, index, then) {
        if (index >= names.length) {
            then();

            return;
        }

        stopApp(names[index], true);

        phase("without " + names[index], APP_SAMPLE_MS, function () {
            startAgain();
            eachApp(names, index + 1, then);
        });
    };

    // ---- 5. the loader's own hot paths ---------------------------------------------

    /** Microseconds per call of `fn`, from `calls` of them in a row; the empty loop is taken off by the caller. */
    const perCall = function (calls, fn) {
        const t0 = Date.now();
        let i;

        for (i = 0; i < calls; i += 1) { fn(i); }

        return (Date.now() - t0) * MS_PER_S / calls;
    };

    const hotPaths = function () {
        const nothing = perCall(BATCH_CALLS, function () { return 0; });
        const report = function (label, calls, fn) {
            try {
                log("  " + pad(label, NAME_PAD + 8) + round(Math.max(0, perCall(calls, fn) - nothing), 3) + " us per call");
            } catch (e) {
                log("  " + pad(label, NAME_PAD + 8) + "could not be measured: " + lib.errorText(e));
            }
        };
        const probe = document.createElement("div");
        const host = document.querySelector(".absolutecenter") || document.body;
        let panel = null;
        let event = null;

        log("the loader's own work, per call (empty call " + round(nothing, 3) + " us, already taken off):");
        report("hudHidden()", BATCH_CALLS, function () { return lib.hudHidden(); });
        report("section() with no profiler", BATCH_CALLS, function () { return lib.section("x", function () { return 0; }); });

        try {
            probe.style.cssText = "position:absolute;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;";
            host.appendChild(probe);
            panel = lib.panel.attach(probe, { log: function () { return null; } });
            panel.restored = true;
            report("panel.update(), a settled app panel", BATCH_CALLS, function (i) { lib.panel.update(panel, i); });
            panel.settle = true;
            report("panel.update(), an open window", BATCH_CALLS / 20, function (i) { lib.panel.update(panel, i); });
        } catch (e) {
            log("  panel.update could not be measured: " + lib.errorText(e));
        }

        if (panel) { lib.safely("[perfpass] probe panel", function () { lib.panel.detach(panel); }); }

        if (probe.parentNode) { probe.parentNode.removeChild(probe); }

        try {
            event = new MouseEvent("mousemove", { clientX: Math.round(window.innerWidth / 2), clientY: Math.round(window.innerHeight / 2), bubbles: true });
        } catch (e) {
            log("  a mouse move could not be made here (" + lib.errorText(e) + "): its cost is not measured");
        }

        if (event) {
            report("one mouse move, whole page", MOVE_CALLS, function () { window.dispatchEvent(event); });
            log("  (a mouse move runs every listener on the page: one per attached panel, the drawer's, the game's and other mods')");
        }

        report("localStorage.setItem, small value", LOCAL_WRITES, function (i) { localStorage.setItem(LOCAL_KEY, "{\"n\":" + i + "}"); });
        lib.safely("[perfpass] scratch key", function () { localStorage.removeItem(LOCAL_KEY); });
    };

    // ---- 6. what a save costs ------------------------------------------------------

    /** The worst frame gap in the next `ms`, after running `before` (or nothing). */
    const worstAfter = function (ms, before, done) {
        if (before) { before(); }

        measure(ms, function (s) { done(s.worst); });
    };

    const saves = function (then) {
        const persist = lib.persist;
        const value = persist && persist.storeLoaded() ? persist.readStore(OPTIONS_KEY) : null;
        const withSave = [];
        const without = [];
        const round2 = function (index) {
            if (index >= SAVE_ROUNDS) {
                log("a save of the game's storage: worst frame in the " + SAVE_WATCH_MS + " ms after it " + withSave.join(", ")
                    + " ms; the same wait with no save " + without.join(", ") + " ms");
                then();

                return;
            }

            window.setTimeout(function () {
                worstAfter(SAVE_WATCH_MS, null, function (quiet) {
                    without.push(round(quiet, 0));

                    window.setTimeout(function () {
                        worstAfter(SAVE_WATCH_MS, function () { persist.writeStore(OPTIONS_KEY, value); }, function (worst) {
                            withSave.push(round(worst, 0));
                            round2(index + 1);
                        });
                    }, SAVE_GAP_MS);
                });
            }, SAVE_GAP_MS);
        };

        if (value === null || value === undefined) {
            log("a save of the game's storage: not measured (the storage is not loaded, or the loader has nothing stored there yet)");
            then();

            return;
        }

        round2(0);
    };

    // ---- the run -------------------------------------------------------------------

    const names = runningApps();
    const finish = function () {
        startAgain();
        unwrap();
        log("done -- everything is back as it was");
    };
    const guarded = function (what, fn) {
        return function () {
            try {
                fn.apply(null, arguments);
            } catch (e) {
                log(what + " failed: " + lib.errorText(e));
                finish();
            }
        };
    };

    log("start: about three minutes; sit still and leave the mouse alone");

    guarded("inventory", function () {
        inventory(names);

        census(guarded("whole set", function () {
            wholeSet(names, guarded("each app", function () {
                eachApp(names, 0, guarded("hot paths", function () {
                    hotPaths();
                    saves(guarded("finish", finish));
                }));
            }));
        }));
    })();
}());
