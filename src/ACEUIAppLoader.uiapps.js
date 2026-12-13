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
 * Only on settings.html, the page that serves Settings in the menus and in a session.
 */
ACEUIAppLoader.uiapps = (function () {

    const SETTINGS_PAGE = "settings.html";
    const OWNER = "UI APPS";
    const TITLE = "INSTALLED APPS";
    const DEV_LABEL = "Developer apps";
    const DEV_NOTE = "tools for making apps";
    const EMPTY_TEXT = "No apps installed. Unzip an app into Saved Games\\ACE and it appears here.";

    /** What the loader's status of an app that did not load means to a player. */
    const PROBLEMS = {
        missing: "not loaded: its app.json is missing",
        invalid: "not loaded: its app.json is not valid",
        failed: "not loaded: one of its scripts failed"
    };

    const HUD_PAGE = "hud.html";
    const ANY_PAGE = "*";

    /** The line under a problem, and the info line: the stock header's ink, smaller. */
    const LINE_STYLE = { padding: "0.4em 0", fontSize: "0.85em", opacity: "0.7" };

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

    const titleOf = function (entry) {
        return (entry.info && entry.info.title) || entry.name;
    };

    const noteOf = function (entry) {
        const info = entry.info || {};

        return (info.version ? info.version + ", " : "") + whereText(info);
    };

    const isDeveloperApp = function (entry) {
        return Boolean(entry.info && entry.info.developer);
    };

    /** "ACE UI App Loader 0.28.0, for game 0.9.1+release.6": what a bug report needs first. */
    const infoText = function () {
        return "ACE UI App Loader " + ACEUIAppLoader.VERSION
            + (ACEUIAppLoader.builtFor ? ", for game " + ACEUIAppLoader.builtFor : "");
    };

    const line = function (text) {
        return ACEUIAppLoader.dom.make("div", LINE_STYLE, text);
    };

    const byTitle = function (a, b) {
        return titleOf(a).toLowerCase() < titleOf(b).toLowerCase() ? -1 : 1;
    };

    /**
     * Fill `body` with the apps in `entries` (the loader's list for this page) and wire `ctx`
     * (from pages.settingsSection) so Apply writes the switches and Cancel puts them back.
     * Returns what it built, for the tests: { toggles: { name: node }, devToggle, devBox }.
     */
    const fill = function (body, ctx, entries) {
        const pages = ACEUIAppLoader.pages;
        const drawer = ACEUIAppLoader.drawer;
        const pending = { apps: {}, developer: drawer.developerShown(), devTouched: false };
        const built = { toggles: {}, devToggle: null, devBox: null };
        const players = entries.filter(function (entry) { return !isDeveloperApp(entry); }).sort(byTitle);
        const developers = entries.filter(isDeveloperApp).sort(byTitle);

        const row = function (entry, parent) {
            if (PROBLEMS[entry.status]) {
                parent.appendChild(line(titleOf(entry) + ": " + PROBLEMS[entry.status]));

                return;
            }

            const node = pages.toggle({
                label: titleOf(entry),
                note: noteOf(entry),
                value: drawer.switchOf(entry.name),
                owner: OWNER,
                onChange: function (on) {
                    pending.apps[entry.name] = on;
                    ctx.markDirty();
                }
            });

            built.toggles[entry.name] = node;
            parent.appendChild(node);
        };

        if (!players.length && !developers.length) { body.appendChild(line(EMPTY_TEXT)); }

        players.forEach(function (entry) { row(entry, body); });

        if (developers.length) {
            const devBox = document.createElement("div");
            const showDevBox = function () { devBox.style.display = pending.developer ? "" : "none"; };

            built.devToggle = pages.toggle({
                label: DEV_LABEL,
                note: DEV_NOTE,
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

        ctx.onApply(function () {
            const changed = Object.keys(pending.apps);

            // Apply saves the whole page: with nothing of ours changed, write nothing -- and the
            // developer switch only when it was flipped, never a value read before adoption
            if (!changed.length && !pending.devTouched) { return; }

            drawer.setSwitches(pending.apps, pending.devTouched ? pending.developer : null);
            log("applied: " + (changed.map(function (name) { return name + " " + (pending.apps[name] ? "on" : "off"); }).join(", ") || "no app switches")
                + (pending.devTouched ? ", developer apps " + (pending.developer ? "on" : "off") : ""));
            pending.apps = {};
            pending.devTouched = false;
        });

        ctx.onCancel(function () {
            Object.keys(pending.apps).forEach(function (name) {
                if (built.toggles[name]) { pages.setToggle(built.toggles[name], drawer.switchOf(name)); }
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

                body.appendChild(line(infoText()));
                body.appendChild(list);
                ACEUIAppLoader.ready(function (apps) {
                    ACEUIAppLoader.safely("[uiapps] listing the apps", function () { fill(list, ctx, apps || []); });
                });
            }
        });
    };

    if (ACEUIAppLoader.page === SETTINGS_PAGE && ACEUIAppLoader.pages) { register(); }

    return {
        SETTINGS_PAGE: SETTINGS_PAGE,
        TITLE: TITLE,
        PROBLEMS: PROBLEMS,
        whereText: whereText,
        noteOf: noteOf,
        infoText: infoText,
        fill: fill,
        register: register
    };
}());
