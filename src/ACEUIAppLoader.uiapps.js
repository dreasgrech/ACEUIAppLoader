/**
 * ACEUIAppLoader.uiapps -- the loader's own section on the UI APPS tab in Settings >
 * Gameplay: every installed app, with its switch.
 *
 * The app drawer is the HUD's: in the car there is no menu to put anything in. In the menus
 * there is, so this is where a player sees what is installed and switches it -- with the
 * game's own Off / On sliders, on the game's own Settings page, under its rules: changes wait
 * for Apply, Cancel puts them back, and leaving with changes asks first.
 *
 * The switches are the drawer's (ACEUIAppLoader.drawer.setSwitches), kept in the game's own
 * storage so the HUD reads what this wrote. An app switched off here stops on the HUD the next
 * time the HUD loads -- at once when the player resumes driving -- and is not loaded at all on
 * the menu pages from then on. Developer apps sit behind the same "Developer apps" switch as in
 * the drawer. An app that did not load is listed with the reason instead of a switch.
 *
 * An app that runs in the car has four places instead of Off / On: OFF, ON, RACING ONLY and
 * FREE ROAM ONLY, since 0.10.1 has two HUDs and an app may belong on one (a delta bar on a free
 * roam drive). The drawer keeps them (ACEUIAppLoader.drawer.placeOf / setSwitches).
 *
 * It looks like the stock tab beside it because it is built the same way: a section heading and
 * one-line rows. Since 0.10.1 the stock rows sit flush (no margin), so anything on a second line
 * runs into the next row: an app's version and where it runs go to the stock hint bar when its
 * row is under the pointer or the focus, as the game's own explanations do, and the loader's
 * version is a quiet line at the foot.
 *
 * Only on settings.html, the page that serves Settings in the menus and in a session.
 */
ACEUIAppLoader.uiapps = (function () {

    const SETTINGS_PAGE = "settings.html";
    const OWNER = "UI APPS";
    const TITLE = "APPS";
    const DEV_TITLE = "DEVELOPER APPS";
    const LOADER_TITLE = "LOADER";
    const BAR_LABEL = "Game update warning";
    const BAR_HINTS = {
        on: "On: after a big game update, a red bar in the car says the loader needs updating. Small patches never show it",
        off: "Off: no red bar after any game update. The line below still says which game version the loader is for"
    };
    /** The loader's other option: its apps' scripts handed to the game a few at a time (loader.js, planTogether). */
    const FAST_LABEL = "Load apps faster (experimental)";
    const FAST_HINTS = {
        on: "On: apps are handed to the game a few at a time, so they are all there sooner when a session starts. From the next screen on. Switch it off if an app misbehaves",
        off: "Off: apps load one after another, as they always did"
    };
    const FAST_WHY = ". It switched itself off: ";
    /** The version line when the game has been updated since this loader was built: the stock amber, so it is seen. */
    const BEHIND_COLOUR = "#fabc3c";
    const DEV_LABEL = "Show developer apps";
    const DEV_HINT = "Tools for making apps: a console, a profiler, a probe of what the game's UI can do";
    /** Stock class for a section heading in a settings panel (the stock tab's GENERAL, REPLAY). */
    const HEADER_CLASS = "header-label";
    const EMPTY_TEXT = "No apps installed. Unzip an app into Saved Games\\ACE and it appears here.";

    /** What the loader's status of an app that did not load means to a player. */
    const PROBLEMS = {
        missing: "not loaded: its app.json is missing",
        invalid: "not loaded: its app.json is not valid",
        failed: "not loaded: one of its scripts failed"
    };

    const HUD_PAGE = "hud.html";
    const ANY_PAGE = "*";

    /** What the slider shows for each of the drawer's places. */
    const PLACE_LABELS = { off: "OFF", on: "ON", racing: "RACING ONLY", freeroam: "FREE ROAM ONLY" };
    /** What each place means, for the hint bar: the row under the pointer says what its value does. */
    const PLACE_HINTS = {
        off: "Off: not shown anywhere",
        on: "On: shown in racing sessions and in free roam",
        racing: "Racing only: shown in racing sessions, hidden in free roam",
        freeroam: "Free roam only: shown in free roam, hidden in racing sessions"
    };
    const SWITCH_HINTS = { on: "On", off: "Off: not loaded" };
    /** Under the APPS heading: what the rows are for, once, so no row has to say it. */
    const INTRO_TEXT = "Choose where each app is shown: in racing sessions, in free roam, in both (ON), or not at all. Press Apply to save.";
    /** At the foot: the other place the same switches are, and how it differs. */
    const DRAWER_TEXT = "In the car, the app drawer at the screen edge switches an app on or off for the session type you are in.";

    /**
     * A row that is text, not a switch (an app that did not load, the empty list): the height and
     * inset of a stock row, dimmed. Pixel-free and calc-free: inline calc is not applied in Cohtml.
     */
    const LINE_STYLE = { display: "flex", alignItems: "center", height: "2.5rem", padding: "0 0.5rem", fontSize: "1.125rem", opacity: "0.6" };
    /** The loader's own version, at the foot of the section: what a bug report needs, kept out of the way. */
    const FOOT_STYLE = { marginTop: "2rem", padding: "0 0.5rem", fontSize: "0.9rem", opacity: "0.45" };
    /** A sentence of explanation: quieter than a row, louder than the version line; wraps on its own. */
    const TEXT_STYLE = { padding: "0 0.5rem", marginBottom: "0.75rem", fontSize: "1rem", opacity: "0.7" };

    const log = function (message) {
        ACEUIAppLoader.log("[uiapps] " + message);
    };

    /** Where an app runs, in the player's words, from its app.json `pages`. */
    const whereText = function (info) {
        const pages = info && Array.isArray(info.pages) && info.pages.length ? info.pages : [HUD_PAGE];

        if (pages.indexOf(ANY_PAGE) >= 0) { return "on every page"; }

        const car = pages.indexOf(HUD_PAGE) >= 0;
        const menus = pages.some(function (page) { return page !== HUD_PAGE; });

        if (car && menus) { return "in the car and the menus"; }

        return car ? "in the car" : "in the menus";
    };

    /** Whether an app runs in the car, and so has a place rather than an Off / On switch. */
    const inTheCar = function (info) {
        const pages = info && Array.isArray(info.pages) && info.pages.length ? info.pages : [HUD_PAGE];

        return pages.indexOf(HUD_PAGE) >= 0 || pages.indexOf(ANY_PAGE) >= 0;
    };

    /**
     * The drawer's places in the order the slider offers them: Off at one end, On at the
     * other, the places for one HUD between. A slider at its far end then means "shown
     * everywhere", as a full bar reads. What is stored is the place's name, never its position
     * on the slider, so nothing saved means something else for this order. `drawer.PLACES`
     * keeps the order it has always had: apps may read it.
     */
    const placeOrder = function () {
        const drawer = ACEUIAppLoader.drawer;
        const ends = [drawer.PLACE_OFF, drawer.PLACE_ON];
        const has = function (place) { return drawer.PLACES.indexOf(place) >= 0; };

        return ends.slice(0, 1).filter(has)
            .concat(drawer.PLACES.filter(function (place) { return ends.indexOf(place) < 0; }))
            .concat(ends.slice(1).filter(has));
    };

    const placeLabels = function () {
        return placeOrder().map(function (place) { return PLACE_LABELS[place]; });
    };

    const titleOf = function (entry) {
        return (entry.info && entry.info.title) || entry.name;
    };

    /** "Version 0.8.6, runs in the car": the hint bar's line for an app's row. */
    const noteOf = function (entry) {
        const info = entry.info || {};

        return (info.version ? "Version " + info.version + ", runs " : "Runs ") + whereText(info);
    };

    /** The hint bar's line for an app's row at a value: what the value does, then the version. `place` is one of the drawer's PLACES, or a boolean for an Off / On app. */
    const hintOf = function (entry, place) {
        const info = entry.info || {};
        const what = typeof place === "boolean"
            ? (place ? SWITCH_HINTS.on + ": runs " + whereText(info) : SWITCH_HINTS.off)
            : PLACE_HINTS[place];

        // what it took the place of, where the loader saw a different app arrive under the same name (ACEUIAppLoader.names)
        const names = ACEUIAppLoader.names;
        const was = names && typeof names.hintOf === "function" ? names.hintOf(entry.name) : "";

        return what + (info.version ? "  (version " + info.version + ")" : "") + (was ? "  \u2014 " + was : "");
    };

    const isDeveloperApp = function (entry) {
        return Boolean(entry.info && entry.info.developer);
    };

    /** "ACE UI App Loader 0.28.0, for game 0.9.1+release.6": what a bug report needs first. */
    const infoText = function () {
        return "ACE UI App Loader " + ACEUIAppLoader.VERSION
            + (ACEUIAppLoader.builtFor ? ", for game " + ACEUIAppLoader.builtFor : "");
    };

    /** Whether the game has been updated since this loader was built, by a patch or by more. */
    const behind = function () {
        const loader = ACEUIAppLoader.loader;

        return Boolean(loader && loader.gameMove() !== loader.GAME_SAME);
    };

    /** The version line when the game has moved: what is running, and what to do about it. */
    const behindText = function () {
        const model = window.ModelUIState;

        return infoText() + ". You are running game " + (model ? model.game_version : "?") + ": check for a newer loader.";
    };

    const line = function (text) {
        return ACEUIAppLoader.dom.make("div", LINE_STYLE, text);
    };

    const heading = function (text) {
        const node = document.createElement("div");

        node.className = HEADER_CLASS;
        node.textContent = text;

        return node;
    };

    const byTitle = function (a, b) {
        return titleOf(a).toLowerCase() < titleOf(b).toLowerCase() ? -1 : 1;
    };

    /** A name as the loader compares names: the engine finds a folder whatever the case. */
    const nameKey = function (name) {
        return String(name).toLowerCase();
    };

    /**
     * The players' apps in the order of the list: the ones in no pack first, by title, then each
     * pack's under the pack's title, by title. `[{ name, title, entries }]`, the first with neither;
     * a group with nothing in it is left out. An app is of a pack when the pack lists it, a
     * marker of its own or not, and of the first pack that does.
     */
    const grouped = function (players, packs) {
        const groups = [{ name: "", title: "", entries: [] }];
        const groupOf = Object.create(null);

        (Array.isArray(packs) ? packs : []).forEach(function (pack) {
            if (!pack || !Array.isArray(pack.listed)) { return; }

            const group = { name: String(pack.name || ""), title: String(pack.title || pack.name || ""), entries: [] };

            groups.push(group);
            pack.listed.forEach(function (name) {
                if (!groupOf[nameKey(name)]) { groupOf[nameKey(name)] = group; }
            });
        });

        players.forEach(function (entry) {
            (groupOf[nameKey(entry.name)] || groups[0]).entries.push(entry);
        });

        return groups.filter(function (group) { return group.entries.length > 0; }).sort(function (a, b) {
            if (!a.title || !b.title) { return a.title ? 1 : (b.title ? -1 : 0); }

            return a.title.toLowerCase() < b.title.toLowerCase() ? -1 : 1;
        });
    };

    /**
     * Fill `body` with the apps in `entries` (the loader's list for this page) and wire `ctx`
     * (from pages.settingsSection) so Apply writes the switches and Cancel puts them back.
     * `packs` is the loader's list of packs (`loader.packs`), the loader's own when not given:
     * a pack's apps stand together under its title.
     * Returns what it built, for the tests: { toggles: { name: node }, devToggle, devBox }.
     */
    const fill = function (body, ctx, entries, packs) {
        const pages = ACEUIAppLoader.pages;
        const drawer = ACEUIAppLoader.drawer;
        const pending = { apps: {}, developer: drawer.developerShown(), devTouched: false };
        const built = { toggles: {}, placed: {}, devToggle: null, devBox: null };
        const players = entries.filter(function (entry) { return !isDeveloperApp(entry); }).sort(byTitle);
        const developers = entries.filter(isDeveloperApp).sort(byTitle);

        const row = function (entry, parent) {
            if (PROBLEMS[entry.status]) {
                // the loader's own words for an app whose script stopped, where it has them
                parent.appendChild(line(titleOf(entry) + " \u2014 " + (typeof entry.problem === "string" && entry.problem ? entry.problem : PROBLEMS[entry.status])));

                return;
            }

            const placed = inTheCar(entry.info);
            // the hint says what the value on the row does, the one waiting for Apply included
            const shown = function () {
                if (Object.prototype.hasOwnProperty.call(pending.apps, entry.name)) { return pending.apps[entry.name]; }

                return placed ? drawer.placeOf(entry.name) : drawer.switchOf(entry.name);
            };
            const hint = function () { return hintOf(entry, shown()); };
            const changed = function (to) {
                pending.apps[entry.name] = to;
                pages.showTooltip(hint());
                ctx.markDirty();
            };
            const node = placed
                ? pages.slider({
                    label: titleOf(entry),
                    tooltip: hint,
                    values: placeLabels(),
                    value: PLACE_LABELS[drawer.placeOf(entry.name)],
                    owner: OWNER,
                    onChange: function (value, index) { changed(placeOrder()[index]); }
                })
                : pages.toggle({
                    label: titleOf(entry),
                    tooltip: hint,
                    value: drawer.switchOf(entry.name),
                    owner: OWNER,
                    onChange: changed
                });

            built.toggles[entry.name] = node;
            built.placed[entry.name] = placed;
            parent.appendChild(node);
        };

        if (!players.length && !developers.length) {
            body.appendChild(line(EMPTY_TEXT));
        } else {
            body.appendChild(ACEUIAppLoader.dom.make("div", TEXT_STYLE, INTRO_TEXT));
        }

        const known = packs || (ACEUIAppLoader.loader ? ACEUIAppLoader.loader.packs : null);

        grouped(players, known).forEach(function (group) {
            if (group.title) { body.appendChild(heading(group.title.toUpperCase())); }

            group.entries.forEach(function (entry) { row(entry, body); });
        });

        if (developers.length) {
            const devBox = document.createElement("div");
            const showDevBox = function () { devBox.style.display = pending.developer ? "" : "none"; };

            body.appendChild(heading(DEV_TITLE));
            built.devToggle = pages.toggle({
                label: DEV_LABEL,
                tooltip: DEV_HINT,
                value: pending.developer,
                owner: OWNER,
                onChange: function (on) {
                    pending.developer = on;
                    pending.devTouched = true;
                    showDevBox();
                    ctx.markDirty();
                }
            });
            body.appendChild(built.devToggle);
            developers.forEach(function (entry) { row(entry, devBox); });
            body.appendChild(devBox);
            built.devBox = devBox;
            showDevBox();

            ctx.onCancel(function () {
                pending.developer = drawer.developerShown();
                pending.devTouched = false;
                pages.setToggle(built.devToggle, pending.developer);
                showDevBox();
            });
        }

        // the loader's own option: whether a big game update may put the red bar on the HUD
        const loader = ACEUIAppLoader.loader;
        const bar = { was: loader.updateBarOn(), now: loader.updateBarOn() };
        const barHint = function () { return bar.now ? BAR_HINTS.on : BAR_HINTS.off; };

        body.appendChild(heading(LOADER_TITLE));
        built.barToggle = pages.toggle({
            label: BAR_LABEL,
            tooltip: barHint,
            value: bar.now,
            owner: OWNER,
            onChange: function (on) {
                bar.now = on;
                pages.showTooltip(barHint());
                ctx.markDirty();
            }
        });
        body.appendChild(built.barToggle);
        ctx.onApply(function () {
            if (bar.now === bar.was) { return; }

            bar.was = loader.setUpdateBar(bar.now);
            log("applied: game update warning " + (bar.was ? "on" : "off"));
        });
        ctx.onCancel(function () {
            bar.now = bar.was;
            pages.setToggle(built.barToggle, bar.was);
        });

        // and whether its apps are handed to the game a few at a time; a loader without the call has no such switch
        if (typeof loader.togetherOn === "function") {
            const fast = { was: loader.togetherOn(), now: loader.togetherOn() };
            const fastHint = function () {
                const why = fast.now ? "" : loader.togetherWhy();

                return fast.now ? FAST_HINTS.on : FAST_HINTS.off + (why ? FAST_WHY + why : "");
            };

            built.fastToggle = pages.toggle({
                label: FAST_LABEL,
                tooltip: fastHint,
                value: fast.now,
                owner: OWNER,
                onChange: function (on) {
                    fast.now = on;
                    pages.showTooltip(fastHint());
                    ctx.markDirty();
                }
            });
            body.appendChild(built.fastToggle);
            ctx.onApply(function () {
                if (fast.now === fast.was) { return; }

                fast.was = loader.setTogether(fast.now, fast.now ? undefined : "switched off in UI APPS");
                log("applied: load apps faster " + (fast.was ? "on" : "off"));
            });
            ctx.onCancel(function () {
                fast.now = fast.was;
                pages.setToggle(built.fastToggle, fast.was);
            });
        }

        ctx.onApply(function () {
            const changed = Object.keys(pending.apps);

            // Apply saves the whole page: with nothing of ours changed, write nothing -- and the
            // developer switch only when it was flipped, never a value read before adoption
            if (!changed.length && !pending.devTouched) { return; }

            drawer.setSwitches(pending.apps, pending.devTouched ? pending.developer : null);
            log("applied: " + (changed.map(function (name) {
                const to = pending.apps[name];

                return name + " " + (typeof to === "string" ? to : (to ? "on" : "off"));
            }).join(", ") || "no app switches")
                + (pending.devTouched ? ", developer apps " + (pending.developer ? "on" : "off") : ""));
            pending.apps = {};
            pending.devTouched = false;
        });

        ctx.onCancel(function () {
            Object.keys(pending.apps).forEach(function (name) {
                if (!built.toggles[name]) { return; }

                if (built.placed[name]) {
                    pages.setValue(built.toggles[name], PLACE_LABELS[drawer.placeOf(name)]);
                } else {
                    pages.setToggle(built.toggles[name], drawer.switchOf(name));
                }
            });
            pending.apps = {};
        });

        return built;
    };

    /** The section itself; the app list arrives once the loader has looked at every app. */
    const register = function () {
        return ACEUIAppLoader.pages.settingsSection({
            owner: OWNER,
            title: TITLE,
            build: function (body, ctx) {
                const list = document.createElement("div");

                body.appendChild(list);
                body.appendChild(ACEUIAppLoader.dom.make("div", Object.assign({}, FOOT_STYLE, { opacity: TEXT_STYLE.opacity }), DRAWER_TEXT));
                const version = ACEUIAppLoader.dom.make("div", Object.assign({}, FOOT_STYLE, { marginTop: "0.5rem" }), infoText());

                body.appendChild(version);
                ACEUIAppLoader.ready(function (apps) {
                    ACEUIAppLoader.safely("[uiapps] listing the apps", function () { fill(list, ctx, apps || []); });

                    // by now the game has said its version: a loader left behind by an update says so here
                    if (behind()) {
                        version.textContent = behindText();
                        ACEUIAppLoader.dom.css(version, { color: BEHIND_COLOUR, opacity: "1" });
                    }
                });
            }
        });
    };

    if (ACEUIAppLoader.page === SETTINGS_PAGE && ACEUIAppLoader.pages) { register(); }

    return {
        SETTINGS_PAGE: SETTINGS_PAGE,
        TITLE: TITLE,
        DEV_TITLE: DEV_TITLE,
        LOADER_TITLE: LOADER_TITLE,
        behind: behind,
        behindText: behindText,
        PROBLEMS: PROBLEMS,
        PLACE_LABELS: PLACE_LABELS,
        placeOrder: placeOrder,
        PLACE_HINTS: PLACE_HINTS,
        INTRO_TEXT: INTRO_TEXT,
        hintOf: hintOf,
        inTheCar: inTheCar,
        whereText: whereText,
        noteOf: noteOf,
        infoText: infoText,
        fill: fill,
        grouped: grouped,
        register: register
    };
}());
