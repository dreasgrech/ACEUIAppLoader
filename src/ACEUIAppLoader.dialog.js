/**
 * ACEUIAppLoader.dialog -- a question in the game's own dialog.
 *
 *     me.dialog({ message: "Delete this lap?", confirm: "DELETE", cancel: "KEEP" }).then(function (answer) {
 *         if (answer === "confirm") { deleteLap(); }
 *     });
 *
 * Every page of the game has one dialog (`<ks-modaldialog>`), and everything shares it: the
 * loading screen, the messages the game itself sends ("show_modal"), and each page's own
 * questions. One app by another author opens it by hand (survey, 2026-12-20). What that way
 * meets, read in the game's script and tried in the game (2026-12-21), and what is done here:
 *
 *   - IT IS THE GAME'S, AND MAY BE IN USE. Opened over the loading screen it replaces the
 *     loading screen. So it is opened only while it is free, and only one dialog of the
 *     loader's at a time: otherwise the answer is "busy".
 *   - THE GAME TAKES IT WITHOUT A WORD. When the game shows something of its own in it (a
 *     message, the loading screen) or hides it, the app is never told; and for some of its
 *     own the game leaves the app's answer functions in place, so its buttons would answer
 *     the app. A watcher sees it here (see `stillOurs`) and the answer is "taken"; and
 *     nothing is answered, hidden or kept from the page for a dialog that is the game's.
 *   - ITS TEXTS GO IN AS MARKUP. The title option and a button's label are written in as markup
 *     by the game, and the message is a translation key. Here the title, the message's lines
 *     and the labels are set as text after the dialog is shown; markup in them is not read.
 *   - WHO CLOSES IT IS NOT CERTAIN. The game hides it after a button when a class says so, and
 *     that class, once added, is never taken off (so it is not asked for here: a later
 *     dialog of the game's that is meant to stay would close); and Back on a dialog with one
 *     button calls the answer without hiding it. So the closing is done here: a turn after the answer, the
 *     dialog is hidden if it is still shown and still ours. Not inside the answer itself: the
 *     game would then hide it a second time. The app hears the answer after that, so the
 *     dialog is free again when it does.
 *   - SHOWN BEFORE ITS TEMPLATE HAS LOADED, the game shows it again three frames later and
 *     would wipe what was set. So it is not opened before that: "unavailable".
 *   - THE PAGE CHANGING HIDES IT (the game's `goTo` does), as does the game's "hide_modal":
 *     to the app that is "taken" as well.
 *   - ONLY A FIXED SET OF THE GAME'S OPTIONS IS PASSED. Among the others are a timer that is
 *     never called off (it would close a later dialog) and texts that go in as markup.
 *   - BACK, AND ESCAPE. The game's rule: with Confirm as the only button, Back answers
 *     "confirm"; with any other set it answers "cancel", shown or not. The same rule is kept
 *     here, and the loader answers Back itself where it hears it first (it does where the
 *     library came in with the game's cohtml.js, and where it came in by the HUD page alone:
 *     measured in the game on both, 2026-12-22 and 2026-12-23), because of two things the game's own way
 *     does not do: an app's navigation section (ACEUIAppLoader.nav) would otherwise take the
 *     Back that belongs to the dialog; and Escape is Back and Menu at once, and on the HUD
 *     the Menu half pauses the game under the dialog. While a dialog of the loader's is open,
 *     Menu is kept from the page.
 *
 * What the game's stylesheet says of it (uicomponents.css, game 0.10.2): the dialog covers the
 * whole screen at z-index 100, and while one is open the page's `#main-container` is blurred
 * and takes no pointer. Nothing else is switched off: an element outside that container with
 * a higher z-index (the loader's drawer and windows, an app's own panel) stays above the
 * dialog and can be clicked. A button that is not shown is `display: none`.
 *
 * So `watch` tells of a dialog opening and closing (the game marks the body, and that is
 * watched), and the loader's drawer and windows step under an open dialog by it: see there.
 *
 * Left alone on purpose: the dialog's `onShow` and `onHide`, which some of the game's pages
 * set and never clear. They run for this dialog as they do for every later one of the game's.
 *
 * `open` always answers with a promise that is always fulfilled, with one of ANSWERS:
 *
 *     "confirm", "discard", "cancel"   the player's answer
 *     "closed"                         closed by `close()`, or because its app was stopped
 *     "taken"                          the game took the dialog for something of its own
 *     "busy"                           not opened: the dialog was in use
 *     "unavailable"                    not opened: no usable dialog on this page (yet)
 *     "refused"                        not opened: the options were not right (said in the log)
 */
ACEUIAppLoader.dialog = (function () {
    const TAG = "ks-modaldialog";
    const ACTIVE_CLASS = "ks-modaldialog-active";
    const VISIBLE_CLASS = "visible";
    const MASK = { confirm: 0x100, discard: 0x010, cancel: 0x001 };
    const PARTS = ["title", "message", "btnConfirm", "btnDiscard", "btnCancel"];
    const ANSWERS = ["confirm", "discard", "cancel", "closed", "taken", "busy", "unavailable", "refused"];
    const UI_ACTION = "ui.action";
    const WATCH_MS = 200;
    const NAV_CLASS = "spatialnav";     // on the body while the game is driven by a pad or the keyboard's menu keys
    const FOCUS_TRY_MS = 60;
    const FOCUS_TRIES = 6;
    const MOVES = ["up", "down", "left", "right"];
    const PAIR_MS = 50;             // Escape is Back and Menu in the same millisecond (measured)
    const MAX_TITLE = 80;
    const MAX_LINE = 200;
    const MAX_LINES = 12;
    const MAX_LABEL = 30;
    const log = ACEUIAppLoader.logger("[dialog]");
    // watchers and owners go together: owners[i] is the app that watchers[i] belongs to, or ""
    const state = { current: null, tookBackAt: 0, said: {}, watchers: [], owners: [], observing: false, wasShowing: false };

    const once = function (key, text) {
        if (state.said[key]) { return; }

        state.said[key] = true;
        log(text);
    };

    const cut = function (text, max) { return text.length > max ? text.slice(0, max - 1) + "\u2026" : text; };

    const isText = function (value) { return typeof value === "string" && value.trim() !== ""; };

    /** The game's dialog on this page, when it has everything this module uses; otherwise null. */
    const modalOf = function () {
        let found = null;

        try { found = document.querySelector(TAG); } catch (e) { return null; }

        if (!found || typeof found.Show !== "function" || typeof found.Hide !== "function" || found.templateLoaded !== true) { return null; }

        return PARTS.every(function (name) { return found[name] && found[name].nodeType === 1; }) ? found : null;
    };

    const inUse = function (modal) {
        return modal.classList.contains(VISIBLE_CLASS) || document.body.classList.contains(ACTIVE_CLASS);
    };

    const available = function () { return modalOf() !== null; };

    /**
     * True while a dialog is open on this page, the game's own or the loader's: the game marks
     * the body for as long as one is, and its own pages go by that mark.
     */
    const showing = function () { return Boolean(document.body) && document.body.classList.contains(ACTIVE_CLASS); };

    const tell = function () {
        const now = showing();

        if (now === state.wasShowing) { return; }

        state.wasShowing = now;
        // a watcher may stop watching, its own or another's, while it is told
        state.watchers.slice().forEach(function (fn) {
            if (state.watchers.indexOf(fn) < 0) { return; }

            try { fn(now); } catch (e) { log("a watcher failed: " + ACEUIAppLoader.errorText(e)); }
        });
    };

    /** Watch the body's classes, once, as soon as there is a body and somebody wants to know. */
    const observe = function () {
        if (state.observing || !state.watchers.length) { return; }

        if (!document.body) {
            if (!state.waiting) { state.waiting = true; document.addEventListener("DOMContentLoaded", observe); }

            return;
        }

        if (typeof window.MutationObserver !== "function") { once("observer", "no MutationObserver here: dialogs opening and closing cannot be watched"); return; }

        try {
            new window.MutationObserver(tell).observe(document.body, { attributes: true, attributeFilter: ["class"] });
            state.observing = true;
            state.wasShowing = showing();
        } catch (e) {
            once("observer", "the body could not be watched for dialogs: " + ACEUIAppLoader.errorText(e));
        }
    };

    /**
     * Be told when a dialog opens or closes on this page, the game's own or the loader's:
     * `fn(true)` when one opens, `fn(false)` when it has closed. Not called for how things
     * stand now (`showing()` says). Answers a function that stops the watching.
     *
     * With `owner`, an app's name (the app handle's `dialog.watch` gives it), the loader stops
     * the watching itself when it stops that app: a watcher its detach forgot would be called
     * for the rest of the page's life, and one more with every start.
     */
    const watch = function (fn, owner) {
        if (typeof fn !== "function") { once("watch", "watch needs a function; got " + typeof fn); return function () { return undefined; }; }

        const known = state.watchers.indexOf(fn);
        const whose = typeof owner === "string" ? owner : "";

        if (known < 0) {
            state.watchers.push(fn);
            state.owners.push(whose);
        } else if (whose && !state.owners[known]) {
            // watched before without a name, and now under one: it is that app's to be stopped with
            state.owners[known] = whose;
        }

        try { observe(); } catch (e) { once("observer", "the body could not be watched for dialogs: " + ACEUIAppLoader.errorText(e)); }

        return function () {
            const at = state.watchers.indexOf(fn);

            if (at >= 0) { state.watchers.splice(at, 1); state.owners.splice(at, 1); }
        };
    };

    /** True when a dialog could not be opened now: one of the loader's is open, or the game's is in use. */
    const busy = function () {
        const modal = modalOf();

        return state.current !== null || (modal !== null && inUse(modal));
    };

    const isOpen = function () { return state.current !== null; };

    /** A button's label as given: true (the game's own word), or a text. Undefined, null and false: no such button. */
    const labelOf = function (value, name) {
        if (value === undefined || value === null || value === false) { return { shown: false }; }

        if (value === true) { return { shown: true, text: "" }; }

        if (!isText(value)) { return { bad: "a dialog's \"" + name + "\" is true or a text; got " + (typeof value === "string" ? "an empty text" : typeof value) }; }

        return { shown: true, text: cut(value.trim(), MAX_LABEL) };
    };

    /** What to show, from the options; or `{ bad }` with the reason. */
    const read = function (options) {
        if (!options || typeof options !== "object") { return { bad: "a dialog needs its options; got " + (options === null ? "null" : typeof options) }; }

        const title = options.title === undefined || options.title === null ? "" : options.title;
        const given = options.message === undefined || options.message === null ? [] : options.message;

        if (typeof title !== "string") { return { bad: "a dialog's title is a text; got " + typeof title }; }

        if (typeof given !== "string" && !Array.isArray(given)) { return { bad: "a dialog's message is a text, or a list of lines of text; got " + typeof given }; }

        const split = typeof given === "string" ? given.split("\n") : given.slice();

        if (split.some(function (line) { return typeof line !== "string"; })) { return { bad: "a dialog's message is a text, or a list of lines of text; a line was not text" }; }

        // a message of nothing but empty lines is no message
        const lines = split.some(function (line) { return line.trim() !== ""; }) ? split : [];

        if (!title.trim() && !lines.length) { return { bad: "a dialog needs a title or a message" }; }

        if (options.owner !== undefined && options.owner !== null && typeof options.owner !== "string") { return { bad: "a dialog's owner is its app's name; got " + typeof options.owner }; }

        const confirm = labelOf(options.confirm === undefined || options.confirm === null || options.confirm === false ? true : options.confirm, "confirm");
        const discard = labelOf(options.discard, "discard");
        const cancel = labelOf(options.cancel, "cancel");
        const bad = confirm.bad || discard.bad || cancel.bad;

        if (bad) { return { bad: bad }; }

        return {
            owner: options.owner || "",
            title: cut(title.trim(), MAX_TITLE),
            lines: lines.slice(0, MAX_LINES).map(function (line) { return cut(line, MAX_LINE); }),
            labels: { confirm: confirm, discard: discard, cancel: cancel },
            mask: MASK.confirm | (discard.shown ? MASK.discard : 0) | (cancel.shown ? MASK.cancel : 0)
        };
    };

    /** A button's label as text. The game's own way (setLabelText) takes markup. */
    const setLabel = function (button, text) {
        let slot = button.querySelector("[slot=\"name\"]");

        if (!slot && typeof button.setLabelText === "function") {
            button.setLabelText("");
            slot = button.querySelector("[slot=\"name\"]");
        }

        if (!slot) { return; }

        slot.removeAttribute("data-l10n-id");
        slot.textContent = text;
    };

    const fill = function (modal, what) {
        modal.title.removeAttribute("data-l10n-id");
        modal.title.textContent = what.title;
        modal.message.removeAttribute("data-l10n-id");
        modal.message.textContent = "";
        // the game sets the width only when it is given a message of its own: one from an earlier dialog would stay
        if (modal.message.style) { modal.message.style.width = "auto"; }
        what.lines.forEach(function (line) {
            const row = document.createElement("div");

            // a line with nothing in it still takes a line's room
            row.textContent = line === "" ? "\u00a0" : line;
            modal.message.appendChild(row);
        });
        [["confirm", modal.btnConfirm], ["discard", modal.btnDiscard], ["cancel", modal.btnCancel]].forEach(function (pair) {
            const label = what.labels[pair[0]];

            if (label.shown && label.text) { setLabel(pair[1], label.text); }
        });
    };

    /** True while `current` is still the dialog on the screen: `stillOurs`, declared below, by its name for what is above it. */
    const ours = function (current) { return stillOurs(current); };

    /**
     * THE FOCUS, with a pad. The game focuses a dialog's Cancel button as it opens, shown or not;
     * a button that is not shown cannot take it, so with no Cancel button the focus stays where it
     * was: on whatever opened the dialog, underneath it. Confirm then presses THAT, behind the
     * dialog, and the dialog cannot be answered but by Back (seen in the game with a controller,
     * 2026-12-23: one button, A opened the dialog a second time; with a Cancel button the game's
     * own focus was on it within 100 ms and A answered).
     *
     * So while a dialog of the loader's is open and the game is driven by a pad (the body's
     * class), the focus is kept in the dialog: when it is outside, it is put on the last button
     * that is shown -- the one the game means, where there is one. Looked at as the dialog opens
     * and after every move, a few times each, because an element just shown cannot take the
     * focus at once. With the mouse nothing is focused, as in the game's own dialogs.
     */
    const lastShown = function (current) {
        const modal = current.modal;

        return current.mask & MASK.cancel ? modal.btnCancel : (current.mask & MASK.discard ? modal.btnDiscard : modal.btnConfirm);
    };

    const keepFocus = function (current, triesLeft) {
        if (current.done || triesLeft <= 0 || !document.body.classList.contains(NAV_CLASS)) { return; }

        try {
            if (!ours(current)) { return; }

            const at = document.activeElement;

            if (at && at !== current.modal && current.modal.contains(at)) { return; }

            const button = lastShown(current);

            if (button && typeof button.focus === "function") { button.focus(); }

            if (document.activeElement === button) { return; }
        } catch (e) {
            once("focus", "the dialog's button could not be focused: " + ACEUIAppLoader.errorText(e));

            return;
        }

        window.setTimeout(function () { keepFocus(current, triesLeft - 1); }, FOCUS_TRY_MS);
    };

    /**
     * True while the game's dialog is still showing what `current` put there. Three things say
     * it is not: the function that answers Confirm is no longer ours (the game's "show_modal"
     * and its Hide replace it); the options the dialog holds are no longer the ones it took
     * from us (the game makes a new set on every Show, and some of its own, the loading screen
     * among them, leave the answer functions alone); it is no longer shown, or no longer there.
     */
    const stillOurs = function (current) {
        const modal = current.modal;

        return modal.onConfirm === current.onConfirm && modal.activeOptions === current.shown
            && modal.classList.contains(VISIBLE_CLASS) && modal.isConnected !== false;
    };

    const hide = function (current) {
        try {
            if (stillOurs(current)) { current.modal.Hide(); }
        } catch (e) {
            log("hiding the game's dialog failed: " + ACEUIAppLoader.errorText(e));
        }
    };

    /** The one answer of a dialog. `hideNow` for an answer that did not come through the game's own handling. */
    const settle = function (current, answer, hideNow) {
        if (current.done) { return; }

        current.done = true;

        if (current.timer) { window.clearTimeout(current.timer); current.timer = 0; }

        if (state.current === current) { state.current = null; }

        if (answer === "taken") { current.resolve(answer); return; }

        if (hideNow) { hide(current); current.resolve(answer); return; }

        // a turn later, when the game's own handling of the button is over: hidden first, then
        // answered, so the dialog is free again by the time the app hears
        window.setTimeout(function () { hide(current); current.resolve(answer); }, 0);
    };

    const lookAgain = function (current) {
        current.timer = 0;

        if (current.done) { return; }

        if (!stillOurs(current)) { settle(current, "taken", false); return; }

        current.timer = window.setTimeout(function () { lookAgain(current); }, WATCH_MS);
    };

    /** What Back answers: the game's own rule (see the top of this file). */
    const backAnswer = function (current) { return current.mask === MASK.confirm ? "confirm" : "cancel"; };

    const openUnguarded = function (options, resolve) {
        const what = read(options);

        if (what.bad) { once(what.bad, what.bad + ": not opened"); resolve("refused"); return; }

        if (state.current) { resolve("busy"); return; }

        const modal = modalOf();

        if (!modal) { resolve("unavailable"); return; }

        if (inUse(modal)) { resolve("busy"); return; }

        const current = { modal: modal, owner: what.owner, mask: what.mask, resolve: resolve, done: false, timer: 0 };

        // the game's own rule for Back, kept for any answer that comes from a button that is not shown: the
        // dialog's Cancel button is its default for the focus whether it is shown or not
        // and a button of the game's own dialog, where the game left these in place, is no answer to the app's
        const answer = function (which) {
            return function () { settle(current, stillOurs(current) ? which() : "taken", false); };
        };

        current.onConfirm = answer(function () { return "confirm"; });
        current.onDiscard = answer(function () { return what.labels.discard.shown ? "discard" : backAnswer(current); });
        current.onCancel = answer(function () { return backAnswer(current); });

        try {
            // every option the game reads is said. autoHide false: asked for, the game marks the dialog with
            // a class it never takes off again, and a later dialog of its own that is meant to stay would close
            modal.Show({
                title: "", titleText: "", message: "", confirm: "", cancel: "", discard: "", extraCssClass: "", msgVariables: {},
                buttons: what.mask, showTitle: what.title !== "", showMessage: what.lines.length > 0, showContent: false,
                horizontalControls: false, opaque: false, logo: false, dataMode: "", autoHide: false, useKeyEvent: false,
                forceAllowMouseHover: false, toggleMouseHover: true, hideAfter: 0, restoreFocusOnHide: true, escOnKeyDown: true, messageWidth: "auto"
            });

            if (!modal.classList.contains(VISIBLE_CLASS)) { resolve("unavailable"); return; }

            fill(modal, what);
        } catch (e) {
            log("the game's dialog could not be opened: " + ACEUIAppLoader.errorText(e));

            try { if (modal.classList.contains(VISIBLE_CLASS)) { modal.Hide(); } } catch (again) { log("nor hidden: " + ACEUIAppLoader.errorText(again)); }

            resolve("unavailable");

            return;
        }

        modal.onConfirm = current.onConfirm;
        modal.onDiscard = current.onDiscard;
        modal.onCancel = current.onCancel;
        current.shown = modal.activeOptions;
        state.current = current;
        current.timer = window.setTimeout(function () { lookAgain(current); }, WATCH_MS);
        keepFocus(current, FOCUS_TRIES);
    };

    const open = function (options) {
        return new Promise(function (resolve) {
            try {
                openUnguarded(options, resolve);
            } catch (e) {
                once("failed", "a dialog could not be made: " + ACEUIAppLoader.errorText(e));
                resolve("refused");
            }
        });
    };

    /** Close the loader's dialog, if one is open: its answer is "closed". */
    const close = function () {
        const current = state.current;

        if (!current) { return false; }

        if (!stillOurs(current)) { settle(current, "taken", false); return false; }

        settle(current, "closed", true);

        return true;
    };

    /**
     * Close the dialog an app left open, and stop the watching it left running; the loader
     * calls this when it stops one. True when a dialog was closed.
     */
    const leaveOwner = function (owner) {
        if (!owner || typeof owner !== "string") { return false; }

        for (let i = state.owners.length - 1; i >= 0; i--) {
            if (state.owners[i] === owner) { state.owners.splice(i, 1); state.watchers.splice(i, 1); }
        }

        if (!state.current || state.current.owner !== owner) { return false; }

        return close();
    };

    /**
     * Back and Menu while a dialog of the loader's is open. This listener is added as the
     * library loads, so it stands before the game's own (on the HUD page as well, where the
     * library's script tag runs before the HUD's parts add theirs) and before ACEUIAppLoader.nav's.
     */
    const onUiAction = function (e) {
        if (!e) { return; }

        const current = state.current;
        const stop = function () { if (typeof e.stopImmediatePropagation === "function") { e.stopImmediatePropagation(); } };

        if (e.detail === "menu") {
            const since = Date.now() - state.tookBackAt;
            const paired = state.tookBackAt > 0 && since >= 0 && since <= PAIR_MS;

            state.tookBackAt = 0;

            if (paired || (current && stillOurs(current))) { stop(); }

            return;
        }

        state.tookBackAt = 0;

        // a move has been made by now (the game moves, then says so): if it took the focus out of the dialog, back it goes
        if (current && MOVES.indexOf(e.detail) >= 0) { keepFocus(current, FOCUS_TRIES); }

        if (e.detail !== "cancel" || !current) { return; }

        // the game's now: the watcher will say so, and Back is the game's to answer
        if (!stillOurs(current)) { return; }

        state.tookBackAt = Date.now();
        stop();
        // the game's own rule for Back (see the top of this file)
        settle(current, backAnswer(current), true);
    };

    try {
        window.addEventListener(UI_ACTION, function (e) {
            try { onUiAction(e); } catch (error) { log("a menu action failed: " + ACEUIAppLoader.errorText(error)); }
        });
    } catch (e) {
        log("could not listen for the game's menu actions: " + ACEUIAppLoader.errorText(e));
    }

    return {
        open: open,
        close: close,
        isOpen: isOpen,
        available: available,
        busy: busy,
        showing: showing,
        watch: watch,
        leaveOwner: leaveOwner,
        ANSWERS: ANSWERS.slice(),
        WATCH_MS: WATCH_MS,
        MAX_TITLE: MAX_TITLE,
        MAX_LINE: MAX_LINE,
        MAX_LINES: MAX_LINES,
        MAX_LABEL: MAX_LABEL
    };
}());
