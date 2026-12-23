/**
 * ACEUIAppLoader.nav -- an app's own screen in the game's pad and keyboard navigation.
 *
 *     let screen = null;
 *
 *     const open = function () {
 *         showMyScreen();
 *         screen = ACEUIAppLoader.nav.section("myapp", {
 *             selector: "#myapp .item",
 *             restrict: "self-only",
 *             onCancel: function () { close(); return true; }
 *         });
 *         screen.focus();
 *     };
 *
 *     const close = function () {
 *         hideMyScreen();
 *         if (screen) { screen.leave(); screen = null; }
 *     };
 *
 * A section is made when the screen opens and left when it closes: `leave` is final.
 *
 * The game's menus are driven by a library of its own, `window.SpatialNavigation`: every
 * screen registers a "section" (a selector), the library moves the focus between the elements
 * of the sections, Confirm sends `sn:enter-down` to the focused element, and Back reaches the
 * page as a window event, "ui.action" with the detail "cancel". Three apps by other authors
 * made a screen of their own work with a pad, in three ways and some 900 lines (survey,
 * 2026-12-20). What each of them met is dealt with here once:
 *
 *   - THE GAME WIPES ITS SECTIONS on some page changes (`SpatialNavigation.clear()`), an app's
 *     with them. A section made here is put back before the game acts on the next menu
 *     action, where the loader hears that action first (it does where the library came in
 *     with the game's cohtml.js).
 *   - A NEW ELEMENT CANNOT BE FOCUSED until the page has laid it out. `focus` tries again
 *     for a moment, and stops trying when the player uses the menu controls.
 *   - CONFIRM sends an event an ordinary element does not know. For an element of a section
 *     made here that is not one of the game's own components, Confirm is a press
 *     (`ACEUIAppLoader.dom.press`): what a click does, Confirm does. So an element of a
 *     section must not ALSO listen for `sn:enter-down`, or it acts twice.
 *   - BACK CANNOT BE TAKEN BY LISTENING FOR IT. Listeners on window are called in the order
 *     they were added, a capture listener like any other, and one added later cannot stop the
 *     event for the game's own (measured in the game, 2026-12-21). One app replaces a function
 *     of the game's for that reason; two apps doing so would undo each other. The loader is
 *     loaded before the game's script, so the listener it adds here stands in front of every
 *     listener the game's pages add, and can hand Back to an app first. Where the library got
 *     in by the HUD page alone (see `ACEUIAppLoader.via`) it is in front as well: the page's
 *     script tag runs before the HUD's own parts add their listeners (measured in the game on
 *     a build with no cohtml.js part, 2026-12-23: Back taken twice with the game doing
 *     nothing, the pause menu not opening). What cannot be promised there is another mod's
 *     own listeners, which that mod's script may add earlier. And an app that has replaced
 *     the game's function stands in front of this as of everything.
 *   - ESCAPE IS BACK AND MENU AT ONCE (measured on every page tried, 2026-12-21: the two
 *     actions in the same millisecond). On the HUD the Menu half pauses the game. So when a
 *     section took Back, a Menu that comes right with it is kept from the page as well:
 *     Escape closes the app's screen and nothing more.
 *   - THE FOCUS IS SHOWN BY THE GAME: its navigation draws its focus box round whatever it
 *     focuses, an app's element included (`no-extra-indicator` on an element says not to).
 *
 * Seen in the game with a test screen on the main menu, the pause menu, and the HUD page both
 * in the pits (the setup screen) and in the car (2026-12-21): moves, Confirm and the focus
 * box; Back taken twice with the game doing nothing, the pause menu not opening from the HUD;
 * the third Back, not taken, doing what it always does. Two things that session showed besides:
 *
 *   - IN THE CAR THE KEYBOARD SENDS NO DIRECTIONS AND NO CONFIRM. The arrow keys are the seat
 *     there. A controller's D-pad does send them in the car (measured with an Xbox controller,
 *     2026-12-23), so a section there works with a pad and not with the keyboard. Back and
 *     Menu arrived on every page tried, from both.
 *   - ON A CONTROLLER, B IS BACK AND START IS MENU, each alone (same session). Only the
 *     keyboard's Escape is the two at once.
 *   - A SECTION DOES NOT TAKE THE FOCUS BY BEING MADE. A page that has just loaded focuses an
 *     element of its own a moment later, after anything an app focused. Call `focus` when
 *     the app's screen opens, which is when the player asked for it.
 *
 * A DIALOG COMES FIRST: while the game's dialog is open (the body then has the class
 * "ks-modaldialog-active", which the game's own pages go by as well), Back is the dialog's and
 * no section is asked. See ACEUIAppLoader.dialog. So does THE HIDDEN UI: while the game's own
 * button has hidden it (the body has "hide-ui"), Back brings it back and no section is asked.
 *
 * What a section does not do, unless it TAKES OVER (below):
 *
 *   - it does not switch the game's own navigation off while an app's screen is open.
 *     `restrict: "self-only"` keeps the focus inside the section once it is there; it does
 *     not keep the game's moves from entering it, since a section on the screen is part of
 *     the page;
 *   - it cannot stop what the page does with an action other than Back: Menu on its own (Start
 *     on a controller) pauses the car, and so on.
 *
 * TAKING OVER (`takeOver: true`): while such a section shows, the game does nothing with a
 * menu action. The game's handler for the engine's actions (`ksUI.bindActions`) looks at one
 * switch first, `ksUI.spatialNavigationActive`, and with it off does nothing at all: no move,
 * no word to the page. The game turns it off itself while a slider is selected and while a
 * list redraws. Here the switch is HELD: made a property that answers off for as long as a
 * section that takes over is on the screen, and what the game last set at every other time.
 * Measured in the game on the main menu, the pause menu and the HUD, keyboard and controller
 * (2026-12-23, with the Capabilities Probe): held, the page got none of Down, Confirm, Back
 * and Menu, the game did nothing of its own with any of them (no pause from the car), and it
 * never wrote to the switch meanwhile. What follows from doing it this way:
 *
 *   - NOTHING DEPENDS ON WHO HEARS AN ACTION FIRST. The switch is asked when the game's
 *     handler runs, before this module's listener or after it.
 *   - NOTHING CAN BE LEFT OFF BY A SCREEN THAT IS GONE. The answer is worked out each time it
 *     is asked: a section that takes over, not left, with an element of its own that has a
 *     size and is not `visibility: hidden`. A screen taken off the page or set to
 *     `display: none` stops counting at once. One hidden only by `opacity: 0`, or moved off
 *     the screen, still counts: an app that hides its screen so must leave the section.
 *   - ONE ACTION, ONE ANSWER. An action the game's handler has acted on (the switch answered
 *     on for it: a Confirm that closed a dialog over the screen, a Back that brought the
 *     hidden UI back) is not acted on here as well, in whichever order the two hear it.
 *   - A DIALOG AND THE HIDDEN UI COME FIRST: with the game's dialog open, or the UI hidden by
 *     the game's own button (Back brings it back), the game has its actions as ever.
 *   - THE MOVES ARE MADE HERE INSTEAD, with the game's own library, which then draws the focus
 *     box and goes into controller mode as for its own menus: a direction moves the focus
 *     within the section (never out of it: a section that takes over is "self-only"), Confirm
 *     presses the focused element, and either brings the focus into the section when it was
 *     elsewhere. Left and Right are a text field's own while one has the focus, and Back
 *     only leaves it, as in the game.
 *   - BACK AND MENU ARE THE APP'S FIRST AND THE GAME'S OTHERWISE. Back goes to `onCancel` as
 *     for any section, Menu to `onAction`. One that is not taken (true is not returned) is
 *     handed to the game from here, as the game's handler would have: a player can always
 *     pause, and always go back, unless the app says it has dealt with it. The loader's
 *     keyboard capture has the same rule (ACEUIAppLoader.input lets go on Menu and Back).
 *   - EVERY OTHER MENU ACTION (page up and down, toggle HUD, open map, interact) is offered to
 *     `onAction` and goes no further: each would hide or leave the app's screen.
 *   - A MOMENT MORE: the switch stays off for PAIR_MS after the last action handled here, so
 *     that a Back that closed the app's screen is not acted on by the game as well, nor the
 *     Menu an Escape sends with it.
 *   - IT STARTS WITH THE NEXT ACTION, not the one during which the section was made (a
 *     Confirm on the button that opens the screen is not also a Confirm on the screen).
 *   - IF THE GAME CHANGES: the hold is only made where the game's handler still reads the
 *     switch (its text is looked at before the switch is held). Where it does not, the
 *     section is an ordinary one, `takenOver()` says no, and the log says why.
 *   - ANOTHER SCRIPT'S HOLD IS LEFT ALONE: where the switch is already a property somebody
 *     else answers for, it is not replaced, and nothing is taken over meanwhile.
 *
 * What taking over does not reach: the mouse; a slider of the game's that was selected before
 * the screen opened, which hears the engine itself; the keys of the chat in the car.
 *
 * AN ELEMENT BELONGS TO THE FIRST SECTION WHOSE SELECTOR IT MATCHES, in the order the
 * sections were added. So an element with the class `focusable`, by which the game's own
 * sections select, belongs to the game's wherever the game's was there first: `restrict`
 * then counts for nothing on it, and Confirm on it is not this module's to answer (tried
 * against a copy of the game's library, 2026-12-21). Give a section's elements a class of
 * the app's own; the log says so when it finds the game's on them. The loader's own
 * `pages.button`, `slider` and `toggle` carry that class: they are for the game's menus,
 * not for a section of an app's.
 *
 * `owner` is the app's name. When the loader stops an app (its switch, its close button),
 * every section made under its name is left, whatever its detach forgot.
 *
 * At load it adds one listener for the game's menu actions and two on window, on every page.
 * They do nothing, and the game does nothing differently, until an app makes a section.
 */
ACEUIAppLoader.nav = (function () {

    const log = ACEUIAppLoader.log;

    const ACTION_EVENT = "UIExInputsAction";
    const UI_ACTION_EVENT = "ui.action";
    const CANCEL = "cancel";
    const DIALOG_CLASS = "ks-modaldialog-active";
    const MENU = "menu";
    const ENTER_EVENT = "sn:enter-down";
    /** Every section made here is named with this in front, so that it cannot be taken for one of the game's (those are named after their tags). */
    const SECTION_PREFIX = "aceuiapploader.";
    const NAME_SEPARATOR = ".";
    /** The library's own words for where a move may go: within the section first, within it only, or anywhere. */
    const RESTRICTIONS = ["self-first", "self-only", "none"];
    const DEFAULT_RESTRICT = RESTRICTIONS[0];
    const ENTER_TO = "last-focused";
    /** The game's own components are custom elements named ks-...: they answer Confirm themselves. */
    const GAME_TAG = /^KS-/;
    const ELEMENT_NODE = 1;
    /** The class the game's own sections select by. */
    const GAME_FOCUSABLE = "focusable";
    const TAB_INDEX_ATTR = "tabindex";
    const TAB_INDEX = "-1";
    /**
     * How long after a Back that a section took a Menu still counts as the other half of one
     * Escape. The two were measured in the same millisecond; this leaves room for a slow frame
     * and no more, so that a Menu pressed on its own a moment later is the game's.
     */
    const PAIR_MS = 50;
    /** The switch the game's handler for menu actions looks at first, the handler, and its way of telling the page. All on `ksUI`. */
    const TAKE_SWITCH = "spatialNavigationActive";
    const TAKE_HANDLER = "bindActions";
    const TAKE_TELL = "dispatchActionEvent";
    /** The body's class while the game's own button has hidden the UI: Back brings it back, so Back is the game's then. */
    const HIDDEN_CLASS = "hide-ui";
    const ACTION_PREFIX = "InputAction_UI_";
    const CONFIRM = "confirm";
    /** The engine's menu actions, by what follows ACTION_PREFIX, and the word for each: the page's own (the detail of its "ui.action"). */
    const ACTION_WORDS = {
        Left: "left", Right: "right", Up: "up", Down: "down", Confirm: CONFIRM, Cancel: CANCEL, Menu: MENU,
        PageUp: "pageup", PageDown: "pagedown", ToggleHud: "togglehud", ShowPoi: "interact", OpenMap: "openmap"
    };
    const MOVES = ["left", "right", "up", "down"];
    const SIDEWAYS = ["left", "right"];
    /** What the game's handler triggers before it tells the page, for the two actions that are handed on. */
    const HANDED_ON = { cancel: "UI.Cancel", menu: "UI.Menu" };
    const TEXT_TAGS = ["input", "textarea"];
    /** How often, and how many times, `focus` tries again while the element cannot be focused yet. */
    const FOCUS_RETRY_MS = 50;
    const FOCUS_TRIES = 40;

    /** The sections made here that have not been left, oldest first. */
    const sections = [];
    const state = { hooked: false, tookBackAt: 0, handing: false };
    /**
     * The game's switch while it is held: whose it is (`ui`, the page's ksUI), the function that
     * answers for it, what the game last set, when an action was last handled in the game's
     * place, the ksUI it cannot be held on, and the timer that lets it go.
     */
    const hold = { ui: null, getter: null, wanted: true, lastAt: 0, refused: null, foreign: null, timer: 0, acted: false, actedTimer: 0, handedBackAt: 0 };
    /** How long after the game's handler acted on an action that still counts as that action: until the engine has told every listener, which a timer comes after. */
    const AFTER_ACTION_MS = 1;

    const library = function () {
        const sn = window.SpatialNavigation;

        return sn && typeof sn.add === "function" && typeof sn.remove === "function" && typeof sn.focus === "function" ? sn : null;
    };

    /** Whether this page has the game's navigation to join. */
    const available = function () {
        return library() !== null;
    };

    /** The sections the game's library holds, by name in the order they were added; null where it cannot say. */
    const heldBy = function (sn) {
        if (typeof sn.getSections !== "function") { return null; }

        const all = sn.getSections();

        return all && typeof all === "object" ? all : null;
    };

    /** The elements `selector` selects, or null for a selector this engine does not take. */
    const select = function (selector) {
        try {
            return Array.prototype.slice.call(document.querySelectorAll(selector));
        } catch (e) {
            return null;
        }
    };

    /** Whether `element` matches `selector`, by whichever name this engine has for that; false where it cannot be asked. */
    const matches = function (element, selector) {
        const ask = element.matches || element.webkitMatchesSelector || element.msMatchesSelector;

        try {
            if (typeof ask === "function") { return ask.call(element, selector) === true; }

            return Array.prototype.indexOf.call(document.querySelectorAll(selector), element) >= 0;
        } catch (e) {
            return false;
        }
    };

    /**
     * The section's elements, made able to take focus: the library only focuses what has a
     * tabindex, and its own way of giving one leaves buttons, links and inputs out. And the
     * elements that carry the game's own class are said in the log, once a section.
     */
    const tend = function (entry) {
        const nodes = select(entry.selector) || [];
        let gameClass = 0;

        nodes.forEach(function (node) {
            if (!node.getAttribute(TAB_INDEX_ATTR)) { node.setAttribute(TAB_INDEX_ATTR, TAB_INDEX); }

            if (node.classList && node.classList.contains(GAME_FOCUSABLE)) { gameClass += 1; }
        });

        if (gameClass && !entry.warned) {
            entry.warned = true;
            log("[nav] " + entry.name + ": " + gameClass + " of its elements have the class \"" + GAME_FOCUSABLE
                + "\", which puts them in the game's own section: restrict does not hold for them. Use a class of the app's own");
        }
    };

    /** Have the game's library hold the section, and its elements able to take focus. Returns whether it holds it. */
    const put = function (entry) {
        const sn = library();

        if (!sn || entry.left) { return false; }

        try {
            const all = heldBy(sn);

            if (!all || !all[entry.name]) {
                try {
                    sn.add(entry.name, entry.config);

                    if (entry.put) { log("[nav] " + entry.name + ": put back, the game's navigation no longer had it"); }
                } catch (e) {
                    // a library that cannot say what it holds says so by refusing a second add: that is "it is there"
                    if (all) { throw e; }
                }
            }

            entry.put = true;
            tend(entry);

            return true;
        } catch (e) {
            if (!entry.failed) {
                entry.failed = true;
                log("[nav] " + entry.name + ": the game's navigation did not take the section: " + ACEUIAppLoader.errorText(e));
            }

            return false;
        }
    };

    const stopTrying = function (entry) {
        window.clearTimeout(entry.timer);
        entry.timer = 0;
        entry.chain += 1;
    };

    /**
     * The section of ours `element` belongs to, by the library's own rule: the first section,
     * in the order they were added, whose selector it matches -- the game's sections and other
     * apps' counted. Null when that one is not ours. Where the library cannot say what it
     * holds, the oldest of ours that matches.
     */
    const sectionOf = function (element) {
        const sn = library();
        const all = sn ? heldBy(sn) : null;
        let first = "";

        if (!element || element.nodeType !== ELEMENT_NODE || !sections.length) { return null; }

        if (all) {
            first = Object.keys(all).filter(function (name) {
                const config = all[name];

                return config && !config.disabled && typeof config.selector === "string" && matches(element, config.selector);
            })[0] || "";

            return sections.filter(function (entry) { return entry.name === first; })[0] || null;
        }

        return sections.filter(function (entry) { return matches(element, entry.selector); })[0] || null;
    };

    /** Whether a section has an element of its own on the screen: one with a size. */
    const shown = function (entry) {
        return (select(entry.selector) || []).some(function (node) {
            try {
                const box = node.getBoundingClientRect();

                if (!(box.width > 0 || box.height > 0)) { return false; }

                return typeof window.getComputedStyle !== "function" || window.getComputedStyle(node).visibility !== "hidden";
            } catch (e) {
                return false;
            }
        });
    };

    /** The section that has the menu actions at this moment: the newest that takes over and shows. Null with a dialog open or the UI hidden. */
    const taking = function () {
        const body = document.body;

        if (!body || body.classList.contains(DIALOG_CLASS) || body.classList.contains(HIDDEN_CLASS)) { return null; }

        return sections.slice().reverse().filter(function (entry) {
            return entry.takeOver && entry.armed && !entry.left && shown(entry);
        })[0] || null;
    };

    /** What the held switch answers: off while a section has the menu actions, and for a moment after the last one handled here. */
    const silent = function () {
        const since = Date.now() - hold.lastAt;

        return (hold.lastAt > 0 && since >= 0 && since <= PAIR_MS) || taking() !== null;
    };

    /** Whether the switch on `ui` is the one held here. */
    const held = function (ui) {
        try {
            const found = Object.getOwnPropertyDescriptor(ui, TAKE_SWITCH);

            return Boolean(hold.getter && found && found.get === hold.getter);
        } catch (e) {
            return false;
        }
    };

    /**
     * This page's ksUI if its switch can be held: it is there, the game's handler still reads
     * it, and there is the game's way to tell the page of an action. Null otherwise, and while
     * ksUI is not there yet (it comes with the game's script, after this one). Why not is said
     * once for each ksUI.
     */
    const able = function () {
        const ui = window.ksUI;
        let why = "";

        if (!ui || hold.refused === ui) { return null; }

        if (hold.ui === ui && held(ui)) { return ui; }

        try {
            const found = Object.getOwnPropertyDescriptor(ui, TAKE_SWITCH);

            if (found && (found.get || found.set)) {
                // somebody else answers for it now (another copy of this, a tool): theirs, and asked again at the next action
                if (hold.foreign !== ui) {
                    hold.foreign = ui;
                    log("[nav] ksUI." + TAKE_SWITCH + " is held by another script on " + ACEUIAppLoader.page + ": nothing is taken over while it is");
                }

                return null;
            }

            if (!found || typeof ui[TAKE_SWITCH] !== "boolean") {
                why = "ksUI has no " + TAKE_SWITCH;
            } else if (found.configurable === false) {
                why = "ksUI." + TAKE_SWITCH + " cannot be made a property of another kind";
            } else if (typeof ui[TAKE_HANDLER] !== "function" || String(ui[TAKE_HANDLER]).indexOf(TAKE_SWITCH) < 0) {
                why = "ksUI." + TAKE_HANDLER + " does not read " + TAKE_SWITCH + " (the game has changed)";
            } else if (typeof ui[TAKE_TELL] !== "function") {
                why = "ksUI has no " + TAKE_TELL;
            }
        } catch (e) {
            why = ACEUIAppLoader.errorText(e);
        }

        if (!why) { return ui; }

        hold.refused = ui;
        log("[nav] the menu actions cannot be taken over on " + ACEUIAppLoader.page + ": " + why + ". Sections that ask for it are ordinary sections here");

        return null;
    };

    /** Hold the game's switch, where that can be done and is not done yet. Returns whether it is held now. */
    const holdSwitch = function () {
        // without this module's own listener for the actions nobody would act on them at all
        const ui = hook() ? able() : null;

        if (!ui) { return false; }

        if (hold.ui === ui && held(ui)) { return true; }

        const getter = function () {
            if (silent()) { return false; }

            // the game's handler is acting on this action: it is not this module's as well (see takeAction)
            if (hold.wanted) {
                hold.acted = true;

                if (!hold.actedTimer) { hold.actedTimer = window.setTimeout(function () { hold.acted = false; hold.actedTimer = 0; }, AFTER_ACTION_MS); }
            }

            return hold.wanted;
        };

        try {
            hold.wanted = ui[TAKE_SWITCH];
            Object.defineProperty(ui, TAKE_SWITCH, {
                configurable: true,
                enumerable: true,
                get: getter,
                set: function (value) { hold.wanted = value; }
            });
        } catch (e) {
            hold.refused = ui;
            log("[nav] the menu actions cannot be taken over on " + ACEUIAppLoader.page + ": holding ksUI." + TAKE_SWITCH + " failed: " + ACEUIAppLoader.errorText(e));

            return false;
        }

        hold.ui = ui;
        hold.getter = getter;
        hold.foreign = null;

        return true;
    };

    /** Give the switch back as an ordinary value, what the game last set, once no section is left that takes over. */
    const letGo = function () {
        const ui = hold.ui;

        hold.timer = 0;

        if (!ui || sections.some(function (entry) { return entry.takeOver; })) { return; }

        try {
            if (held(ui)) { Object.defineProperty(ui, TAKE_SWITCH, { configurable: true, enumerable: true, writable: true, value: hold.wanted }); }
        } catch (e) {
            log("[nav] giving ksUI." + TAKE_SWITCH + " back failed: " + ACEUIAppLoader.errorText(e));
        }

        hold.ui = null;
        hold.getter = null;
    };

    /** Back: the newest section that wants it gets it first. Whether one said it took it. */
    const askBack = function () {
        // asked in the order they stood when Back came: a handler may leave sections, its own included
        return sections.slice().reverse().some(function (entry) {
            if (entry.left || typeof entry.onCancel !== "function") { return false; }

            try {
                return entry.onCancel() === true;
            } catch (error) {
                log("[nav] " + entry.name + " onCancel failed: " + ACEUIAppLoader.errorText(error));

                return false;
            }
        });
    };

    /** Offer an action to the section that has taken over. Whether it said it took it. */
    const offer = function (entry, word) {
        if (typeof entry.onAction !== "function") { return false; }

        try {
            return entry.onAction(word) === true;
        } catch (error) {
            log("[nav] " + entry.name + " onAction failed: " + ACEUIAppLoader.errorText(error));

            return false;
        }
    };

    /**
     * Hand Back or Menu on to the game, as its own handler would have: the trigger, then the
     * page told through the game's own function (which another app may have wrapped to hear
     * of it). This module's own listener for what the page is told stands aside meanwhile.
     */
    const handOn = function (word) {
        const ui = hold.ui;
        const bridge = window.engine;

        // the game had its own handling off (a slider of its own selected): its handler would have done nothing with this
        if (!hold.wanted) { return; }

        state.handing = true;

        try {
            if (bridge && typeof bridge.trigger === "function") { bridge.trigger(HANDED_ON[word]); }

            if (ui && typeof ui[TAKE_TELL] === "function") { ui[TAKE_TELL](word); }
        } catch (error) {
            log("[nav] handing " + word + " on to the game failed: " + ACEUIAppLoader.errorText(error));
        } finally {
            state.handing = false;
        }
    };

    /** A menu action, for the section that has taken over: what the game's handler would have done with it, done here for the section alone. */
    const act = function (entry, word) {
        const sn = library();
        const active = document.activeElement;
        const typing = Boolean(active) && TEXT_TAGS.indexOf(String(active.tagName).toLowerCase()) >= 0;
        const since = Date.now() - state.tookBackAt;
        const paired = word === MENU && state.tookBackAt > 0 && since >= 0 && since <= PAIR_MS;

        hold.lastAt = Date.now();
        state.tookBackAt = 0;

        if (MOVES.indexOf(word) >= 0) {
            if ((typing && SIDEWAYS.indexOf(word) >= 0) || !sn) { return; }

            if (sectionOf(active) !== entry) { focusNow(entry); return; }

            if (sn.move(word) !== true && sectionOf(document.activeElement) !== entry) { focusNow(entry); }

            return;
        }

        if (word === CONFIRM) {
            if (sectionOf(active) !== entry) { focusNow(entry); return; }

            // the game's library sends the focused element its Confirm (and not a disabled one); onEnter below presses on that
            if (sn && typeof sn.enter === "function") { sn.enter(); } else { onEnter({ target: active }); }

            return;
        }

        if (word === CANCEL) {
            if (typing) { active.blur(); return; }

            if (askBack()) { state.tookBackAt = Date.now(); return; }

            hold.handedBackAt = Date.now();
            handOn(CANCEL);

            return;
        }

        // the other half of an Escape whose Back a section has just taken
        if (paired) { return; }

        if (!offer(entry, word) && word === MENU) { handOn(MENU); }
    };

    /** A menu action of the engine's, where a section has taken over: acted on here, the game's own handler doing nothing with it. */
    const takeAction = function (e) {
        const full = e && typeof e.action === "string" ? e.action : "";
        const word = full.indexOf(ACTION_PREFIX) === 0 ? ACTION_WORDS[full.slice(ACTION_PREFIX.length)] : "";

        if (!word) { return; }

        // The Menu of an Escape whose Back was handed on to the game a moment ago, the section left meanwhile without
        // taking it: the switch still answers off for that moment, so this is handed on as well, as the Back was.
        if (word === MENU && hold.handedBackAt > 0) {
            const since = Date.now() - hold.handedBackAt;

            hold.handedBackAt = 0;

            if (since >= 0 && since <= PAIR_MS && hold.ui && held(hold.ui) && !hold.acted && taking() === null) { handOn(MENU); return; }
        }

        hold.handedBackAt = 0;

        if (!sections.some(function (entry) { return entry.takeOver; })) { return; }

        // Held only from this action on (the game's script came after the section was made, or somebody put a plain value
        // back): whether the game's handler has already acted on this one cannot be known, so this one is left to it.
        const before = Boolean(hold.ui) && held(hold.ui);

        if (!holdSwitch() || !before) { return; }

        // the game's handler heard this action first and acted on it: once is enough
        if (hold.acted) { return; }

        const entry = taking();

        if (!entry) { return; }

        act(entry, word);
        // again, after the app's own handlers: the moment in which the game leaves this action alone starts when they are done
        hold.lastAt = Date.now();
    };

    /**
     * The game is about to act on a menu action: every section in place first, and no more
     * tries at a focus the player has now moved on from. Then the action itself, where a
     * section has taken over. Nothing that goes wrong here may reach the engine: the game's
     * own listener for the action comes after this one.
     */
    const onAction = function (e) {
        try {
            // with no section left there may still be the Menu of an Escape whose Back was handed on a moment ago
            if (!sections.length && !hold.handedBackAt) { return; }

            sections.slice().forEach(function (entry) {
                stopTrying(entry);
                put(entry);
            });
            takeAction(e);
        } catch (error) {
            log("[nav] on a menu action: " + ACEUIAppLoader.errorText(error));
        }
    };

    /** Confirm on the focused element. One of the game's components answers it itself; any other element of a section of ours is pressed. */
    const onEnter = function (e) {
        const target = e ? e.target : null;
        const entry = sections.length ? sectionOf(target) : null;

        if (!entry || GAME_TAG.test(String(target.tagName))) { return; }

        // A dialog is open over everything: Confirm is the dialog's. The focus can still be on an element of a
        // section underneath (seen in the game with a controller, 2026-12-23: a dialog with one button takes no
        // focus by the game's own doing), and pressing that would be acting behind the dialog.
        if (document.body && document.body.classList.contains(DIALOG_CLASS)) { return; }

        if (typeof entry.onConfirm === "function") {
            ACEUIAppLoader.safely("[nav] " + entry.name + " onConfirm", function () { entry.onConfirm(target); });

            return;
        }

        ACEUIAppLoader.dom.press(target);
    };

    /** Back: the newest section that wants it gets it first; when it says it took it, the event goes no further. */
    const onUiAction = function (e) {
        // an action this module is itself handing on to the game: the page's, and nobody is asked twice
        if (!e || state.handing) { return; }

        // the other half of an Escape whose Back a section has just taken (see PAIR_MS)
        if (e.detail === MENU) {
            const since = Date.now() - state.tookBackAt;
            const paired = state.tookBackAt > 0 && since >= 0 && since <= PAIR_MS;

            state.tookBackAt = 0;

            if (paired && typeof e.stopImmediatePropagation === "function") { e.stopImmediatePropagation(); }

            return;
        }

        state.tookBackAt = 0;

        if (e.detail !== CANCEL || !sections.length) { return; }

        // a dialog of the game's is open over everything: Back is the dialog's, not a section's
        if (document.body && document.body.classList.contains(DIALOG_CLASS)) { return; }

        // the UI is hidden by the game's own button: Back brings it back, and an app's screen is hidden with the rest
        if (document.body && document.body.classList.contains(HIDDEN_CLASS)) { return; }

        if (!askBack()) { return; }

        state.tookBackAt = Date.now();

        if (typeof e.stopImmediatePropagation === "function") { e.stopImmediatePropagation(); }
    };

    /** Listen for the game's menu actions, if the engine is there to be heard and this has not been done. */
    const hook = function () {
        const bridge = window.engine;

        if (state.hooked || !bridge || typeof bridge.on !== "function") { return state.hooked; }

        try {
            bridge.on(ACTION_EVENT, onAction);
            state.hooked = true;
        } catch (e) {
            log("[nav] cannot listen for " + ACTION_EVENT + ": " + ACEUIAppLoader.errorText(e));
        }

        return state.hooked;
    };

    /**
     * What to hand the library for `target`: the section's name for nothing, the element for
     * an element or a selector of the section's own, and null for anything that is not the
     * section's (another app's element, the game's).
     */
    const aim = function (entry, target) {
        if (target === undefined || target === null) { return entry.name; }

        const element = typeof target === "string" ? (select(target) || [])[0] : target;

        return element && element.nodeType === ELEMENT_NODE && matches(element, entry.selector) ? element : null;
    };

    /** Focus `target` now; returns whether it took. A library that throws is said once, and not asked again. */
    const focusNow = function (entry, target) {
        const sn = library();
        const what = aim(entry, target);

        if (!sn || entry.left || what === null || !put(entry)) { return false; }

        try {
            return sn.focus(what) === true;
        } catch (e) {
            stopTrying(entry);

            if (!entry.focusFailed) {
                entry.focusFailed = true;
                log("[nav] " + entry.name + ": focus failed: " + ACEUIAppLoader.errorText(e));
            }

            return false;
        }
    };

    const leave = function (entry) {
        const at = sections.indexOf(entry);
        const sn = library();

        stopTrying(entry);

        if (entry.left || at < 0) { return false; }

        entry.left = true;
        sections.splice(at, 1);

        // the switch is given back a moment later, not now: a Back that closed this screen is still on its way to the game
        if (entry.takeOver) {
            window.clearTimeout(hold.timer);
            hold.timer = window.setTimeout(letGo, PAIR_MS * 2);
        }

        if (sn) {
            try {
                sn.remove(entry.name);
            } catch (e) {
                log("[nav] " + entry.name + ": the game's navigation did not let the section go: " + ACEUIAppLoader.errorText(e));
            }
        }

        return true;
    };

    /** What `section` hands back for a section it could not make: every call answers no. A new one each time, so that nobody can change another's. */
    const none = function () {
        return {
            name: "",
            focus: function () { return false; },
            refresh: function () { return false; },
            leave: function () { return false; },
            held: function () { return false; },
            takenOver: function () { return false; }
        };
    };

    /**
     * Make a section of the game's navigation out of an app's own elements.
     *
     * owner: the app's name. The loader leaves every section of an app when it stops the app.
     *
     * options:
     *   selector        which elements, as a CSS selector. Required. Keep it to your own app:
     *                   "#myapp .item", not ".item"
     *   restrict        "self-first" (a move looks inside the section first, and leaves it when
     *                   nothing is that way), "self-only" (a move never leaves it: a screen of
     *                   its own) or "none". "self-first" unless given
     *   defaultElement  a selector for the element the section is entered at the first time
     *   id              a second word for the section's name, for an app with more than one;
     *                   no dot in it
     *   onCancel()      called on EVERY Back while the section exists, wherever the focus is,
     *                   before the game's page hears of it. Return true when the app took it
     *                   (closed its screen): the page then does nothing, and neither does the
     *                   Menu that an Escape sends with it. With several sections the newest
     *                   is asked first
     *   onConfirm(el)   called on Confirm on one of the section's elements, in place of the
     *                   press the loader would send. Not for one of the game's components
     *                   (ks-...), which answers Confirm itself
     *   takeOver        true: while the section shows, the game does nothing with a menu
     *                   action (see TAKING OVER at the top). The section is "self-only"
     *                   whatever `restrict` says. Back still goes to `onCancel`
     *   onAction(word)  for a section that takes over: called with "menu", "pageup",
     *                   "pagedown", "togglehud", "openmap" or "interact". Return true for a
     *                   "menu" the app dealt with; otherwise the game gets it (the car
     *                   pauses). The others go no further whatever is returned
     *
     * Returns a handle:
     *   name            the section's name in the game's navigation
     *   focus(target)   focus one of the section's elements (the element, or a selector), or
     *                   with nothing the section; tries again for a moment where the element
     *                   cannot take focus yet. Returns whether it has the focus NOW. An element
     *                   that is not the section's is not focused
     *   refresh()       after adding elements: makes the new ones able to take focus
     *   leave()         take the section away, for good. When the screen closes, and in detach
     *   held()          whether the game's navigation holds the section at this moment
     *   takenOver()     whether the section takes over on this page: it asked to, it has not
     *                   been left, and the game's switch is held (asking holds it, where it
     *                   can be and is not yet). No until the game's own script has run, so
     *                   ask when the screen opens, not at load. An app that needs to know
     *                   (a loader before this had no `takeOver`, and no such function)
     *                   asks `typeof screen.takenOver === "function" && screen.takenOver()`
     *
     * A section made again under the same name replaces the one before. It never throws: with
     * no owner, no selector, or a selector the engine does not take, it says so in the log and
     * hands back a handle that does nothing.
     */
    const section = function (owner, options) {
        const opts = options && typeof options === "object" ? options : {};
        const second = typeof opts.id === "string" ? opts.id : "";

        if (typeof owner !== "string" || !owner || typeof opts.selector !== "string" || !opts.selector) {
            log("[nav] a section needs its app's name and a selector: nothing made" + (typeof owner === "string" && owner ? " for " + owner : ""));

            return none();
        }

        // A selector the engine does not take must never reach the game's library: it asks every section's
        // selector of every element it moves from, and would throw in the middle of the game's own menus.
        if (select(opts.selector) === null) {
            log("[nav] " + owner + ": \"" + opts.selector + "\" is not a selector this engine takes: nothing made");

            return none();
        }

        if (second.indexOf(NAME_SEPARATOR) >= 0) {
            log("[nav] " + owner + ": a section's id has no \"" + NAME_SEPARATOR + "\" in it: nothing made");

            return none();
        }

        const name = SECTION_PREFIX + owner + (second ? NAME_SEPARATOR + second : "");
        // enterTo as the game's own sections have it. Without it, a press at the section's edge, which the game
        // answers by focusing "the section", jumps to the default element (tried against a copy of its library).
        const takes = opts.takeOver === true;
        const restrict = RESTRICTIONS.indexOf(opts.restrict) >= 0 ? opts.restrict : DEFAULT_RESTRICT;
        // a section that takes over is never left by a move: the moves are made here, for the section alone
        const config = { selector: opts.selector, restrict: takes ? RESTRICTIONS[1] : restrict, enterTo: ENTER_TO };

        if (typeof opts.defaultElement === "string" && opts.defaultElement && select(opts.defaultElement) !== null) { config.defaultElement = opts.defaultElement; }

        sections.filter(function (entry) { return entry.name === name; }).forEach(leave);

        const entry = {
            name: name,
            owner: owner,
            selector: opts.selector,
            config: config,
            onCancel: typeof opts.onCancel === "function" ? opts.onCancel : null,
            onConfirm: typeof opts.onConfirm === "function" ? opts.onConfirm : null,
            takeOver: takes,
            onAction: takes && typeof opts.onAction === "function" ? opts.onAction : null,
            armed: false,
            timer: 0,
            chain: 0,
            left: false,
            put: false,
            failed: false,
            focusFailed: false,
            warned: false
        };

        sections.push(entry);
        hook();
        put(entry);

        if (takes) {
            // from the next action on: the one during which the section was made (a Confirm on the button that opened the screen) is not the section's
            window.setTimeout(function () { entry.armed = true; }, 0);

            if (holdSwitch()) { log("[nav] " + name + ": takes the menu actions over while it shows"); }
        }

        return {
            name: name,
            focus: function (target) {
                stopTrying(entry);

                if (entry.left) { return false; }

                if (focusNow(entry, target)) { return true; }

                // one chain of tries: whatever ran inside the attempt above (a listener of the app's asking again) is called off
                stopTrying(entry);

                if (entry.focusFailed || aim(entry, target) === null) { return false; }

                const chain = entry.chain;
                let tries = FOCUS_TRIES;
                const again = function () {
                    if (entry.left || entry.chain !== chain) { return; }

                    entry.timer = 0;

                    if (focusNow(entry, target) || entry.chain !== chain) { return; }

                    tries -= 1;

                    if (tries > 0) { entry.timer = window.setTimeout(again, FOCUS_RETRY_MS); }
                };

                entry.timer = window.setTimeout(again, FOCUS_RETRY_MS);

                return false;
            },
            refresh: function () {
                return put(entry);
            },
            leave: function () {
                return leave(entry);
            },
            held: function () {
                const sn = library();
                const all = sn ? heldBy(sn) : null;

                if (entry.left || !sn) { return false; }

                // a library that cannot say what it holds: what the last attempt to put it there came to
                return all ? Boolean(all[entry.name]) : entry.put;
            },
            takenOver: function () {
                return takes && !entry.left && holdSwitch();
            }
        };
    };

    /** Leave every section made under an app's name; how many. The loader calls this when it stops the app. */
    const leaveOwner = function (owner) {
        return sections.filter(function (entry) { return entry.owner === owner; }).filter(leave).length;
    };

    /** The names of the sections made here and not left, oldest first. */
    const names = function () {
        return sections.map(function (entry) { return entry.name; });
    };

    /** The name of the section that has the menu actions at this moment, the game doing nothing with them; "" when none has. */
    const takingOver = function () {
        const entry = hold.ui && held(hold.ui) ? taking() : null;

        return entry ? entry.name : "";
    };

    // At load, which is before the game's own script: these stand in front of the listeners the game's pages add.
    hook();
    window.addEventListener(UI_ACTION_EVENT, onUiAction);
    window.addEventListener(ENTER_EVENT, onEnter);

    return {
        SECTION_PREFIX: SECTION_PREFIX,
        RESTRICTIONS: RESTRICTIONS.slice(),
        available: available,
        section: section,
        leaveOwner: leaveOwner,
        names: names,
        takingOver: takingOver
    };
}());
